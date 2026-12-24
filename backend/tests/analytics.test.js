const { analyse, budgetUsage, byCategory, safeToSpend, series } = require('../src/services/analytics');
const { dueUntil, monthlyCost } = require('../src/services/recurringSchedule');
const { planGoal } = require('../src/services/goalPlan');
const { writeInsights } = require('../src/services/insightText');
const { lastDay, nextOccurrence, weekStart } = require('../src/dates');

const out = (date, amountPaise, category = 'Food') => ({ date, amountPaise, type: 'DEBIT', category });
const income = (date, amountPaise) => ({ date, amountPaise, type: 'CREDIT', category: 'Income' });

test('dates: short months, leap years and weeks', () => {
  expect(lastDay('2028-02')).toBe('2028-02-29');
  expect(weekStart('2026-12-24')).toBe('2026-12-21');
  expect(weekStart('2026-12-27')).toBe('2026-12-21');
  // Day 31 becomes 28 in February and is 31 again in March.
  expect(nextOccurrence('2027-01-31', 'MONTHLY', 31)).toBe('2027-02-28');
  expect(nextOccurrence('2027-02-28', 'MONTHLY', 31)).toBe('2027-03-31');
  expect(nextOccurrence('2026-11-30', 'QUARTERLY', 30)).toBe('2027-02-28');
  expect(nextOccurrence('2028-02-29', 'YEARLY', 29)).toBe('2029-02-28');
  expect(nextOccurrence('2026-12-28', 'WEEKLY', 28)).toBe('2027-01-04');
});

test('series keeps empty periods and separates income from expenses', () => {
  const rows = [out('2026-10-05', 300), income('2026-12-01', 1000), out('2026-12-02', 400)];
  expect(series(rows, '2026-10-01', '2026-12-31', 'month')).toEqual([
    { start: '2026-10-01', incomePaise: 0, expensePaise: 300, savingsPaise: -300 },
    { start: '2026-11-01', incomePaise: 0, expensePaise: 0, savingsPaise: 0 },
    { start: '2026-12-01', incomePaise: 1000, expensePaise: 400, savingsPaise: 600 },
  ]);
});

test('analyse compares with the period of the same length before it', () => {
  const rows = [
    out('2026-12-08', 1000),
    out('2026-12-11', 1000),
    out('2026-12-12', 500, 'Transport'),
    income('2026-12-12', 6000),
  ];
  const result = analyse(rows, '2026-12-11', '2026-12-13');
  expect(result.previous).toMatchObject({ from: '2026-12-08', to: '2026-12-10', expensePaise: 1000 });
  expect(result).toMatchObject({ days: 3, expensePaise: 1500, expenseChange: 50, savingsRate: 75, averagePerDayPaise: 500 });
  // Nothing to compare with: no invented percentage.
  expect(result.incomeChange).toBeNull();
  expect(result.highestDays[0]).toEqual({ date: '2026-12-11', expensePaise: 1000 });
});

test('categories are sorted and ignore income', () => {
  expect(byCategory([out('2026-12-01', 100, 'Food'), out('2026-12-01', 300, 'Health'), income('2026-12-01', 900)])).toEqual([
    { category: 'Health', spentPaise: 300, count: 1, percent: 75 },
    { category: 'Food', spentPaise: 100, count: 1, percent: 25 },
  ]);
});

test.each([[4999, null], [5000, 50], [7999, 50], [8000, 80], [9999, 80], [10000, 100], [12000, 100]])(
  'spending %i of 10000 gives alert %s',
  (spent, alert) => {
    expect(budgetUsage({ id: 1, category: 'Food', limitPaise: 10000 }, spent).alert).toBe(alert);
  }
);

test('safe to spend: the example from the plan, then with payments and goals', () => {
  // 17 to 31 December is 15 days.
  const base = { remainingPaise: 1200000, duePaise: 0, goalsPaise: 0, today: '2026-12-17' };
  expect(safeToSpend(base)).toMatchObject({ daysLeft: 15, perDayPaise: 80000 });
  expect(safeToSpend({ ...base, duePaise: 300000, goalsPaise: 150000 }).perDayPaise).toBe(50000);
  expect(safeToSpend({ ...base, duePaise: 1300000 }).perDayPaise).toBe(0);
});

test('goal plan divides the rest over the months left', () => {
  const goal = { targetPaise: 600000, targetDate: '2027-02-15', contributions: [] };
  expect(planGoal(goal, '2026-12-24').monthlyPaise).toBe(200000);
  // Saving money this month lowers what is still to save, not the plan.
  const started = { ...goal, contributions: [{ amountPaise: 50000, date: '2026-12-10' }] };
  expect(planGoal(started, '2026-12-24')).toMatchObject({ monthlyPaise: 200000, stillThisMonthPaise: 150000, remainingPaise: 550000 });
  const done = { ...goal, contributions: [{ amountPaise: 600000, date: '2026-12-10' }] };
  expect(planGoal(done, '2026-12-24')).toMatchObject({ completed: true, monthlyPaise: null, stillThisMonthPaise: 0 });
  expect(planGoal({ ...goal, targetDate: '2026-12-01' }, '2026-12-24').overdue).toBe(true);
});

test('recurring dates include unpaid old ones and skip cancelled payments', () => {
  const rent = { id: 1, name: 'Rent', category: 'Other', amountPaise: 100, frequency: 'MONTHLY', nextDate: '2026-11-30', anchorDay: 30, active: true };
  expect(dueUntil([rent], '2027-01-15').map((item) => item.date)).toEqual(['2026-11-30', '2026-12-30']);
  expect(dueUntil([{ ...rent, active: false }], '2027-01-15')).toEqual([]);
  expect(monthlyCost({ amountPaise: 120000, frequency: 'YEARLY' })).toBe(10000);
});

test('insights say nothing when there is no data to support them', () => {
  const none = { incomePaise: 0, expensePaise: 0, savingsPaise: 0 };
  expect(writeInsights({ now: none, before: none, partial: true, categories: [], budget: null })).toEqual([]);
  const text = writeInsights({
    now: { incomePaise: 1000000, expensePaise: 115000, savingsPaise: 885000 },
    before: { incomePaise: 0, expensePaise: 100000, savingsPaise: -100000 },
    partial: true,
    categories: [{ category: 'Food', spentPaise: 115000, percent: 100 }],
    budget: { remainingPaise: 800000 },
  }).map((insight) => insight.text);
  expect(text).toEqual([
    'You spent 15% more than in the same days last month.',
    'Your biggest spending category is Food: ₹1,150, 100% of your spending.',
    'You have saved ₹8,850 so far this month.',
    'You have ₹8,000 left in your monthly budget.',
  ]);
});
