const { change } = require('./analytics');

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const money = (paise) => rupees.format(Math.round(paise / 100));

/**
 * Short sentences for the dashboard. Each one is written only when the user's
 * own numbers support it. tone: 'good', 'warning' or 'neutral'.
 */
function writeInsights({ now, before, partial, categories, budget }) {
  const insights = [];
  const add = (tone, text) => insights.push({ tone, text });

  const difference = change(now.expensePaise, before.expensePaise);
  // A running month is compared with the same days of last month. Comparing it
  // with a full month would always look like less spending.
  const compared = partial ? 'the same days last month' : 'the month before';
  if (difference > 0) add('warning', `You spent ${difference}% more than in ${compared}.`);
  if (difference < 0) add('good', `You spent ${-difference}% less than in ${compared}.`);

  if (categories.length > 0) {
    const [top] = categories;
    add('neutral', `Your biggest spending category is ${top.category}: ${money(top.spentPaise)}, ${top.percent}% of your spending.`);
  }

  if (now.incomePaise > 0 && now.savingsPaise > 0) {
    add('good', `You ${partial ? 'have saved' : 'saved'} ${money(now.savingsPaise)}${partial ? ' so far' : ''} this month.`);
  } else if (now.savingsPaise < 0) {
    add('warning', `You spent ${money(-now.savingsPaise)} more than you received this month.`);
  }

  if (budget) {
    if (budget.remainingPaise >= 0) add('neutral', `You have ${money(budget.remainingPaise)} left in your monthly budget.`);
    else add('warning', `You are ${money(-budget.remainingPaise)} over your monthly budget.`);
  }
  return insights;
}

module.exports = { writeInsights };
