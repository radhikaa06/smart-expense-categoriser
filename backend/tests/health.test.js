require('dotenv').config({ quiet: true });
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /health', () => {
  test('returns ok when the database is reachable', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'connected' });
  });

  test('returns 503 when the database query fails', async () => {
    const original = prisma.$queryRaw;
    prisma.$queryRaw = () => Promise.reject(new Error('simulated outage'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app).get('/health');

    prisma.$queryRaw = original;
    log.mockRestore();
    expect(response.status).toBe(503);
    expect(response.body.database).toBe('disconnected');
  });
});
