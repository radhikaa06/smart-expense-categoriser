// Measures the keyword rules on a labelled file.
// Usage: node scripts/evaluate-rules.js <test.csv>
// The file needs the columns: description, type, category

const { readCsv } = require('./lib/csv');
const { score } = require('./lib/metrics');
const { categorise } = require('../src/services/keywordRules');

const [inputFile] = process.argv.slice(2);
if (!inputFile) {
  console.error('Usage: node scripts/evaluate-rules.js <test.csv>');
  process.exit(1);
}

const rows = readCsv(inputFile);
const actual = rows.map((row) => row.category);
const predicted = rows.map((row) => categorise(row.description, row.type).category);
const result = score(actual, predicted);

const percent = (value) => `${(value * 100).toFixed(1)}%`;

console.log(`Rows: ${rows.length}`);
console.log(`Accuracy: ${percent(result.accuracy)}`);
console.log(`Macro F1: ${percent(result.macroF1)}`);

console.log('\nPer category:');
console.table(
  result.perCategory.map((item) => ({
    category: item.category,
    precision: percent(item.precision),
    recall: percent(item.recall),
    f1: percent(item.f1),
    rows: item.support,
  }))
);

console.log('Confusion matrix (row = true category, column = predicted):');
console.table(result.matrix);
