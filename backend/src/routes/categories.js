const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { categorySchema, idSchema, moveSchema } = require('../schemas');
const { HttpError } = require('../errors');
const { checkCategory, checkNewName } = require('../services/categoryList');
const { CATEGORIES } = require('../services/keywordRules');
const { applyWords } = require('../services/userCategories');

const router = express.Router();

router.use(requireAuth);

// Loads the user's own category named in the URL, or answers 404.
router.param('id', async (req, res, next, value) => {
  const id = idSchema.safeParse(value);
  const category = id.success
    ? await prisma.category.findFirst({ where: { id: id.data, userId: req.userId } })
    : null;
  if (!category) throw new HttpError(404, 'Category not found');
  req.category = category;
  next();
});

const toAnswer = ({ id, name, words }) => ({ id, name, words });

router.get('/', async (req, res) => {
  const [own, groups] = await Promise.all([
    prisma.category.findMany({ where: { userId: req.userId }, orderBy: { id: 'asc' } }),
    prisma.transaction.groupBy({ by: ['category'], where: { userId: req.userId }, _count: true }),
  ]);
  const count = (name) => groups.find((group) => group.category === name)?._count ?? 0;
  res.json({
    builtIn: CATEGORIES.map((name) => ({ name, count: count(name) })),
    own: own.map((category) => ({ ...toAnswer(category), count: count(category.name) })),
  });
});

router.post('/', async (req, res) => {
  const { name, words } = categorySchema.parse(req.body);
  await checkNewName(req.userId, name);
  // A double click sends two requests. The second one finds the name taken.
  const { count } = await prisma.category.createMany({
    data: { userId: req.userId, name, words },
    skipDuplicates: true,
  });
  if (count === 0) throw new HttpError(409, `There is already a category called "${name}"`);
  const category = await prisma.category.findUnique({
    where: { userId_name: { userId: req.userId, name } },
  });
  res.status(201).json({ ...toAnswer(category), ...(await applyWords(req.userId, name)) });
});

router.put('/:id', async (req, res) => {
  const { name, words } = categorySchema.parse(req.body);
  const { id, name: oldName } = req.category;
  await checkNewName(req.userId, name, id);
  const where = { userId: req.userId, category: oldName };
  // All or nothing, so that no payment keeps a name that is gone.
  const [category] = await prisma.$transaction([
    prisma.category.update({ where: { id }, data: { name, words } }),
    prisma.transaction.updateMany({ where, data: { category: name } }),
    prisma.budget.updateMany({ where, data: { category: name } }),
    prisma.recurringPayment.updateMany({ where, data: { category: name } }),
  ]);
  res.json({ ...toAnswer(category), ...(await applyWords(req.userId, name)) });
});

// Payments are never deleted with their category. They move to ?moveTo=Food.
router.delete('/:id', async (req, res) => {
  const { moveTo } = moveSchema.parse(req.query);
  const { id, name } = req.category;
  if (moveTo === name) throw new HttpError(400, 'Choose another category for the payments');
  await checkCategory(req.userId, moveTo);
  const where = { userId: req.userId, category: name };
  await prisma.$transaction([
    prisma.transaction.updateMany({ where, data: { category: moveTo } }),
    prisma.recurringPayment.updateMany({ where, data: { category: moveTo } }),
    // The other category can have a budget of its own.
    prisma.budget.deleteMany({ where }),
    prisma.category.delete({ where: { id } }),
  ]);
  res.status(204).end();
});

module.exports = router;
