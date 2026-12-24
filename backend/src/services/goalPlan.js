const { monthOf } = require('../dates');

/**
 * Adds the progress of a goal and how much to save each month.
 *
 * @param {{ targetPaise: number, targetDate: string | null,
 *   contributions: { amountPaise: number, date: string }[] }} goal
 * @param {string} today - "2026-12-24"
 */
function planGoal(goal, today) {
  const total = (rows) => rows.reduce((sum, row) => sum + row.amountPaise, 0);
  const savedPaise = total(goal.contributions);
  const thisMonthPaise = total(goal.contributions.filter((row) => monthOf(row.date) === monthOf(today)));
  const remainingPaise = Math.max(0, goal.targetPaise - savedPaise);
  const completed = remainingPaise === 0;
  const overdue = !completed && goal.targetDate !== null && goal.targetDate < today;

  // The plan for this month starts from what was missing on the 1st, so adding
  // money today lowers "still to save" and not the plan itself.
  let monthlyPaise = null;
  if (!completed && goal.targetDate) {
    const [year, month] = today.split('-').map(Number);
    const [targetYear, targetMonth] = goal.targetDate.split('-').map(Number);
    const months = Math.max(1, (targetYear - year) * 12 + (targetMonth - month) + 1);
    monthlyPaise = Math.ceil((remainingPaise + Math.max(0, thisMonthPaise)) / months);
  }

  return {
    savedPaise,
    remainingPaise,
    completed,
    overdue,
    monthlyPaise,
    stillThisMonthPaise: Math.min(remainingPaise, Math.max(0, (monthlyPaise ?? 0) - thisMonthPaise)),
  };
}

module.exports = { planGoal };
