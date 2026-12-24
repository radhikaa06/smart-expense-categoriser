require('dotenv').config({ quiet: true });
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');
const { addDays, monthOf, todayInIndia } = require('../src/dates');

const run = Date.now();
const emails = [`finance-a-${run}@example.com`, `finance-b-${run}@example.com`];
const today = todayInIndia();
const month = monthOf(today);
let a;
let b;

async function client(email) {
  const password = 'test-password-123';
  await request(app).post('/auth/register').send({ name: 'Test', email, password });
  const { body } = await request(app).post('/auth/login').send({ email, password });
  return (method, path, data) =>
    request(app)[method](path).set({ Authorization: `Bearer ${body.token}` }).send(data);
}

const add = (user, data) =>
  user('post', '/transactions', { date: today, description: 'Test', amountPaise: 1000, type: 'DEBIT', category: 'Food', ...data });

beforeAll(async () => {
  [a, b] = await Promise.all(emails.map(client));
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

test('transactions keep merchant, notes and tags, and can be searched and sorted', async () => {
  const { body: first } = await add(a, { description: 'Lunch', merchant: 'Sample Cafe', notes: 'with friends', tags: ['Fun', 'fun ', 'college'] });
  await add(a, { description: 'Salary', type: 'CREDIT', category: 'Income', amountPaise: 900000 });
  await add(a, { description: 'Bus', category: 'Transport', amountPaise: 500 });
  expect(first.tags).toEqual(['fun', 'college']);

  const list = async (query) => (await a('get', `/transactions?${query}`)).body.map((row) => row.description);
  expect(await list('search=cafe')).toEqual(['Lunch']);
  expect(await list('search=%23college')).toEqual(['Lunch']);
  expect(await list('type=CREDIT')).toEqual(['Salary']);
  expect(await list('category=Transport')).toEqual(['Bus']);
  expect(await list('sort=highest')).toEqual(['Salary', 'Lunch', 'Bus']);
  expect(await list(`from=${today}&to=${today}&sort=lowest`)).toEqual(['Bus', 'Lunch', 'Salary']);
  expect(await list(`to=${addDays(today, -1)}`)).toEqual([]);
  expect((await a('get', '/transactions?sort=random')).status).toBe(400);

  // A quick category change must not remove the details.
  const { body: changed } = await a('put', `/transactions/${first.id}`, { date: today, description: 'Lunch', amountPaise: 1000, type: 'DEBIT', category: 'Other' });
  expect(changed).toMatchObject({ merchant: 'Sample Cafe', notes: 'with friends', tags: ['fun', 'college'] });
});

test('dashboard adds up real rows, and another user sees nothing', async () => {
  await a('put', '/budgets', { month, category: 'Total', limitPaise: 3000 });
  const { body } = await a('get', `/insights/dashboard?month=${month}`);
  expect(body).toMatchObject({ balancePaise: 898500, incomePaise: 900000, expensePaise: 1500, savingsPaise: 898500 });
  expect(body.budget).toMatchObject({ percent: 50, alert: 50, remainingPaise: 1500 });
  expect(body.trend).toHaveLength(6);
  expect(body.weeks.current).toHaveLength(7);

  const other = (await b('get', `/insights/dashboard?month=${month}`)).body;
  expect(other).toMatchObject({ hasTransactions: false, balancePaise: 0, budget: null, safeToSpend: null, insights: [], recent: [] });
});

test('goals: create, save money, complete, and protect from other users', async () => {
  const { body: goal } = await a('post', '/goals', { name: 'New laptop', targetPaise: 5000, targetDate: null });
  expect((await a('post', `/goals/${goal.id}/contributions`, { amountPaise: 2000, date: today })).status).toBe(201);
  expect((await a('get', '/goals')).body[0]).toMatchObject({ savedPaise: 2000, completed: false });
  expect((await a('post', `/goals/${goal.id}/contributions`, { amountPaise: 1, date: addDays(today, 1) })).status).toBe(400);
  await a('post', `/goals/${goal.id}/contributions`, { amountPaise: 3000, date: today });
  const [done] = (await a('get', '/goals')).body;
  expect(done.completed).toBe(true);

  for (const [method, path, data] of [
    ['put', `/goals/${goal.id}`, { name: 'x', targetPaise: 1 }],
    ['delete', `/goals/${goal.id}`],
    ['post', `/goals/${goal.id}/contributions`, { amountPaise: 1, date: today }],
    ['delete', `/goals/${goal.id}/contributions/${done.contributions[0].id}`],
  ]) {
    expect((await b(method, path, data)).status).toBe(404);
  }
  expect((await b('get', '/goals')).body).toEqual([]);
  expect((await a('delete', `/goals/${goal.id}/contributions/${done.contributions[0].id}`)).status).toBe(204);
});

test('recurring: paying twice adds one transaction only', async () => {
  const { body: payment } = await a('post', '/recurring', { name: 'Internet', category: 'Bills & Recharge', amountPaise: 59900, frequency: 'MONTHLY', nextDate: today });
  const pay = () => a('post', `/recurring/${payment.id}/pay`, { dueDate: today, addTransaction: true });
  // Two clicks at the same time.
  const results = await Promise.all([pay(), pay()]);
  expect(results.map((result) => result.status).sort()).toEqual([204, 409]);
  expect((await a('get', '/transactions?search=internet')).body).toHaveLength(1);
  const [saved] = (await a('get', '/recurring')).body;
  expect(saved.nextDate > today).toBe(true);

  // "Only mark as paid" adds nothing.
  await a('post', `/recurring/${payment.id}/pay`, { dueDate: saved.nextDate, addTransaction: false });
  expect((await a('get', '/transactions?search=internet')).body).toHaveLength(1);

  await a('post', `/recurring/${payment.id}/cancel`);
  expect((await a('post', `/recurring/${payment.id}/pay`, { dueDate: saved.nextDate, addTransaction: true })).status).toBe(409);
  for (const [method, path] of [['post', 'cancel'], ['post', 'resume'], ['post', 'pay'], ['put', ''], ['delete', '']]) {
    expect((await b(method, `/recurring/${payment.id}/${path}`, {})).status).toBe(404);
  }
});

test('budgets, analytics and calendar', async () => {
  await a('put', '/budgets', { month, category: 'Food', limitPaise: 100 });
  const budgets = (await a('get', `/insights/budgets?month=${month}`)).body;
  expect(budgets.total.category).toBe('Total');
  expect(budgets.categories.map((item) => item.category)).toEqual(['Food']);

  const analytics = (await a('get', `/insights/analytics?from=${month}-01&to=${today}`)).body;
  expect(analytics.expensePaise).toBe(1500 + 59900);
  expect((await a('get', `/insights/analytics?from=${today}&to=2020-01-01`)).status).toBe(400);
  expect((await a('get', '/insights/analytics?from=2000-01-01&to=2026-01-01')).status).toBe(400);

  const calendar = (await a('get', `/insights/calendar?month=${month}`)).body;
  const day = calendar.days.find((item) => item.date === today);
  expect(day).toMatchObject({ incomePaise: 900000, expensePaise: 61400 });
  expect(day.savings.length).toBeGreaterThan(0);
});

test('all new routes need a login', async () => {
  for (const path of ['/goals', '/recurring', '/insights/dashboard', '/insights/budgets', '/insights/analytics', '/insights/calendar']) {
    expect((await request(app).get(path)).status).toBe(401);
  }
});
