const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { monthSchema, rangeSchema, TOTAL_BUDGET } = require('../schemas');
const { monthRange } = require('../month');
const { addDays, addMonths, lastDay, monthOf, todayInIndia, toText, weekStart } = require('../dates');
const { analyse, between, budgetUsage, byCategory, safeToSpend, series, totals } = require('../services/analytics');
const { dueUntil } = require('../services/recurringSchedule');
const { writeInsights } = require('../services/insightText');
const { loadGoals, loadRecurring, loadRows } = require('../services/userData');

const router = express.Router();

router.use(requireAuth);

const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

// Everything on the dashboard, in one request.
router.get('/dashboard', async (req, res) => {
  const month = monthSchema.parse(req.query.month);
  const today = todayInIndia();
  const isCurrent = month === monthOf(today);
  const start = `${month}-01`;
  const end = lastDay(month);
  const previousMonth = addMonths(month, -1);

  const [rows, everything, recent, budgetRows, recurring, goals] = await Promise.all([
    // Six months for the charts, plus the days the first week needs.
    loadRows(req.userId, `${addMonths(month, -5)}-01`, end),
    prisma.transaction.groupBy({
      by: ['type'],
      where: { userId: req.userId },
      _sum: { amountPaise: true },
      _count: true,
    }),
    prisma.transaction.findMany({
      where: { userId: req.userId, date: monthRange(month) },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: 6,
    }),
    prisma.budget.findMany({ where: { userId: req.userId, month }, orderBy: { category: 'asc' } }),
    loadRecurring(req.userId),
    loadGoals(req.userId, today),
  ]);

  const allTime = (type) => Number(everything.find((group) => group.type === type)?._sum.amountPaise ?? 0);
  const monthRows = between(rows, start, end);
  const now = totals(monthRows);
  const categories = byCategory(monthRows);

  // A running month is compared with the same days of the month before.
  const sameDay = `${previousMonth}-${today.slice(8)}`;
  const previousEnd = isCurrent && sameDay < lastDay(previousMonth) ? sameDay : lastDay(previousMonth);
  const soFar = isCurrent ? totals(between(rows, start, today)) : now;
  const before = totals(between(rows, `${previousMonth}-01`, previousEnd));

  const spentIn = (category) => categories.find((item) => item.category === category)?.spentPaise ?? 0;
  const categoryBudgets = budgetRows
    .filter((budget) => budget.category !== TOTAL_BUDGET)
    .map((budget) => budgetUsage(budget, spentIn(budget.category)));
  // Without a limit for the whole month there is no fair "total": spending in
  // categories without a budget would be missing.
  const totalRow = budgetRows.find((budget) => budget.category === TOTAL_BUDGET);
  const budget = totalRow ? budgetUsage(totalRow, now.expensePaise) : null;

  const upcoming = dueUntil(recurring, addDays(today, 14));
  const safe =
    isCurrent && budget
      ? safeToSpend({
          remainingPaise: budget.remainingPaise,
          duePaise: sum(dueUntil(recurring, end), 'amountPaise'),
          goalsPaise: sum(goals, 'stillThisMonthPaise'),
          today,
        })
      : null;

  // This week (or the last week of an older month) next to the week before.
  const weekFrom = weekStart(isCurrent ? today : end);
  const week = (from) => series(rows, from, addDays(from, 6), 'day').map((day) => day.expensePaise);

  res.json({
    month,
    today,
    isCurrent,
    hasTransactions: everything.some((group) => group._count > 0),
    balancePaise: allTime('CREDIT') - allTime('DEBIT'),
    ...now,
    budget,
    categoryBudgets,
    trend: series(rows, `${addMonths(month, -5)}-01`, end, 'month'),
    categories,
    weeks: { from: weekFrom, current: week(weekFrom), previous: week(addDays(weekFrom, -7)) },
    recent: recent.map((item) => ({ ...item, date: toText(item.date) })),
    insights: writeInsights({ now: soFar, before, partial: isCurrent, categories, budget }),
    upcoming,
    safeToSpend: safe,
    goals: goals.filter((goal) => !goal.completed).slice(0, 3),
  });
});

// Budgets of one month with their usage and alerts.
router.get('/budgets', async (req, res) => {
  const month = monthSchema.parse(req.query.month);
  const [rows, budgets] = await Promise.all([
    loadRows(req.userId, `${month}-01`, lastDay(month)),
    prisma.budget.findMany({ where: { userId: req.userId, month }, orderBy: { category: 'asc' } }),
  ]);
  const spent = totals(rows).expensePaise;
  const categories = byCategory(rows);
  const usage = budgets.map((budget) =>
    budgetUsage(
      budget,
      budget.category === TOTAL_BUDGET
        ? spent
        : categories.find((item) => item.category === budget.category)?.spentPaise ?? 0
    )
  );
  res.json({
    month,
    spentPaise: spent,
    total: usage.find((item) => item.category === TOTAL_BUDGET) ?? null,
    categories: usage.filter((item) => item.category !== TOTAL_BUDGET),
  });
});

router.get('/analytics', async (req, res) => {
  const { from, to } = rangeSchema.parse(req.query);
  // Twice the period, so it can be compared with the one before it.
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  res.json(analyse(await loadRows(req.userId, addDays(from, -length), to), from, to));
});

router.get('/calendar', async (req, res) => {
  const month = monthSchema.parse(req.query.month);
  const start = `${month}-01`;
  const end = lastDay(month);
  const today = todayInIndia();
  const [rows, recurring, goals] = await Promise.all([
    loadRows(req.userId, start, end),
    loadRecurring(req.userId),
    loadGoals(req.userId, today),
  ]);
  const inMonth = (item) => item.date >= start && item.date <= end;
  const payments = dueUntil(recurring, end).filter(inMonth);
  const savings = goals.flatMap((goal) =>
    goal.contributions
      .filter(inMonth)
      .map(({ id, amountPaise, date }) => ({ id, amountPaise, date, goal: goal.name }))
  );
  res.json({
    month,
    today,
    ...totals(rows),
    duePaise: sum(payments, 'amountPaise'),
    savedToGoalsPaise: sum(savings, 'amountPaise'),
    days: series(rows, start, end, 'day').map((day) => ({
      date: day.start,
      incomePaise: day.incomePaise,
      expensePaise: day.expensePaise,
      payments: payments.filter((item) => item.date === day.start),
      savings: savings.filter((item) => item.date === day.start),
    })),
  });
});

module.exports = router;
