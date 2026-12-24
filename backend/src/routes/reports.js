const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { monthSchema, TOTAL_BUDGET } = require('../schemas');
const { monthRange } = require('../month');
const { CATEGORIES } = require('../services/keywordRules');

const router = express.Router();

// The category list lives only in the backend. The frontend asks for it.
router.get('/categories', (req, res) => {
  res.json(CATEGORIES);
});

router.use(requireAuth);

// Months that have at least one transaction, newest first.
router.get('/months', async (req, res) => {
  const rows = await prisma.$queryRaw`
    SELECT DISTINCT to_char("date", 'YYYY-MM') AS month
    FROM "Transaction"
    WHERE "userId" = ${req.userId}
    ORDER BY month DESC`;
  res.json(rows.map((row) => row.month));
});

// Everything the dashboard and the budget page need for one month.
router.get('/summary', async (req, res) => {
  const month = monthSchema.parse(req.query.month);
  const where = { userId: req.userId, date: monthRange(month) };

  const [groups, budgets] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['type', 'category'],
      where,
      _sum: { amountPaise: true },
      _count: true,
    }),
    prisma.budget.findMany({
      where: { userId: req.userId, month },
      orderBy: { category: 'asc' },
    }),
  ]);

  let receivedPaise = 0;
  let spentPaise = 0;
  let transactionCount = 0;
  const spending = new Map();

  for (const group of groups) {
    const amount = Number(group._sum.amountPaise);
    transactionCount += group._count;
    if (group.type === 'CREDIT') {
      receivedPaise += amount;
      continue;
    }
    spentPaise += amount;
    // Rows saved before the keyword rules existed may have no category.
    const category = group.category ?? 'Other';
    const current = spending.get(category) ?? { category, spentPaise: 0, count: 0 };
    current.spentPaise += amount;
    current.count += group._count;
    spending.set(category, current);
  }

  res.json({
    month,
    receivedPaise,
    spentPaise,
    transactionCount,
    spendingByCategory: [...spending.values()].sort((a, b) => b.spentPaise - a.spentPaise),
    budgets: budgets.map(({ id, category, limitPaise }) => ({
      id,
      category,
      limitPaise,
      spentPaise: category === TOTAL_BUDGET ? spentPaise : spending.get(category)?.spentPaise ?? 0,
    })),
  });
});

module.exports = router;
