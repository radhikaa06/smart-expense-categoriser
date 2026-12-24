require('dotenv').config({ quiet: true });
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');
const { monthRange } = require('../src/month');

const run = Date.now();
const emails = [`budget-a-${run}@example.com`, `budget-b-${run}@example.com`];
let tokenA;
let tokenB;

async function registerAndLogin(email) {
  const password = 'test-password-123';
  await request(app).post('/auth/register').send({ name: 'Test', email, password });
  const response = await request(app).post('/auth/login').send({ email, password });
  return response.body.token;
}

const as = (token) => ({ Authorization: `Bearer ${token}` });

function add(date, amountPaise, type, category) {
  return request(app)
    .post('/transactions')
    .set(as(tokenA))
    .send({ date, description: 'Test row', amountPaise, type, category });
}

const summary = (token, month) =>
  request(app).get('/reports/summary').query({ month }).set(as(token));

const setBudget = (token, body) => request(app).put('/budgets').set(as(token)).send(body);

beforeAll(async () => {
  tokenA = await registerAndLogin(emails[0]);
  tokenB = await registerAndLogin(emails[1]);
  await add('2026-12-01', 10000, 'DEBIT', 'Food');
  await add('2026-12-31', 5050, 'DEBIT', 'Food');
  await add('2026-12-15', 20000, 'DEBIT', 'Transport');
  await add('2026-12-10', 500000, 'CREDIT', 'Income');
  // Outside December: must not be counted.
  await add('2026-11-30', 99900, 'DEBIT', 'Food');
  await add('2027-01-01', 99900, 'DEBIT', 'Food');
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

test('month range covers the whole month, also in December', () => {
  const range = monthRange('2026-12');
  expect(range.gte.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  expect(range.lt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
});

test('summary adds up only the chosen month', async () => {
  const { body } = await summary(tokenA, '2026-12');

  expect(body.spentPaise).toBe(35050);
  expect(body.receivedPaise).toBe(500000);
  expect(body.transactionCount).toBe(4);
  expect(body.spendingByCategory).toEqual([
    { category: 'Transport', spentPaise: 20000, count: 1 },
    { category: 'Food', spentPaise: 15050, count: 2 },
  ]);
});

test('summary handles totals above the size of one amount', async () => {
  await add('2026-10-01', 2000000000, 'DEBIT', 'Other');
  await add('2026-10-02', 2000000000, 'DEBIT', 'Other');
  const { body } = await summary(tokenA, '2026-10');
  expect(body.spentPaise).toBe(4000000000);
});

test('lists months newest first and filters transactions by month', async () => {
  const months = await request(app).get('/reports/months').set(as(tokenA));
  expect(months.body.slice(0, 3)).toEqual(['2027-01', '2026-12', '2026-11']);

  const list = await request(app).get('/transactions?month=2026-11').set(as(tokenA));
  expect(list.body).toHaveLength(1);
});

test('setting a budget twice changes the limit and shows money spent', async () => {
  const budget = { month: '2026-12', category: 'Food', limitPaise: 10000 };
  await setBudget(tokenA, budget);
  await setBudget(tokenA, { ...budget, limitPaise: 30000 });

  const { body } = await summary(tokenA, '2026-12');
  expect(body.budgets).toEqual([
    { id: expect.any(Number), category: 'Food', limitPaise: 30000, spentPaise: 15050 },
  ]);
});

test('user B sees and deletes nothing of user A', async () => {
  const own = await summary(tokenA, '2026-12');
  const other = await summary(tokenB, '2026-12');
  expect(other.body.budgets).toEqual([]);
  expect(other.body.spentPaise).toBe(0);

  const url = `/budgets/${own.body.budgets[0].id}`;
  expect((await request(app).delete(url).set(as(tokenB))).status).toBe(404);
  expect((await request(app).delete(url).set(as(tokenA))).status).toBe(204);
});

test('rejects bad input and missing login', async () => {
  const good = { month: '2026-12', category: 'Food', limitPaise: 100 };
  expect((await setBudget(tokenA, { ...good, month: '2026-13' })).status).toBe(400);
  expect((await setBudget(tokenA, { ...good, category: 'Income' })).status).toBe(400);
  expect((await setBudget(tokenA, { ...good, limitPaise: 0 })).status).toBe(400);
  expect((await summary(tokenA, 'December')).status).toBe(400);
  expect((await request(app).get('/reports/summary?month=2026-12')).status).toBe(401);
});
