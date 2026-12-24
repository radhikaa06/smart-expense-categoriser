// Splits the labelled data into a train file and a fixed test file.
// Usage: node scripts/split-data.js <labelled.csv> <output folder>
// The labelled file needs the columns: description, type, category

const path = require('node:path');
const { readCsv, writeCsv } = require('./lib/csv');
const { stratifiedSplit } = require('./lib/split');
const { CATEGORIES } = require('../src/services/keywordRules');

const TEST_SHARE = 0.2;
const SEED = 42;
const MIN_PER_CATEGORY = 30;
const COLUMNS = ['description', 'type', 'category'];

const [inputFile, outputFolder] = process.argv.slice(2);
if (!inputFile || !outputFolder) {
  console.error('Usage: node scripts/split-data.js <labelled.csv> <output folder>');
  process.exit(1);
}

const rows = readCsv(inputFile);
const unknown = [...new Set(rows.map((row) => row.category))].filter(
  (category) => !CATEGORIES.includes(category)
);
if (unknown.length > 0) {
  console.error(`Unknown categories in the file: ${unknown.join(', ')}`);
  process.exit(1);
}

const { train, test } = stratifiedSplit(rows, TEST_SHARE, SEED);
writeCsv(path.join(outputFolder, 'train.csv'), COLUMNS, train);
writeCsv(path.join(outputFolder, 'test.csv'), COLUMNS, test);

console.log(`Total ${rows.length} rows: ${train.length} train, ${test.length} test (seed ${SEED})`);
console.table(
  CATEGORIES.map((category) => {
    const total = rows.filter((row) => row.category === category).length;
    return { category, total, enough: total >= MIN_PER_CATEGORY ? 'yes' : 'NO' };
  })
);
