// Reads one user's data in the simple shape that the calculations use:
// dates as text, and never a transaction without a category.
const prisma = require('../prisma');
const { toDate, toText } = require('../dates');
const { planGoal } = require('./goalPlan');
const { monthlyCost } = require('./recurringSchedule');

async function loadRows(userId, from, to) {
  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte: toDate(from), lte: toDate(to) } },
    select: { date: true, amountPaise: true, type: true, category: true },
  });
  return rows.map((row) => ({ ...row, date: toText(row.date), category: row.category ?? 'Other' }));
}

async function loadGoals(userId, today) {
  const goals = await prisma.savingsGoal.findMany({
    where: { userId },
    include: { contributions: { orderBy: [{ date: 'desc' }, { id: 'desc' }] } },
    orderBy: { id: 'asc' },
  });
  return goals.map(({ id, name, targetPaise, targetDate, contributions }) => {
    const goal = {
      id,
      name,
      targetPaise,
      targetDate: targetDate && toText(targetDate),
      contributions: contributions.map((row) => ({
        id: row.id,
        amountPaise: row.amountPaise,
        date: toText(row.date),
      })),
    };
    return { ...goal, ...planGoal(goal, today) };
  });
}

async function loadRecurring(userId) {
  const payments = await prisma.recurringPayment.findMany({
    where: { userId },
    orderBy: [{ active: 'desc' }, { nextDate: 'asc' }, { id: 'asc' }],
  });
  return payments.map(({ userId: owner, createdAt, ...payment }) => ({
    ...payment,
    nextDate: toText(payment.nextDate),
    monthlyPaise: monthlyCost(payment),
  }));
}

module.exports = { loadRows, loadGoals, loadRecurring };
