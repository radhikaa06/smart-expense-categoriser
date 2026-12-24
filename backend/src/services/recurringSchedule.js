const { nextOccurrence } = require('../dates');

/**
 * All unpaid dates of the active payments, up to and including `to`.
 * Dates that already passed are included too: they are still not paid.
 */
function dueUntil(payments, to) {
  const due = [];
  for (const payment of payments) {
    if (!payment.active) continue;
    let date = payment.nextDate;
    while (date <= to) {
      const { id, name, category, amountPaise } = payment;
      due.push({ id, name, category, amountPaise, date });
      date = nextOccurrence(date, payment.frequency, payment.anchorDay);
    }
  }
  return due.sort((a, b) => a.date.localeCompare(b.date));
}

// Average cost in one month, so weekly and yearly payments can be compared.
const PER_YEAR = { WEEKLY: 52, MONTHLY: 12, QUARTERLY: 4, YEARLY: 1 };
const monthlyCost = ({ amountPaise, frequency }) =>
  Math.round((amountPaise * PER_YEAR[frequency]) / 12);

module.exports = { dueUntil, monthlyCost };
