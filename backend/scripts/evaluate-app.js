// Measures what the app really does: model, rules and review list together.
// The ML service must be running (ML_SERVICE_URL in .env).
// Usage: node scripts/evaluate-app.js <test.csv>

require('dotenv').config({ quiet: true });
const { readCsv } = require('./lib/csv');
const { score } = require('./lib/metrics');
const { categoriseAll } = require('../src/services/categoriser');
const { predictCategories } = require('../src/services/mlClient');

const percent = (value) => `${(value * 100).toFixed(1)}%`;

async function main() {
  const [inputFile] = process.argv.slice(2);
  if (!inputFile) throw new Error('Usage: node scripts/evaluate-app.js <test.csv>');
  if (!(await predictCategories(['check']))) throw new Error('The ML service is not running');

  const rows = readCsv(inputFile);
  const results = await categoriseAll(rows);
  const all = score(
    rows.map((row) => row.category),
    results.map((result) => result.category)
  );
  const accepted = rows.filter((row, index) => !results[index].needsReview);
  const right = rows.filter(
    (row, index) => !results[index].needsReview && results[index].category === row.category
  );

  console.log(`Rows: ${rows.length}`);
  console.log(`Accuracy: ${percent(all.accuracy)}, macro F1: ${percent(all.macroF1)}`);
  console.log(`Filled in without asking: ${accepted.length} (${percent(accepted.length / rows.length)})`);
  console.log(`Correct among those: ${right.length} (${percent(right.length / accepted.length)})`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
