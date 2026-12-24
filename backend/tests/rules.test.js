const { CATEGORIES, categorise } = require('../src/services/keywordRules');
const { maskDescription } = require('../scripts/lib/mask');
const { score } = require('../scripts/lib/metrics');
const { stratifiedSplit } = require('../scripts/lib/split');

describe('keyword rules', () => {
  const category = (description, type = 'DEBIT') => categorise(description, type).category;

  test('finds a keyword inside a UPI description, in any letter case', () => {
    expect(categorise('UPI/DR/SWIGGY/order payment', 'DEBIT')).toEqual({
      category: 'Food',
      keyword: 'swiggy',
    });
  });

  test('matches whole words only', () => {
    expect(category('COLA DISTRIBUTORS')).toBe('Other');
    expect(category('OLA ride')).toBe('Transport');
    expect(category('JIOMART order')).toBe('Groceries');
    expect(category('JIO prepaid')).toBe('Bills & Recharge');
  });

  test('keywords learned from the train notes do not break older matches', () => {
    expect(category('ola auto to station')).toBe('Transport');
    expect(category('auto to hospital')).toBe('Transport');
    expect(category('INDIAN OIL petrol pump')).toBe('Transport');
    expect(category('veg fried rice')).toBe('Food');
    expect(category('Reliance Stocks', 'CREDIT')).toBe('Income');
  });

  test('the more specific rule wins', () => {
    expect(category('SWIGGY INSTAMART')).toBe('Groceries');
    expect(category('AMAZON PAY mobile recharge')).toBe('Bills & Recharge');
  });

  test('income keywords apply only to credits', () => {
    expect(category('SALARY CREDIT', 'CREDIT')).toBe('Income');
    expect(category('LOAN INTEREST', 'DEBIT')).toBe('Other');
  });

  test('gives Other when nothing matches', () => {
    expect(categorise('UPI/DR/unknown shop', 'DEBIT')).toEqual({
      category: 'Other',
      keyword: null,
    });
  });

  test('only returns categories from the list', () => {
    expect(CATEGORIES).toContain(category('ATM CASH WITHDRAWAL'));
    expect(CATEGORIES).toContain(category('NEFT transfer'));
  });
});

describe('masking', () => {
  test('hides UPI ids, phone numbers, account numbers and reference numbers', () => {
    expect(maskDescription('UPI/DR/412345678901/SWIGGY/someone.name@okbank/9876543210')).toBe(
      'UPI/DR/<NUMBER>/SWIGGY/<UPI_ID>/<PHONE>'
    );
    expect(maskDescription('TRF TO XXXXXX1234  +91 9876543210')).toBe('TRF TO <ACCOUNT> <PHONE>');
  });

  test('keeps short numbers and merchant words', () => {
    expect(maskDescription('PIZZA ORDER 42')).toBe('PIZZA ORDER 42');
  });
});

describe('scores', () => {
  test('matches a small example worked out by hand', () => {
    //   true:      A A A B B C
    //   predicted: A A B B B A
    // A: precision 2/3, recall 2/3, F1 2/3
    // B: precision 2/3, recall 2/2, F1 0.8
    // C: precision 0,   recall 0,   F1 0
    const result = score(['A', 'A', 'A', 'B', 'B', 'C'], ['A', 'A', 'B', 'B', 'B', 'A']);

    expect(result.accuracy).toBeCloseTo(4 / 6);
    expect(result.macroF1).toBeCloseTo((2 / 3 + 0.8 + 0) / 3);
    expect(result.matrix.A).toEqual({ A: 2, B: 1, C: 0 });
    expect(result.matrix.C).toEqual({ A: 1, B: 0, C: 0 });
  });
});

describe('train and test split', () => {
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => ({ description: `a${i}`, category: 'A' })),
    ...Array.from({ length: 5 }, (_, i) => ({ description: `b${i}`, category: 'B' })),
  ];

  test('keeps the category mix and loses no rows', () => {
    const { train, test } = stratifiedSplit(rows, 0.2, 42);

    expect(test.filter((row) => row.category === 'A')).toHaveLength(2);
    expect(test.filter((row) => row.category === 'B')).toHaveLength(1);
    expect(train).toHaveLength(12);
    expect(new Set([...train, ...test]).size).toBe(15);
  });

  test('the same seed gives the same test set', () => {
    const first = stratifiedSplit(rows, 0.2, 42).test;
    const second = stratifiedSplit(rows, 0.2, 42).test;
    expect(second).toEqual(first);
  });
});
