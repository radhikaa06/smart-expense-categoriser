// Builds a list of notes with SUGGESTED categories for a person to check.
// Usage: node scripts/suggest-labels.js <Daily Household Transactions.csv> <output.csv> [used.csv]
//
// With a third file, only notes that are not in that file are written, without
// a limit per category. They are extra training rows for ml-service/retrain.py.
//
// Source: Kaggle "Daily Transactions Dataset" (prasad22). These are short
// hand-written expense notes, not bank narrations.
//
// Suggestions come from the category the original author chose, plus the
// corrections below. The keyword rules are NOT used here: labels made by the
// rules would make the rules look perfect when we measure them.

const fs = require('node:fs');
const { readCsv, writeCsv } = require('./lib/csv');
const { maskDescription } = require('./lib/mask');
const { CATEGORIES } = require('../src/services/keywordRules');

const SEED = 42;
// Large categories are capped so they do not drown the small ones.
const MAX_ROWS = { Food: 90, Groceries: 90, Transport: 75, Shopping: 75 };

// "category/subcategory" in the source file (lower case) -> our category.
// A plain "category" is used when the pair is not listed.
const SOURCE_MAP = {
  food: 'Food',
  'food/grocery': 'Groceries',
  'food/milk': 'Groceries',
  'food/eggs': 'Groceries',
  'food/fruits': 'Groceries',
  'food/vegetables': 'Groceries',
  'food/onions': 'Groceries',
  'food/potato': 'Groceries',
  'food/bread': 'Groceries',
  'food/curd': 'Groceries',
  'food/biscuits': 'Groceries',
  'food/flour mill': 'Groceries',
  'household/kirana': 'Groceries',
  'household/toiletries': 'Groceries',
  household: 'Shopping',
  apparel: 'Shopping',
  'apparel/laundry': 'Other',
  beauty: 'Other',
  grooming: 'Other',
  gift: 'Shopping',
  'family/clothes': 'Shopping',
  'family/gift': 'Shopping',
  'family/makeup': 'Shopping',
  'family/misc': 'Shopping',
  'family/medicine': 'Health',
  'education/stationary': 'Shopping',
  'education/school supplies': 'Shopping',
  'culture/movie': 'Entertainment',
  'culture/books': 'Shopping',
  'tourism/entry fees': 'Entertainment',
  health: 'Health',
  transportation: 'Transport',
  'subscription/mobile service provider': 'Bills & Recharge',
  'subscription/tata sky': 'Bills & Recharge',
  'subscription/cable tv': 'Bills & Recharge',
  'subscription/wifi internet service': 'Bills & Recharge',
  'subscription/audible': 'Entertainment',
  'subscription/amazon prime': 'Entertainment',
  'subscription/kindle unlimited': 'Entertainment',
  'water (jar /tanker)': 'Bills & Recharge',
  investment: 'Transfers',
  'public provident fund': 'Transfers',
  'recurring deposit': 'Transfers',
  'fixed deposit': 'Transfers',
  'share market': 'Transfers',
  salary: 'Income',
  bonus: 'Income',
  interest: 'Income',
  'dividend earned on shares': 'Income',
  'maturity amount': 'Income',
  'gpay reward': 'Income',
};

// Corrections for notes where the source category does not fit ours.
const CORRECTIONS = [
  [/first servicing|tours and travel|cancellation charges/i, 'Transport'],
  [/repair|servicing|altering|fitting|plumber|tip to cleaner|sewing|battery check|distilled water refill/i, 'Other'],
  [/two wheeler/i, 'Other'],
  [/^public provident fund$/i, 'Transfers'],
  [/^from family$|gift from inlaws|^wedding gift$|return deposit|^scrap$|^neft from/i, 'Income'],
  [/hair oil|razor|hair removal|naphthalene|biscuits$|parle g|krack jack|^paneer|^bhindi$|^rice$|^paav$|pav bhaji masala|papad packet|noodles packet|^pickle$/i, 'Groceries'],
  [/shoe polish|kalnirnay|clock cell|mi band|gulal|kandil|firecracker|ganesh idol|lens cleaner|kg soil|window cleaner|^flowers$|shopping at/i, 'Shopping'],
  [/dry cleaning|courier|pvc card|puc card|pan card|aadhar|income tax filing|\bcharges?$|card fee|opening fee|garbage collector|cleaning drainage|^rent$|^maid$|^cook$|july salary|donation|participation fee|exam form|vargini|temple$|^fine$|^toi$/i, 'Other'],
  [/electricity bill|internet renewal|gas connection|hp cylinder|sim card|provider fi router|tata sky stb/i, 'Bills & Recharge'],
  [/ott platform|amazon prime|tambola|fifa/i, 'Entertainment'],
  [/^petrol$|toll\+petrol|sayaji baug express/i, 'Transport'],
  [/to savings account|splitwise|money transfer/i, 'Transfers'],
  [/mobile cover|phone cover|ipad cover|earphones|laptop table|hanger|screw driver kit|umbrella$|stationary \(/i, 'Shopping'],
  [/^specs$|frame for specs|nosebud/i, 'Health'],
  [/farewell contribution|^to family$|^for friend$|birthday gift$|rakshabandhan ova?lini/i, 'Other'],
  [/xerox|print ?out|photo paper print/i, 'Other'],
  [/all out|kala hit|sanitary napkins/i, 'Groceries'],
  [/^flour mill$/i, 'Groceries'],
];

// Notes that say too little for anybody to label.
const TOO_VAGUE = /^(smart|change|renewal|ex|misc expense|offering|refilling|lumpsum|subscription|cakes?|2|rd|glasses remaining|glasses advance|refund|unused funds|fund withdrawal|emi 1|subscription 1yr|1 month subscription|3 months subscription mobile|jeevan drop|to family|for family|1 jar|5 litres can|1 dozen|csr|park inn goa|monthly recharge|hari oil depo coupon|subscription 1 yr|amazon pay cashback.*)$/i;

// Two different kinds of items in one note: the person has to decide.
const MIXED = /\+/;

const FILLER = new Set([
  'kg', 'gm', 'lit', 'liter', 'litres', 'ml', 'pcs', 'pc', 'rs', 'half', 'pav', 'kilo',
  'packet', 'packets', 'return', 'returns', 'single', 'and', 'the', 'of', 'for',
]);

// Same words in any order, without numbers and units, count as one note.
// This stops "milk 1lit" landing in train and "1 lit milk" landing in test.
function duplicateKey(text) {
  const words = text.toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ');
  return [...new Set(words.filter((word) => word.length > 1 && !FILLER.has(word)))]
    .sort()
    .join(' ');
}

// Small seeded random generator, so every run picks the same rows.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(rows, random) {
  const result = [...rows];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const [inputFile, outputFile, usedFile] = process.argv.slice(2);
if (!inputFile || !outputFile) {
  console.error('Usage: node scripts/suggest-labels.js <source.csv> <output.csv> [used.csv]');
  process.exit(1);
}
if (fs.existsSync(outputFile)) {
  // A person may already have corrected this file. Never write over it.
  console.error(`${outputFile} already exists. Rename or move it first.`);
  process.exit(1);
}

// Notes in the used file count as seen, so a test note can never come back as
// a training row, not even with another quantity.
const seen = new Set(
  usedFile ? readCsv(usedFile).map((row) => duplicateKey(row.description)) : []
);
const candidates = [];
for (const row of readCsv(inputFile)) {
  const description = maskDescription(row.Note);
  const key = duplicateKey(description);
  if (!key || TOO_VAGUE.test(description) || seen.has(key)) continue;
  seen.add(key);

  const main = row.Category.toLowerCase();
  const pair = `${main}/${row.Subcategory.toLowerCase()}`;
  const correction = CORRECTIONS.find(([pattern]) => pattern.test(description));
  const mapped = SOURCE_MAP[pair] ?? SOURCE_MAP[main];

  const category = correction?.[1] ?? mapped ?? 'Other';
  // A mixed note with no clear category cannot teach the model anything.
  if (category === 'Other' && MIXED.test(description)) continue;

  candidates.push({
    description,
    type: row['Income/Expense'] === 'Income' ? 'CREDIT' : 'DEBIT',
    category,
    check: MIXED.test(description) || (!correction && !mapped) ? 'LOOK' : '',
    source_category: row.Subcategory ? `${row.Category} / ${row.Subcategory}` : row.Category,
  });
}

const random = seededRandom(SEED);
const chosen = CATEGORIES.flatMap((category) => {
  const rows = shuffle(candidates.filter((row) => row.category === category), random);
  // Prefer clear notes when a category has more rows than its limit.
  rows.sort((a, b) => (a.check ? 1 : 0) - (b.check ? 1 : 0));
  return usedFile ? rows : rows.slice(0, MAX_ROWS[category] ?? rows.length);
});

writeCsv(
  outputFile,
  ['description', 'type', 'category', 'check', 'source_category'],
  chosen
);
console.log(`${candidates.length} different notes, ${chosen.length} chosen for checking`);
console.table(
  CATEGORIES.map((category) => {
    const rows = chosen.filter((row) => row.category === category);
    return { category, rows: rows.length, look: rows.filter((row) => row.check).length };
  })
);
