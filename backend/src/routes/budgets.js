const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { budgetSchema, idSchema, TOTAL_BUDGET } = require('../schemas');
const { checkCategory } = require('../services/categoryList');

const router = express.Router();

router.use(requireAuth);

// Creates the budget, or changes the limit if this month already has one.
router.put('/', async (req, res) => {
  const { month, category, limitPaise } = budgetSchema.parse(req.body);
  if (category !== TOTAL_BUDGET) await checkCategory(req.userId, category);
  const budget = await prisma.budget.upsert({
    where: { userId_month_category: { userId: req.userId, month, category } },
    create: { userId: req.userId, month, category, limitPaise },
    update: { limitPaise },
  });
  res.json(budget);
});

router.delete('/:id', async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  // userId is part of the condition, so another user's budget is never deleted.
  const { count } = id.success
    ? await prisma.budget.deleteMany({ where: { id: id.data, userId: req.userId } })
    : { count: 0 };

  if (count === 0) return res.status(404).json({ error: 'Budget not found' });
  res.status(204).end();
});

module.exports = router;
