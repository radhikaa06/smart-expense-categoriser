const { hideRareWords } = require('../scripts/lib/hideRareWords');

const row = (userId, description) => ({ userId, description, type: 'DEBIT', category: 'Food' });
const texts = (rows) => rows.map((item) => item.description);

describe('hiding possible names in corrections', () => {
  test('a word only one user has is hidden', () => {
    const rows = [row(1, 'UPI Rahul milk'), row(1, 'UPI Rahul milk')];
    expect(texts(hideRareWords(rows, ['upi', 'milk'], 2))).toEqual([
      'UPI <WORD> milk',
      'UPI <WORD> milk',
    ]);
  });

  test('a word two users have is kept, for example a new shop', () => {
    const rows = [row(1, 'UPI Chaayos'), row(2, 'chaayos <UPI_ID>')];
    expect(texts(hideRareWords(rows, ['upi'], 2))).toEqual(['UPI Chaayos', 'chaayos <UPI_ID>']);
  });

  test('names next to digits or in other scripts are hidden too', () => {
    const rows = [row(1, 'milk rahul123'), row(1, 'milk राहुल')];
    expect(texts(hideRareWords(rows, ['milk'], 2)).join()).not.toMatch(/rahul|राहुल/);
  });

  test('a row with nothing left is dropped, and userId is never returned', () => {
    const result = hideRareWords([row(1, 'Rahul 123'), row(1, 'milk')], ['milk'], 2);
    expect(result).toEqual([{ description: 'milk', type: 'DEBIT', category: 'Food' }]);
  });
});
