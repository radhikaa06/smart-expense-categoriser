// Saves the categories chosen by users as extra training data.
// Usage: node scripts/export-corrections.js <train.csv> <output.csv>
//
// Descriptions can hold names of people. Two steps protect them:
// 1. maskDescription removes UPI ids, phone, account and reference numbers.
// 2. A word is kept only if the training data or the keyword rules already
//    know it, or if at least MIN_USERS different users have it. Any other word
//    could be somebody's name, so it becomes <WORD>.
// A common first name used by two users can still get through, so read the
// file before using it.

require('dotenv').config({ quiet: true });
const { readCsv, writeCsv } = require('./lib/csv');
const { maskDescription } = require('./lib/mask');
const { hideRareWords } = require('./lib/hideRareWords');
const { CATEGORIES, KEYWORDS } = require('../src/services/keywordRules');
const prisma = require('../src/prisma');

const MIN_USERS = 2;

async function main() {
  const [trainFile, outputFile] = process.argv.slice(2);
  if (!trainFile || !outputFile) {
    throw new Error('Usage: node scripts/export-corrections.js <train.csv> <output.csv>');
  }

  const rows = await prisma.transaction.findMany({
    // The model only knows the built-in categories, and the name of an own
    // category is private.
    where: { categorySource: 'USER', category: { in: CATEGORIES } },
    select: { userId: true, description: true, type: true, category: true },
    orderBy: { id: 'asc' },
  });
  const masked = rows.map((row) => ({ ...row, description: maskDescription(row.description) }));
  const knownTexts = [...readCsv(trainFile).map((row) => row.description), ...KEYWORDS];
  const safe = hideRareWords(masked, knownTexts, MIN_USERS);

  writeCsv(outputFile, ['description', 'type', 'category'], safe);
  console.log(`${rows.length} corrections found, ${safe.length} saved to ${outputFile}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
