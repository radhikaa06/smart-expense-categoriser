require('dotenv').config({ quiet: true });
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');

const run = Date.now();
const emails = [`a-${run}@example.com`, `b-${run}@example.com`];
const sample = {
  date: '2026-01-15',
  description: 'UPI payment to test shop',
  amountPaise: 12550,
  type: 'DEBIT',
};

let tokenA;
let tokenB;
let transactionId;

async function registerAndLogin(email) {
  const password = 'test-password-123';
  await request(app).post('/auth/register').send({ name: 'Test', email, password });
  const response = await request(app).post('/auth/login').send({ email, password });
  return response.body.token;
}

const as = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  tokenA = await registerAndLogin(emails[0]);
  tokenB = await registerAndLogin(emails[1]);
  const response = await request(app).post('/transactions').set(as(tokenA)).send(sample);
  transactionId = response.body.id;
});

afterAll(async () => {
  // Removes only the two users made by this run (their transactions cascade).
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

describe('login and validation', () => {
  test('stores a bcrypt hash, not the password', async () => {
    const user = await prisma.user.findUnique({ where: { email: emails[0] } });
    expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  test('rejects a wrong password', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: emails[0], password: 'wrong-password' });
    expect(response.status).toBe(401);
  });

  test('rejects a request without a token', async () => {
    const response = await request(app).get('/transactions');
    expect(response.status).toBe(401);
  });

  test('rejects a decimal amount', async () => {
    const response = await request(app)
      .post('/transactions')
      .set(as(tokenA))
      .send({ ...sample, amountPaise: 125.5 });
    expect(response.status).toBe(400);
  });
});

describe('one user cannot reach another user data', () => {
  const url = () => `/transactions/${transactionId}`;

  test('list shows only own transactions', async () => {
    const response = await request(app).get('/transactions').set(as(tokenB));
    expect(response.body).toEqual([]);
  });

  test('user B cannot view it', async () => {
    const response = await request(app).get(url()).set(as(tokenB));
    expect(response.status).toBe(404);
  });

  test('user B cannot edit it', async () => {
    const response = await request(app)
      .put(url())
      .set(as(tokenB))
      .send({ ...sample, description: 'changed by B' });
    expect(response.status).toBe(404);
  });

  test('user B cannot delete it', async () => {
    const response = await request(app).delete(url()).set(as(tokenB));
    expect(response.status).toBe(404);
  });

  test('user A can still view, edit and delete it', async () => {
    const viewed = await request(app).get(url()).set(as(tokenA));
    expect(viewed.body.description).toBe(sample.description);

    const edited = await request(app)
      .put(url())
      .set(as(tokenA))
      .send({ ...sample, category: 'Shopping' });
    expect(edited.body.category).toBe('Shopping');

    const deleted = await request(app).delete(url()).set(as(tokenA));
    expect(deleted.status).toBe(204);
  });
});
