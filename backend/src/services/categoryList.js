// Which categories a user can choose from: the built-in ones and their own.
const prisma = require('../prisma');
const { HttpError } = require('../errors');
const { TOTAL_BUDGET } = require('../schemas');
const { CATEGORIES } = require('./keywordRules');

const BUILT_IN = new Set([...CATEGORIES, TOTAL_BUDGET].map((name) => name.toLowerCase()));

// Stops a name that is not in this user's list.
async function checkCategory(userId, name) {
  if (CATEGORIES.includes(name)) return;
  const own = await prisma.category.findUnique({ where: { userId_name: { userId, name } } });
  if (!own) throw new HttpError(400, `"${name}" is not one of your categories`);
}

// "gym" and "Gym" would look like two categories by mistake. When a category
// is renamed, `exceptId` leaves it out of the search.
async function checkNewName(userId, name, exceptId) {
  const taken =
    BUILT_IN.has(name.toLowerCase()) ||
    (await prisma.category.findFirst({
      where: { userId, name: { equals: name, mode: 'insensitive' }, id: { not: exceptId } },
    }));
  if (taken) throw new HttpError(409, `There is already a category called "${name}"`);
}

module.exports = { checkCategory, checkNewName };
