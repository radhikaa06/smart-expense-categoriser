// Pure calculations: rows in, numbers out. No database here, so every number
// on the dashboard and the analytics page can be tested by itself.
const { addDays, addMonths, daysBetween, lastDay, monthOf, toDate, weekStart } = require('../dates');

/** @typedef {{ date: string, amountPaise: number, type: 'DEBIT' | 'CREDIT', category: string }} Row */

function totals(rows) {
  let incomePaise = 0;
  let expensePaise = 0;
  for (const row of rows) {
    if (row.type === 'CREDIT') incomePaise += row.amountPaise;
    else expensePaise += row.amountPaise;
  }
  return { incomePaise, expensePaise, savingsPaise: incomePaise - expensePaise, count: rows.length };
}

const between = (rows, from, to) => rows.filter((row) => row.date >= from && row.date <= to);

// Percent change, or null when there is nothing to compare with.
const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

function byCategory(rows) {
  const groups = new Map();
  let total = 0;
  for (const row of rows) {
    if (row.type !== 'DEBIT') continue;
    const group = groups.get(row.category) ?? { category: row.category, spentPaise: 0, count: 0 };
    group.spentPaise += row.amountPaise;
    group.count += 1;
    total += row.amountPaise;
    groups.set(row.category, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, percent: Math.round((group.spentPaise / total) * 100) }))
    .sort((a, b) => b.spentPaise - a.spentPaise);
}

const START_OF = {
  day: (date) => date,
  week: weekStart,
  month: (date) => `${monthOf(date)}-01`,
  year: (date) => `${date.slice(0, 4)}-01-01`,
};
const NEXT = {
  day: (date) => addDays(date, 1),
  week: (date) => addDays(date, 7),
  month: (date) => `${addMonths(monthOf(date), 1)}-01`,
  year: (date) => `${Number(date.slice(0, 4)) + 1}-01-01`,
};

/** One entry per day, week, month or year. Empty periods are kept as zero. */
function series(rows, from, to, unit) {
  const buckets = new Map();
  for (let start = START_OF[unit](from); start <= to; start = NEXT[unit](start)) {
    buckets.set(start, { start, incomePaise: 0, expensePaise: 0 });
  }
  for (const row of between(rows, from, to)) {
    const bucket = buckets.get(START_OF[unit](row.date));
    if (row.type === 'CREDIT') bucket.incomePaise += row.amountPaise;
    else bucket.expensePaise += row.amountPaise;
  }
  return [...buckets.values()].map((bucket) => ({
    ...bucket,
    savingsPaise: bucket.incomePaise - bucket.expensePaise,
  }));
}

/** Everything the analytics page shows for one period. */
function analyse(rows, from, to) {
  const days = daysBetween(from, to) + 1;
  const previousFrom = addDays(from, -days);
  const previousTo = addDays(from, -1);
  const current = between(rows, from, to);
  const now = totals(current);
  const before = totals(between(rows, previousFrom, previousTo));

  const daily = series(rows, from, to, 'day');
  const weekdays = Array.from({ length: 7 }, (_, index) => ({ index, expensePaise: 0, days: 0 }));
  for (const day of daily) {
    const weekday = weekdays[(toDate(day.start).getUTCDay() + 6) % 7];
    weekday.expensePaise += day.expensePaise;
    weekday.days += 1;
  }

  return {
    from,
    to,
    days,
    ...now,
    averagePerDayPaise: Math.round(now.expensePaise / days),
    savingsRate: now.incomePaise > 0 ? Math.round((now.savingsPaise / now.incomePaise) * 100) : null,
    previous: { from: previousFrom, to: previousTo, ...before },
    expenseChange: change(now.expensePaise, before.expensePaise),
    incomeChange: change(now.incomePaise, before.incomePaise),
    daily,
    weekly: series(rows, from, to, 'week'),
    monthly: series(rows, from, to, 'month'),
    yearly: series(rows, from, to, 'year'),
    categories: byCategory(current),
    highestDays: daily
      .filter((day) => day.expensePaise > 0)
      .sort((a, b) => b.expensePaise - a.expensePaise)
      .slice(0, 5)
      .map(({ start, expensePaise }) => ({ date: start, expensePaise })),
    weekdays: weekdays.map(({ index, expensePaise, days: count }) => ({
      index,
      averagePaise: count ? Math.round(expensePaise / count) : 0,
    })),
  };
}

const ALERTS = [100, 80, 50];

/** Usage of one budget, and the highest alert it has reached (50, 80 or 100). */
function budgetUsage({ id, category, limitPaise }, spentPaise) {
  const used = (spentPaise / limitPaise) * 100;
  return {
    id,
    category,
    limitPaise,
    spentPaise,
    remainingPaise: limitPaise - spentPaise,
    percent: Math.floor(used),
    alert: ALERTS.find((level) => used >= level) ?? null,
  };
}

/**
 * How much can be spent per day until the end of the month. An estimate:
 * (budget left - payments still due - savings still planned) / days left.
 */
function safeToSpend({ remainingPaise, duePaise, goalsPaise, today }) {
  const daysLeft = daysBetween(today, lastDay(monthOf(today))) + 1;
  const availablePaise = remainingPaise - duePaise - goalsPaise;
  return {
    remainingPaise,
    duePaise,
    goalsPaise,
    availablePaise,
    daysLeft,
    perDayPaise: Math.max(0, Math.floor(availablePaise / daysLeft)),
  };
}

module.exports = { totals, between, change, byCategory, series, analyse, budgetUsage, safeToSpend };
