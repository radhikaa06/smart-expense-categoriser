// Dates travel as text ("2026-12-24") and are stored without a time. All math
// is done in UTC, so a date never moves because of a time zone.
const DAY = 86400000;

const toDate = (text) => new Date(`${text}T00:00:00Z`);
const toText = (date) => date.toISOString().slice(0, 10);
const addDays = (text, days) => toText(new Date(toDate(text).getTime() + days * DAY));
const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / DAY);

// The server may run in another country, but the users are in India.
const todayInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const monthOf = (text) => text.slice(0, 7);

function addMonths(month, count) {
  const [year, number] = month.split('-').map(Number);
  return toText(new Date(Date.UTC(year, number - 1 + count, 1))).slice(0, 7);
}

const lastDay = (month) => addDays(`${addMonths(month, 1)}-01`, -1);

// Monday of the week, because a week starts on Monday in the charts.
const weekStart = (text) => addDays(text, -((toDate(text).getUTCDay() + 6) % 7));

const STEP = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

// The payment date after this one. Day 31 becomes the last day of a short month.
function nextOccurrence(date, frequency, anchorDay) {
  if (frequency === 'WEEKLY') return addDays(date, 7);
  const month = addMonths(monthOf(date), STEP[frequency]);
  const day = Math.min(anchorDay, Number(lastDay(month).slice(8)));
  return `${month}-${String(day).padStart(2, '0')}`;
}

module.exports = {
  toDate,
  toText,
  addDays,
  daysBetween,
  todayInIndia,
  monthOf,
  addMonths,
  lastDay,
  weekStart,
  nextOccurrence,
};
