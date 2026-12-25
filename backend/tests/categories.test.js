require('dotenv').config({ quiet: true });
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');

const run = Date.now();
const emails = [`category-a-${run}@example.com`, `category-b-${run}@example.com`];
let a;
let b;

async function login(email) {
  const password = 'test-password-123';
  await request(app).post('/auth/register').send({ name: 'Test', email, password });
  const { body } = await request(app).post('/auth/login').send({ email, password });
  const send = (method) => (path, data) =>
    request(app)[method](path).set({ Authorization: `Bearer ${body.token}` }).send(data);
  return { get: send('get'), post: send('post'), put: send('put'), delete: send('delete') };
}

const payment = (description, extra = {}) => ({
  date: '2026-12-10',
  description,
  amountPaise: 50000,
  type: 'DEBIT',
  ...extra,
});
const add = async (user, description, extra) =>
  (await user.post('/transactions', payment(description, extra))).body;
const categoryOf = async (user, { id }) => (await user.get(`/transactions/${id}`)).body.category;
const ownOf = async (user) => (await user.get('/categories')).body.own;

beforeAll(async () => {
  [a, b] = await Promise.all(emails.map(login));
});

beforeEach(async () => {
  const mine = { user: { email: { in: emails } } };
  for (const table of ['transaction', 'budget', 'recurringPayment', 'category']) {
    await prisma[table].deleteMany({ where: mine });
  }
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

test('a new category can be used for payments, budgets and recurring payments', async () => {
  const created = await a.post('/categories', { name: '  House   Rent ' });
  expect(created.status).toBe(201);
  expect(created.body).toMatchObject({ name: 'House Rent', words: [], moved: 0, kept: 0 });

  const category = 'House Rent';
  const saved = await add(a, 'to the landlord', { category });
  expect(saved).toMatchObject({ category, categorySource: 'USER', needsReview: false });

  expect((await a.put('/budgets', { month: '2026-12', category, limitPaise: 100000 })).status).toBe(200);
  const recurring = { name: 'Rent', category, amountPaise: 1, frequency: 'MONTHLY', nextDate: '2027-01-01' };
  expect((await a.post('/recurring', recurring)).status).toBe(201);

  const { body } = await a.get('/insights/budgets?month=2026-12');
  expect(body.categories).toMatchObject([{ category, spentPaise: 50000 }]);
  expect((await a.get(`/transactions?category=${encodeURIComponent(category)}`)).body).toHaveLength(1);
  expect(await ownOf(a)).toMatchObject([{ name: category, count: 1 }]);
});

test('each user has their own list', async () => {
  const { body } = await a.post('/categories', { name: 'Gym', words: ['gym'] });
  expect(await ownOf(b)).toEqual([]);
  expect((await b.post('/transactions', payment('gym', { category: 'Gym' }))).status).toBe(400);
  expect((await b.put('/budgets', { month: '2026-12', category: 'Gym', limitPaise: 1 })).status).toBe(400);
  expect((await add(b, 'gym fees')).category).not.toBe('Gym');
  expect((await b.put(`/categories/${body.id}`, { name: 'Mine' })).status).toBe(404);
  expect((await b.delete(`/categories/${body.id}`)).status).toBe(404);
  // Both can use the same name.
  expect((await b.post('/categories', { name: 'Gym' })).status).toBe(201);
  expect((await request(app).get('/categories')).status).toBe(401);
});

test('a name can be used only once, also in other letters', async () => {
  await a.post('/categories', { name: 'Gym' });
  for (const name of ['gym', 'FOOD', 'total', 'Income']) {
    expect((await a.post('/categories', { name })).status).toBe(409);
  }
  for (const body of [{ name: ' ' }, { name: 'x'.repeat(41) }, { name: 'Pets', words: ['a'] }]) {
    expect((await a.post('/categories', body)).status).toBe(400);
  }
  const twice = await Promise.all([1, 2].map(() => a.post('/categories', { name: 'Pets' })));
  expect(twice.map(({ status }) => status).sort()).toEqual([201, 409]);
});

test('words sort old and new payments, but only as whole words', async () => {
  const old = await add(a, 'UPI/DR/CULT FIT/monthly');
  const other = await add(a, 'CULTURE HOUSE');
  const { body } = await a.post('/categories', { name: 'Fitness', words: ['Cult-Fit', 'cult fit', 'जिम'] });

  expect(body).toMatchObject({ words: ['cult fit', 'जिम'], moved: 1, kept: 0 });
  expect(await categoryOf(a, old)).toBe('Fitness');
  expect(await categoryOf(a, other)).not.toBe('Fitness');
  expect(await add(a, 'cult.fit order')).toMatchObject({ category: 'Fitness', categorySource: 'RULE', needsReview: false });
  expect((await add(a, 'जिम फीस')).category).toBe('Fitness');
});

test('a longer word wins, and a statement upload uses the words too', async () => {
  await a.post('/categories', { name: 'Gym', words: ['gym'] });
  await a.post('/categories', { name: 'Snacks', words: ['gym cafe'] });
  const csv = 'Date,Description,Debit,Credit\n05/12/2026,GYM CAFE lunch,90,\n06/12/2026,GYM fees,900,\n';
  await a.post('/transactions/import').attach('file', Buffer.from(csv), 'statement.csv');
  const { body } = await a.get('/transactions?sort=oldest');
  expect(body.map(({ category }) => category)).toEqual(['Snacks', 'Gym']);
});

test('what the user sorted before stays, and wins over a word', async () => {
  const chosen = await add(a, 'Gym Cafe', { category: 'Food' });
  const { body } = await a.post('/categories', { name: 'Gym', words: ['gym'] });
  expect(body).toMatchObject({ moved: 0, kept: 1 });
  expect(await categoryOf(a, chosen)).toBe('Food');
  // The same name again: the app remembers the choice.
  const next = await add(a, 'Gym Cafe');
  expect(next.category).toBe('Food');
  const saved = await a.put(`/categories/${body.id}`, { name: 'Gym', words: ['gym'] });
  expect(saved.body).toMatchObject({ moved: 0, kept: 2 });
});

test('moving one payment teaches the app the name', async () => {
  await a.post('/categories', { name: 'Pets' });
  const [first, second] = [await add(a, 'Tail Waggers'), await add(a, 'Tail Waggers')];
  const { body } = await a.put(`/transactions/${first.id}`, payment('Tail Waggers', { category: 'Pets' }));
  expect(body.alsoChanged).toBe(1);
  expect(await categoryOf(a, second)).toBe('Pets');
  expect((await add(a, 'Tail Waggers')).category).toBe('Pets');
});

test('a new name is written everywhere, also for one user only', async () => {
  const { body } = await a.post('/categories', { name: 'Gym' });
  await b.post('/categories', { name: 'Gym' });
  const mine = await add(a, 'fees', { category: 'Gym' });
  const theirs = await add(b, 'fees', { category: 'Gym' });
  await a.put('/budgets', { month: '2026-12', category: 'Gym', limitPaise: 100000 });

  expect((await a.put(`/categories/${body.id}`, { name: 'gym' })).status).toBe(200);
  expect((await a.put(`/categories/${body.id}`, { name: 'Food' })).status).toBe(409);
  expect((await a.put(`/categories/${body.id}`, { name: 'Fitness' })).status).toBe(200);
  expect(await categoryOf(a, mine)).toBe('Fitness');
  expect(await categoryOf(b, theirs)).toBe('Gym');
  const { body: budgets } = await a.get('/insights/budgets?month=2026-12');
  expect(budgets.categories).toMatchObject([{ category: 'Fitness', spentPaise: 50000 }]);
});

test('deleting a category moves its payments and never deletes them', async () => {
  const { body } = await a.post('/categories', { name: 'Gym', words: ['gym'] });
  const row = await add(a, 'fees', { category: 'Gym' });
  await a.put('/budgets', { month: '2026-12', category: 'Gym', limitPaise: 100000 });
  const recurring = { name: 'Gym', category: 'Gym', amountPaise: 1, frequency: 'MONTHLY', nextDate: '2027-01-01' };
  await a.post('/recurring', recurring);

  for (const wrong of ['Gym', 'Income', 'Nothing', 'Total']) {
    expect((await a.delete(`/categories/${body.id}?moveTo=${wrong}`)).status).toBe(400);
  }
  expect((await a.delete(`/categories/${body.id}?moveTo=Health`)).status).toBe(204);
  expect(await categoryOf(a, row)).toBe('Health');
  expect((await a.get('/recurring')).body[0].category).toBe('Health');
  expect((await a.get('/insights/budgets?month=2026-12')).body.categories).toEqual([]);
  expect(await ownOf(a)).toEqual([]);
  expect((await add(a, 'gym')).category).not.toBe('Gym');
});
