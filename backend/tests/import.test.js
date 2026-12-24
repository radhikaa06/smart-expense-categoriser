require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');
const { rupeesToPaise, parseDate } = require('../src/services/statementParser');

const sampleFile = fs.readFileSync(
  path.join(__dirname, '../../sample-data/sample-statement.csv')
);
const HEADER = 'Date,Description,Reference No,Debit,Credit';

const run = Date.now();
const emails = [`import-a-${run}@example.com`, `import-b-${run}@example.com`];
let tokenA;
let tokenB;

async function registerAndLogin(email) {
  const password = 'test-password-123';
  await request(app).post('/auth/register').send({ name: 'Test', email, password });
  const response = await request(app).post('/auth/login').send({ email, password });
  return response.body.token;
}

function upload(token, content, filename = 'statement.csv') {
  return request(app)
    .post('/transactions/import')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.from(content), filename);
}

async function countFor(email) {
  return prisma.transaction.count({ where: { user: { email } } });
}

beforeAll(async () => {
  tokenA = await registerAndLogin(emails[0]);
  tokenB = await registerAndLogin(emails[1]);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

describe('reading amounts and dates', () => {
  test('converts rupees text to integer paise', () => {
    expect(rupeesToPaise('1,234.50')).toBe(123450);
    expect(rupeesToPaise('19.99')).toBe(1999);
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('200')).toBe(20000);
  });

  test('rejects text that is not an amount', () => {
    expect(rupeesToPaise('12.345')).toBeNull();
    expect(rupeesToPaise('-50')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
  });

  test('reads Indian and ISO dates, rejects impossible ones', () => {
    expect(parseDate('05/12/2026')).toBe('2026-12-05');
    expect(parseDate('5-1-2026')).toBe('2026-01-05');
    expect(parseDate('2026-12-05')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('12/2026')).toBeNull();
  });
});

describe('POST /transactions/import', () => {
  test('imports every row of a clean file', async () => {
    const response = await upload(tokenA, sampleFile);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      totalRows: 10,
      imported: 10,
      duplicates: 0,
      failed: 0,
      errors: [],
    });

    const saved = await prisma.transaction.findFirst({
      where: { user: { email: emails[0] }, description: { contains: 'KIRANA' } },
    });
    expect(saved.amountPaise).toBe(124050);
    expect(saved.type).toBe('DEBIT');
    expect(saved.category).toBe('Groceries');
  });

  test('uploading the same file twice adds nothing new', async () => {
    const response = await upload(tokenA, sampleFile);

    expect(response.body.imported).toBe(0);
    expect(response.body.duplicates).toBe(10);
    expect(await countFor(emails[0])).toBe(10);
  });

  test('another user can import the same file into their own account', async () => {
    const response = await upload(tokenB, sampleFile);

    expect(response.body.imported).toBe(10);
    expect(await countFor(emails[1])).toBe(10);
    expect(await countFor(emails[0])).toBe(10);
  });

  test('reports bad rows with their line number and still saves good rows', async () => {
    const csv = [
      HEADER,
      '21/12/2026,Good row,REF-A,100.00,',
      '32/12/2026,Bad date,REF-B,100.00,',
      '21/12/2026,Both sides,REF-C,100.00,50.00',
      '21/12/2026,No amount,REF-D,,',
      '21/12/2026,Bad amount,REF-E,12.345,',
      '21/12/2026,Too few columns,REF-F',
      '21/12/2026,,REF-G,100.00,',
    ].join('\n');

    const response = await upload(tokenA, csv);

    expect(response.body.totalRows).toBe(7);
    expect(response.body.imported).toBe(1);
    expect(response.body.failed).toBe(6);
    expect(response.body.errors.map((error) => error.row)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(response.body.errors[0].message).toMatch(/Date/);
    expect(response.body.errors[1].message).toMatch(/both Debit and Credit/);
  });

  test('counts a row repeated inside one file as a duplicate', async () => {
    const row = '22/12/2026,Repeated row,REF-R,75.00,';
    const response = await upload(tokenA, [HEADER, row, row].join('\n'));

    expect(response.body.imported).toBe(1);
    expect(response.body.duplicates).toBe(1);
  });

  test('keeps two same-day payments that have different reference numbers', async () => {
    const csv = [
      HEADER,
      '23/12/2026,Tea stall,REF-T1,20.00,',
      '23/12/2026,Tea stall,REF-T2,20.00,',
    ].join('\n');

    const response = await upload(tokenA, csv);
    expect(response.body.imported).toBe(2);
  });

  test('rejects a file with a missing column', async () => {
    const response = await upload(tokenA, 'Date,Description,Debit\n01/12/2026,Tea,20');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Missing column(s): credit');
  });

  test('rejects a file that has only the header', async () => {
    const response = await upload(tokenA, HEADER);
    expect(response.status).toBe(400);
  });

  test('rejects a file that is not a CSV', async () => {
    const response = await upload(tokenA, 'hello', 'statement.pdf');
    expect(response.status).toBe(400);
  });

  test('rejects a request with no file', async () => {
    const response = await request(app)
      .post('/transactions/import')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(response.status).toBe(400);
  });

  test('rejects a file larger than 4 MB', async () => {
    const big = HEADER + '\n' + 'x'.repeat(4 * 1024 * 1024);
    const response = await upload(tokenA, big);

    expect(response.status).toBe(413);
  });

  test('rejects an upload without a token', async () => {
    const response = await request(app)
      .post('/transactions/import')
      .attach('file', sampleFile, 'statement.csv');
    expect(response.status).toBe(401);
  });
});
