const prisma = require('../prisma');
const { categoriseAll } = require('./categoriser');
const { payeeKey } = require('./payee');

// Money to and from the same person can mean different things.
const keyOf = ({ description, type }) => `${type} ${payeeKey(description)}`;

// Collects what the user chose for each shop or person. When the user chose
// two different categories for one name, there is no single answer, so that
// name is left out.
async function readChoices(userId) {
  const chosen = await prisma.transaction.findMany({
    where: { userId, categorySource: 'USER', category: { not: null } },
    select: { description: true, type: true, category: true },
  });
  const choices = new Map();
  for (const row of chosen) {
    const key = keyOf(row);
    const isSame = !choices.has(key) || choices.get(key) === row.category;
    choices.set(key, isSame ? row.category : null);
  }
  return choices;
}

const fromChoice = (category) => ({
  category,
  confidence: null,
  // A rule made from the user's choice. Only the row they changed is "USER".
  categorySource: 'RULE',
  needsReview: false,
});

// Like categoriseAll, but the user's earlier choices come first.
async function categoriseForUser(userId, transactions) {
  const choices = await readChoices(userId);
  const unknown = transactions.filter((item) => !choices.get(keyOf(item)));
  const answers = await categoriseAll(unknown);
  const byItem = new Map(unknown.map((item, index) => [item, answers[index]]));
  return transactions.map((item) => byItem.get(item) ?? fromChoice(choices.get(keyOf(item))));
}

/**
 * After a correction, gives the same category to the other payments with this
 * name. Rows the user chose themselves are never changed.
 *
 * @returns {Promise<number>} how many other payments were changed
 */
async function applyChoice(userId, transaction) {
  const key = keyOf(transaction);
  if (!(await readChoices(userId)).get(key)) return 0;

  const others = await prisma.transaction.findMany({
    where: {
      userId,
      type: transaction.type,
      id: { not: transaction.id },
      OR: [{ categorySource: null }, { categorySource: { not: 'USER' } }],
    },
    select: { id: true, description: true, type: true, category: true, needsReview: true },
  });
  const ids = others
    .filter((row) => keyOf(row) === key)
    .filter((row) => row.needsReview || row.category !== transaction.category)
    .map((row) => row.id);
  if (ids.length === 0) return 0;
  const { count } = await prisma.transaction.updateMany({
    where: { id: { in: ids }, userId },
    data: fromChoice(transaction.category),
  });
  return count;
}

module.exports = { categoriseForUser, applyChoice };
