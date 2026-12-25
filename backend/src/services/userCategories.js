const prisma = require('../prisma');
const { plainWords } = require('../plainWords');
const { categoriseAll } = require('./categoriser');
const { payeeKey } = require('./payee');

// Money to and from the same person can mean different things.
const keyOf = ({ description, type }) => `${type} ${payeeKey(description)}`;

/**
 * Reads what this user taught the app.
 * - byChoice: the category the user chose for this shop or person. When they
 *   chose two different ones for one name, there is no single answer (null).
 * - byWord: the own category that has a word of this description. A longer
 *   word says more, so "gym shop" wins over "gym".
 */
async function readOwnRules(userId) {
  const [chosen, categories] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, categorySource: 'USER', category: { not: null } },
      select: { description: true, type: true, category: true },
    }),
    prisma.category.findMany({ where: { userId }, orderBy: { id: 'asc' } }),
  ]);

  const choices = new Map();
  for (const row of chosen) {
    const key = keyOf(row);
    const isSame = !choices.has(key) || choices.get(key) === row.category;
    choices.set(key, isSame ? row.category : null);
  }

  const words = categories
    .flatMap((category) => category.words.map((word) => ({ word, name: category.name })))
    .sort((a, b) => b.word.length - a.word.length);

  return {
    byChoice: (item) => choices.get(keyOf(item)) ?? null,
    byWord: (item) => {
      // Spaces on both sides mean whole words only.
      const text = ` ${plainWords(item.description)} `;
      return words.find(({ word }) => text.includes(` ${word} `))?.name ?? null;
    },
  };
}

const fromOwnRule = (category) => ({
  category,
  confidence: null,
  // A rule made by the user. Only the row they changed is "USER".
  categorySource: 'RULE',
  needsReview: false,
});

// Like categoriseAll, but what the user taught the app comes first. A choice
// is about one name, so it wins over a word that many names can have.
async function categoriseForUser(userId, transactions) {
  const { byChoice, byWord } = await readOwnRules(userId);
  const own = transactions.map((item) => byChoice(item) ?? byWord(item));
  const answers = await categoriseAll(transactions.filter((item, index) => !own[index]));
  return own.map((category) => (category ? fromOwnRule(category) : answers.shift()));
}

// Only these can be moved by a rule. Rows the user chose are never changed.
const notChosen = (row) => row.categorySource !== 'USER';

// The payments that match, but are not (or not surely) in this category yet.
async function findOutside(userId, category, matches) {
  const rows = await prisma.transaction.findMany({
    where: { userId },
    select: { id: true, description: true, type: true, category: true, categorySource: true, needsReview: true },
  });
  return rows.filter((row) => (row.needsReview || row.category !== category) && matches(row));
}

async function move(userId, category, rows) {
  if (rows.length === 0) return 0;
  const { count } = await prisma.transaction.updateMany({
    where: { id: { in: rows.map((row) => row.id) }, userId },
    data: fromOwnRule(category),
  });
  return count;
}

/**
 * After a correction, gives the same category to the payments with this name.
 *
 * @returns {Promise<number>} how many other payments were changed
 */
async function applyChoice(userId, transaction) {
  const { byChoice } = await readOwnRules(userId);
  if (!byChoice(transaction)) return 0;
  const key = keyOf(transaction);
  const rows = await findOutside(userId, transaction.category, (row) => keyOf(row) === key);
  return move(userId, transaction.category, rows.filter(notChosen));
}

/**
 * After an own category was saved, moves the payments that have its words.
 *
 * @returns {Promise<{ moved: number, kept: number }>} `kept` counts payments
 *   with these words that stay, because the user sorted that name before
 */
async function applyWords(userId, category) {
  const { byChoice, byWord } = await readOwnRules(userId);
  const rows = await findOutside(userId, category, (row) => byWord(row) === category);
  const free = rows.filter((row) => notChosen(row) && (byChoice(row) ?? category) === category);
  return { moved: await move(userId, category, free), kept: rows.length - free.length };
}

module.exports = { categoriseForUser, applyChoice, applyWords };
