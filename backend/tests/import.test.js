require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/prisma');
const { rupeesToPaise, parseDate, parseStatement } = require('../src/services/statementParser');
const { readStatementFile, toCsv } = require('../src/services/statementFile');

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
      notPaid: 0,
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

describe('original PDF and Excel statements', () => {
  const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name));
  const read = (name, password) => readStatementFile(fixture(name), password);

  // The same made-up rows that fixtures/make_statements.py writes.
  const shops = [
    'SAMPLE KIRANA STORE/groceries',
    'SAMPLE FOOD DELIVERY/order payment for dinner',
    'SAMPLE PHARMACY/medicines',
    'SAMPLE METRO/travel card',
  ];
  function expectedRows(count, firstMonth) {
    return Array.from({ length: count }, (_, i) => {
      const isCredit = i % 9 === 4;
      const month = String(firstMonth + Math.floor(i / 28)).padStart(2, '0');
      return {
        date: `2026-${month}-${String((i % 28) + 1).padStart(2, '0')}`,
        type: isCredit ? 'CREDIT' : 'DEBIT',
        amountPaise: isCredit ? 100050 : 10025 + i * 700,
        reference: `REF${String(i).padStart(6, '0')}`,
        description: isCredit
          ? 'SALARY CREDIT SAMPLE COMPANY'
          : `UPI/DR/6177454${String(i).padStart(5, '0')}/${shops[i % 4]}/UPI`,
      };
    });
  }

  test('reads every field of a PDF without lines, over two pages', async () => {
    const { rows, errors } = await read('plain.pdf');
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(70);
    expect(rows).toMatchObject(expectedRows(70, 1));
  });

  test('reads a PDF grid with centred rows and wrapped names', async () => {
    expect((await read('grid.pdf')).rows).toMatchObject(expectedRows(40, 7));
  });

  test('reads a PDF with the newest transaction first', async () => {
    expect((await read('newest-first.pdf')).rows).toMatchObject(expectedRows(40, 7).reverse());
  });

  test('refuses a PDF whose amounts do not match its balances', async () => {
    await expect(read('wrong-balance.pdf')).rejects.toMatchObject({ status: 422 });
  });

  test('explains that a scanned PDF cannot be read', async () => {
    await expect(read('scan.pdf')).rejects.toThrow('scanned picture');
  });

  test('refuses a broken PDF and a broken Excel file', async () => {
    await expect(readStatementFile(Buffer.from('%PDF-1.7 broken'))).rejects.toMatchObject({ status: 400 });
    await expect(
      readStatementFile(Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))
    ).rejects.toMatchObject({ status: 400 });
  });

  test('reads an Excel file with real dates and numbers', async () => {
    const { rows, errors } = await read('excel.xlsx');
    expect(errors).toEqual([]);
    expect(rows).toMatchObject([
      { date: '2026-07-01', type: 'DEBIT', amountPaise: 124050 },
      { date: '2026-07-02', type: 'CREDIT', amountPaise: 4500000 },
      { date: '2026-07-03', type: 'DEBIT', amountPaise: 2000 },
    ]);
  });

  test('asks for the password, then imports; the converted CSV adds nothing again', async () => {
    const send = (route, content, name, password) => {
      const call = request(app).post(`/transactions/${route}`).set('Authorization', `Bearer ${tokenB}`);
      if (password) call.field('password', password);
      return call.attach('file', content, name);
    };
    const pdf = fixture('password.pdf');

    const locked = await send('import', pdf, 'a.pdf');
    expect(locked.status).toBe(422);
    expect(locked.body.code).toBe('PDF_PASSWORD');

    const saved = await send('import', pdf, 'a.pdf', 'sample-123');
    expect(saved.body).toMatchObject({ totalRows: 40, imported: 40, failed: 0 });

    const converted = await send('convert', pdf, 'a.pdf', 'sample-123');
    expect(converted.body.rows).toBe(40);
    const again = await send('import', Buffer.from(converted.body.csv), 'a.csv');
    expect(again.body).toMatchObject({ imported: 0, duplicates: 40 });
  });

  test('knows a UPI payment again when the reference is written differently', async () => {
    const file = (reference, text) =>
      `${HEADER}\n05/05/2026,UPI/DR/617745499999/${text}/UPI,${reference},75.00,`;
    expect((await upload(tokenB, file('6.17745E+11', 'SAMPLE  SHOP'))).body.imported).toBe(1);
    const again = await upload(tokenB, file('617745499999', 'SAMPLE SHOP'));
    expect(again.body).toMatchObject({ imported: 0, duplicates: 1 });
  });

  test('does not let a description run as a formula in the converted CSV', () => {
    const csv = toCsv([
      { date: '2026-05-05', description: '=1+1', reference: '', type: 'DEBIT', amountPaise: 7505 },
    ]);
    expect(csv.split('\r\n')[1]).toBe("2026-05-05,'=1+1,,75.05,");
  });
});

describe('statements from UPI apps', () => {
  const read = (name) =>
    readStatementFile(fs.readFileSync(path.join(__dirname, 'fixtures', name)));

  test('reads a PhonePe PDF with one amount column', async () => {
    const { rows, errors } = await read('phonepe.pdf');
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(10);
    const people = ['SAMPLE TEA STALL', 'SAMPLE KIRANA STORE', 'SAMPLE FRIEND'];
    rows.forEach((row, i) => {
      const verb = i === 4 ? 'Received from' : 'Paid to';
      expect(row).toMatchObject({
        date: `2026-12-${24 - i}`,
        type: i === 4 ? 'CREDIT' : 'DEBIT',
        amountPaise: 100000 + i * 2500,
        description: `${verb} ${people[i % 3]} (UPI 6353000000${String(i).padStart(2, '0')})`,
      });
    });
  });

  test('reads a BHIM PDF, names the other person and leaves out failed payments', async () => {
    const { rows, errors, notPaid } = await read('bhim.pdf');
    expect(errors).toEqual([]);
    expect(notPaid).toBe(1);
    expect(rows).toHaveLength(7);
    expect(rows.slice(0, 2)).toMatchObject([
      {
        date: '2026-12-10',
        type: 'DEBIT',
        amountPaise: 5050,
        description: 'Paid to SAMPLE TEA STALL, sample0@okbank (UPI 634400000000)',
      },
      {
        date: '2026-12-11',
        type: 'CREDIT',
        amountPaise: 6050,
        description: 'Received from SAMPLE KIRANA STORE, sample1@okbank (UPI 634400000001)',
      },
    ]);
  });

  const people = ['SAMPLE TEA STALL', 'SAMPLE KIRANA STORE', 'SAMPLE FRIEND'];
  const expected = (dates, rupees, upi) =>
    dates.map((date, i) => ({
      date,
      type: i === 3 ? 'CREDIT' : 'DEBIT',
      amountPaise: (rupees + i) * 100,
      description: `${i === 3 ? 'Received from' : 'Paid to'} ${people[i % 3]} (UPI ${upi}0${i})`,
    }));

  test('reads a PDF in the Google Pay layout', async () => {
    const { rows, errors } = await read('google-pay.pdf');
    const dates = [20, 19, 18, 17, 16, 15, 14, 13].map((day) => `2026-12-${day}`);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(8);
    expect(rows).toMatchObject(expected(dates, 1200, '6355000000'));
  });

  test('reads a PDF in the Paytm layout and finds the missing year', async () => {
    const { rows, errors } = await read('paytm.pdf');
    const dates = ['2027-01-02', ...[31, 30, 29, 28, 27, 26, 25].map((day) => `2026-12-${day}`)];
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(8);
    expect(rows).toMatchObject(expected(dates, 80, '6356000000'));
  });

  test('reads a CSV with the name, UPI ID and note in their own columns', () => {
    const { rows, errors } = parseStatement(
      [
        'Transaction ID,Date,Time,Transaction Type,Name,UPI ID,Amount (INR),Note,Status',
        'T1,2026-11-01,08:42:15,DEBIT,Sample Cafe,cafe@okbank,78.0,Breakfast,SUCCESS',
        'T2,2026-11-01,09:42:15,DEBIT,Sample Cafe,cafe@okbank,78.0,Breakfast,SUCCESS',
        'T3,2026-11-02,08:42:15,DEBIT,Sample Cafe,cafe@okbank,50.0,,FAILED',
      ].join('\n')
    );
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-11-01',
      type: 'DEBIT',
      amountPaise: 7800,
      description: 'Paid to Sample Cafe, cafe@okbank, note: Breakfast',
    });
    // Two equal payments on one day are kept, because their ids differ.
    expect(rows[0].fingerprint).not.toBe(rows[1].fingerprint);
  });

  test('reads a CSV with Paid and Received and a UPI number', () => {
    const { rows } = parseStatement(
      'Date,Transaction_Type,Counterparty_Name,UPI_ID,UPI_Transaction_ID,Amount,Status\n2026-11-03,Received,Sample Friend,friend@okbank,630739104852,1500.0,Completed'
    );
    expect(rows).toMatchObject([
      {
        type: 'CREDIT',
        amountPaise: 150000,
        description: 'Received from Sample Friend, friend@okbank (UPI 630739104852)',
      },
    ]);
  });

  test('reads the columns of a Paytm Excel export', () => {
    const { rows } = parseStatement(
      'Date,Time,Transaction Details,Your Account,Amount,UPI Ref No.\n24/12/2026,10:15:00,Paid to SAMPLE SHOP,Bank,-200.00,635600000001\n23/12/2026,10:15:00,Received from SAMPLE,Bank,+50,635600000002'
    );
    expect(rows).toMatchObject([
      { type: 'DEBIT', amountPaise: 20000, description: 'Paid to SAMPLE SHOP (UPI 635600000001)' },
      { type: 'CREDIT', amountPaise: 5000, description: 'Received from SAMPLE (UPI 635600000002)' },
    ]);
  });

  test('takes the direction from the text when there is no type column', () => {
    const { rows, errors } = parseStatement(
      'Date,Details,Amount\n24 Dec 2026,Paid to SAMPLE SHOP,Rs.50\n"Dec 23, 2026",Received from SAMPLE,₹75.50\n23 Dec 2026,tea,20'
    );
    expect(rows).toMatchObject([
      { date: '2026-12-24', type: 'DEBIT', amountPaise: 5000 },
      { date: '2026-12-23', type: 'CREDIT', amountPaise: 7550 },
    ]);
    expect(errors).toEqual([
      { row: 4, message: 'It is not clear if this money was paid or received' },
    ]);
  });

  test('counts a payment once when it is in the bank and the PhonePe statement', async () => {
    const bank = `${HEADER}\n25/12/2026,UPI/DR/635300000000/SAMPLE TEA/SBIN/1/UPI,R1,"1,000.00",\n`;
    expect((await upload(tokenA, bank)).body.imported).toBe(1);
    const pdf = fs.readFileSync(path.join(__dirname, 'fixtures', 'phonepe.pdf'));
    const result = await upload(tokenA, pdf, 'phonepe.pdf');
    expect(result.body).toMatchObject({ totalRows: 10, imported: 9, duplicates: 1 });
  });

  test('keeps a payment and its refund that share one UPI number', async () => {
    const both = `${HEADER}\n20/11/2026,UPI/DR/632400000001/SHOP/UPI,,90.00,\n21/11/2026,UPI/CR/632400000001/SHOP/UPI,,,90.00\n`;
    expect((await upload(tokenA, both)).body.imported).toBe(2);
  });
});

describe('remembering the category of a name', () => {
  const line = (day, id, name) => `${day}/03/2026,UPI/DR/6111000000${id}/${name}/SBIN/1/UPI,,50.00,`;
  const list = async (token) =>
    (
      await request(app)
        .get('/transactions?month=2026-03&sort=oldest')
        .set('Authorization', `Bearer ${token}`)
    ).body;
  const choose = (row, category) =>
    request(app)
      .put(`/transactions/${row.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        date: row.date.slice(0, 10),
        description: row.description,
        amountPaise: row.amountPaise,
        type: row.type,
        category,
      });

  test('one correction changes the same name, now and in later uploads', async () => {
    const file = [HEADER, line('01', '01', 'ASHA SHARMA'), line('02', '02', 'ASHA  SHARMA'), line('03', '03', 'RAVI KUMAR')].join('\n');
    await upload(tokenA, file);
    await upload(tokenB, file);
    const before = await list(tokenA);
    expect(before.map((row) => [row.category, row.needsReview])).toEqual([
      ['Transfers', false],
      ['Transfers', false],
      ['Transfers', false],
    ]);

    const saved = await choose(before[0], 'Food');
    expect(saved.body).toMatchObject({ category: 'Food', categorySource: 'USER', alsoChanged: 1 });

    await upload(tokenA, [HEADER, line('04', '04', 'Asha Sharma')].join('\n'));
    expect((await list(tokenA)).map((row) => row.category)).toEqual([
      'Food',
      'Food',
      'Transfers',
      'Food',
    ]);
    // Another user keeps their own categories.
    expect((await list(tokenB)).map((row) => row.category)).toEqual([
      'Transfers',
      'Transfers',
      'Transfers',
    ]);
  });

  test('two different choices for one name change nothing else', async () => {
    const rows = await list(tokenA);
    const saved = await choose(rows[1], 'Health');
    expect(saved.body.alsoChanged).toBe(0);
    expect((await list(tokenA)).map((row) => row.category)).toEqual([
      'Food',
      'Health',
      'Transfers',
      'Food',
    ]);
  });
});

describe('statements downloaded from a bank', () => {
  // Same layout as a real bank file, with made-up details.
  const bankFile = [
    'ACCOUNT STATEMENT,,,,,,',
    'Account Name,SAMPLE NAME,,,Account Number,,',
    'Statement Date,31-Jul-26,,,Nominee,SAMPLE,',
    ',,,,,,',
    'Transaction Date,Value Date,Description/Narration,Cheque/Reference No.,Debit (INR),Credit (INR),Balance (INR)',
    '1-Jul-26,30-Jun-26,MONTHLY INTEREST PAYOUT,REF1,,158,"63,380.19"',
    '26-Jul-26,26-Jul-26,UPI/DR/SAMPLE SUPERMARKET/UPI,REF2,"2,331.88",,"61,048.31"',
    ',,Total,,"2,331.88",158.00,',
    ',,,,,,',
    'This is an auto-generated statement and requires no signature.,,,,,,',
  ].join('\n');

  test('finds the table, the bank column names and the short dates', () => {
    const result = parseStatement(bankFile);
    expect(result.errors).toEqual([]);
    expect(result.totalRows).toBe(2);
    expect(result.rows).toMatchObject([
      { date: '2026-07-01', amountPaise: 15800, type: 'CREDIT' },
      { date: '2026-07-26', amountPaise: 233188, type: 'DEBIT' },
    ]);
  });

  test('reads the same table when Excel saved it with tabs', () => {
    const withTabs = [
      'ACCOUNT STATEMENT\t\t\t\t\t\t',
      'Transaction Date\tValue Date\tDescription/Narration\tCheque/Reference No.\tDebit (INR)\tCredit (INR)\tBalance (INR)',
      '26-Jul-26\t26-Jul-26\tUPI/DR/SHOP, MAIN ROAD/UPI\tREF2\t"2,331.88"\t\t"61,048.31"',
    ].join('\r\n');
    const result = parseStatement(withTabs);
    expect(result.errors).toEqual([]);
    expect(result.rows).toMatchObject([
      { description: 'UPI/DR/SHOP, MAIN ROAD/UPI', amountPaise: 233188 },
    ]);
  });

  test('reads dates with month names and rejects impossible ones', () => {
    expect(parseDate('26-Jun-26')).toBe('2026-06-26');
    expect(parseDate('1 Jul 2026')).toBe('2026-07-01');
    expect(parseDate('31-Feb-26')).toBeNull();
    expect(parseDate('10-Xyz-26')).toBeNull();
  });

  test('still reports a transaction with a broken date', () => {
    const result = parseStatement(bankFile.replace('26-Jul-26,26-Jul-26', 'abc,abc'));
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
  });

  test('still names the columns it cannot find', () => {
    expect(() => parseStatement('Date,Narration,Amount\n1-Jul-26,tea,20')).toThrow(
      'Missing column(s): debit, credit'
    );
  });
});
