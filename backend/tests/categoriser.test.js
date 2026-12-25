require('dotenv').config({ quiet: true });
const http = require('node:http');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');
const { categoriseAll } = require('../src/services/categoriser');

// A small stand-in for the Python service. Each test sets its answer.
let answer;
let calls;
let lastKey;
const fakeService = http.createServer((req, res) => {
  lastKey = req.headers['x-api-key'];
  let body = '';
  req.on('data', (part) => (body += part));
  req.on('end', () => {
    const { descriptions } = JSON.parse(body);
    calls.push(descriptions);
    const { status = 200, predictions } = answer(descriptions);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ predictions }));
  });
});

const always = (category, confidence, sure) => (descriptions) => ({
  predictions: descriptions.map(() => ({ category, confidence, sure })),
});
const debit = (description) => ({ description, type: 'DEBIT' });

const email = `categoriser-${Date.now()}@example.com`;
let token;

beforeAll(async () => {
  await new Promise((resolve) => fakeService.listen(0, '127.0.0.1', resolve));
  const user = { name: 'Test', email, password: 'test-password-123' };
  await request(app).post('/auth/register').send(user);
  token = (await request(app).post('/auth/login').send(user)).body.token;
});

beforeEach(() => {
  calls = [];
  process.env.ML_SERVICE_URL = `http://127.0.0.1:${fakeService.address().port}`;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  process.env.ML_SERVICE_URL = '';
  jest.restoreAllMocks();
});

afterAll(async () => {
  await new Promise((resolve) => fakeService.close(resolve));
  await prisma.user.deleteMany({ where: { email } });
  await prisma.$disconnect();
});

describe('choosing between the model and the rules', () => {
  test('a sure model wins over a keyword', async () => {
    answer = always('Shopping', 0.9, true);
    expect(await categoriseAll([debit('SWIGGY order')])).toEqual([
      { category: 'Shopping', confidence: 0.9, categorySource: 'MODEL', needsReview: false },
    ]);
  });

  test('a keyword is used when the model is not sure', async () => {
    answer = always('Shopping', 0.2, false);
    expect(await categoriseAll([debit('SWIGGY order')])).toEqual([
      { category: 'Food', confidence: null, categorySource: 'RULE', needsReview: false },
    ]);
  });

  test('Cash and Income keywords win even over a sure model', async () => {
    answer = always('Other', 0.9, true);
    const results = await categoriseAll([
      debit('ATM CASH WITHDRAWAL'),
      { description: 'SALARY CREDIT', type: 'CREDIT' },
    ]);
    expect(results.map((result) => result.category)).toEqual(['Cash', 'Income']);
  });

  test('the user is asked when neither is sure', async () => {
    answer = always('Shopping', 0.2, false);
    expect(await categoriseAll([debit('unknown thing')])).toEqual([
      { category: 'Shopping', confidence: 0.2, categorySource: 'MODEL', needsReview: true },
    ]);
  });

  test('money going out is never Income', async () => {
    answer = always('Income', 0.9, true);
    const [result] = await categoriseAll([debit('unknown thing')]);
    expect(result).toMatchObject({ category: 'Other', needsReview: true });
  });

  test('a repeated description is asked only once', async () => {
    answer = always('Food', 0.9, true);
    const results = await categoriseAll([debit('a'), debit('b'), debit('a')]);
    expect(results).toHaveLength(3);
    expect(calls).toEqual([['a', 'b']]);
  });

  test('the shared key is sent to the service', async () => {
    process.env.ML_API_KEY = 'test-key';
    answer = always('Food', 0.9, true);
    await categoriseAll([debit('a')]);
    delete process.env.ML_API_KEY;
    expect(lastKey).toBe('test-key');
  });

  test('a long list is sent in parts of 1000', async () => {
    answer = always('Food', 0.9, true);
    const items = Array.from({ length: 1500 }, (_, index) => debit(`shop ${index}`));
    expect(await categoriseAll(items)).toHaveLength(1500);
    expect(calls.map((call) => call.length)).toEqual([1000, 500]);
  });
});

describe('when the ML service has a problem, the keyword rules are used', () => {
  const food = { category: 'Food', confidence: null, categorySource: 'RULE', needsReview: false };

  test('service is down', async () => {
    process.env.ML_SERVICE_URL = 'http://127.0.0.1:1';
    expect(await categoriseAll([debit('SWIGGY order')])).toEqual([food]);
  });

  test('service answers with an error', async () => {
    answer = () => ({ status: 500 });
    expect(await categoriseAll([debit('SWIGGY order')])).toEqual([food]);
  });

  test('service answers with an unknown category', async () => {
    answer = always('Rockets', 0.9, true);
    expect(await categoriseAll([debit('SWIGGY order')])).toEqual([food]);
  });
});

describe('through the API', () => {
  const auth = (call) => call.set('Authorization', `Bearer ${token}`);

  test('import saves the confidence, and a correction ends the review', async () => {
    answer = always('Shopping', 0.2, false);
    const csv = 'Date,Description,Reference No,Debit,Credit\n2026-01-05,unknown thing,1,50,\n';
    await auth(request(app).post('/transactions/import'))
      .attach('file', Buffer.from(csv), 'a.csv')
      .expect(200);

    const [saved] = (await auth(request(app).get('/transactions'))).body;
    expect(saved).toMatchObject({ category: 'Shopping', confidence: 0.2, needsReview: true });

    const corrected = await auth(request(app).put(`/transactions/${saved.id}`)).send({
      date: '2026-01-05',
      description: saved.description,
      amountPaise: saved.amountPaise,
      type: saved.type,
      category: 'Other',
    });
    expect(corrected.body).toMatchObject({
      category: 'Other',
      confidence: null,
      categorySource: 'USER',
      needsReview: false,
    });
  });
});

describe('text used to choose a category', () => {
  const { paymentText } = require('../src/services/payee');

  test.each([
    ['UPI/DR/617745480129/SAMPLE STORE/HDFC/57500000/UPI', 'SAMPLE STORE'],
    ['UPI/CR/617745480129/SAMPLE NAME/PUNB/2226/Payment from PhonePe', 'SAMPLE NAME'],
    ['UPI/CR/617745480129/SAMPLE SHOP/UTIB/1000/Refund for your order', 'SAMPLE SHOP Refund for your order'],
    ['Paid to SAMPLE STORE, store.1@okbank (UPI 617745480129)', 'SAMPLE STORE'],
    ['Received from SAMPLE NAME (UPI 617745480129)', 'SAMPLE NAME'],
    ['Paid to XXXXXXXXpto, zepto.payu@okbank (UPI 617745480129)', 'zepto payu'],
    ['Paid to SAMPLE NAME, a.b@okbank (UPI 617745480129), note: Lunch', 'SAMPLE NAME Lunch'],
    ['Paid to SAMPLE NAME, note: UPI', 'SAMPLE NAME'],
    ['UPI/DR/SAMPLE KIRANA STORE/groceries', 'UPI/DR/SAMPLE KIRANA STORE/groceries'],
    ['ATM CASH WITHDRAWAL', 'ATM CASH WITHDRAWAL'],
  ])('%s', (description, text) => {
    expect(paymentText(description)).toBe(text);
  });
});

describe('type of shop in the name', () => {
  const { shopCategory } = require('../src/services/keywordRules');

  test.each([
    ['Sample Petrol Pump', 'Transport'],
    ['City Medical & General Store', 'Health'],
    ['Sample Metro Mart', 'Groceries'],
    ['Sample Stationers', 'Shopping'],
    ['Sample Cafe', 'Food'],
    ['Smart Solutions', null],
    ['', null],
  ])('%s', (name, expected) => {
    expect(shopCategory(name)).toBe(expected);
  });
});

describe('people and shops', () => {
  const { isPerson, payeeKey } = require('../src/services/payee');

  test.each([
    ['UPI/DR/617745480129/ASHA  SHARMA/HDFC/57500000/UPI', true],
    ['Paid to Ravi Kumar (UPI 617745480129)', true],
    ['Paid to XXXXXXXXarma, asha@okbank (UPI 617745480129)', true],
    ['Paid to XXXXXXXXqwer, 9000000000@okbank (UPI 617745480129)', true],
    ['Paid to Gupta Kirana Store (UPI 617745480129)', false],
    ['Paid to Sharma And Sons (UPI 617745480129)', false],
    ['Paid to Ravi Sharma, paytmqr2810@paytm (UPI 617745480129)', false],
    ['Paid to ZUDIO (UPI 617745480129)', false],
    ['SALARY SHARMA', false],
  ])('%s', (description, expected) => {
    expect(isPerson(description)).toBe(expected);
  });

  test('one person has the same key in a bank and in an app', () => {
    expect(payeeKey('UPI/DR/617745480129/ASHA  SHARMA/HDFC/575/UPI')).toBe(
      payeeKey('Paid to Asha Sharma (UPI 999945480129)')
    );
  });

  test('two hidden names with different UPI ids stay apart', () => {
    expect(payeeKey('Paid to XXXXXXXXjain, one@okbank (UPI 617745480129)')).not.toBe(
      payeeKey('Paid to XXXXXXXXjain, two@okbank (UPI 617745480128)')
    );
  });
});
