const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { readCsv } = require('../scripts/lib/csv');

const SCRIPT = path.join(__dirname, '../scripts/suggest-labels.js');
let folder;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'labels-'));
});
afterEach(() => fs.rmSync(folder, { recursive: true }));

test('a used file leaves out notes that are already in it, also with another quantity', () => {
  const file = (name) => path.join(folder, name);
  // Made-up rows in the format of the source file.
  fs.writeFileSync(
    file('source.csv'),
    'Note,Category,Subcategory,Income/Expense\n' +
      '1 lit milk,Food,Milk,Expense\nveg pizza,Food,Dinner,Expense\nbus to college,Transportation,Bus,Expense\n'
  );
  fs.writeFileSync(file('used.csv'), 'description,category\nmilk 2 lit,Groceries\n');

  execFileSync(process.execPath, [SCRIPT, file('source.csv'), file('new.csv'), file('used.csv')]);

  const rows = readCsv(file('new.csv')).map((row) => [row.description, row.category]);
  expect(rows).toEqual([['veg pizza', 'Food'], ['bus to college', 'Transport']]);
});
