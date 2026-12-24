const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

// 123450 -> "₹1,234.50"
export const formatPaise = (paise) => rupees.format(paise / 100);

const wholeRupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// 123450 -> "₹1,235", for charts and large cards
export const formatRupees = (paise) =>
  wholeRupees.format(Math.round(paise / 100)).replace('-', '−');

// 12500000 -> "₹1.3L", for small places such as a chart axis
export function formatShort(paise) {
  const amount = Math.abs(paise / 100);
  const sign = paise < 0 ? '−' : '';
  const [size, unit] = amount >= 1e7 ? [1e7, 'Cr'] : amount >= 1e5 ? [1e5, 'L'] : amount >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${sign}₹${Number((amount / size).toFixed(size === 1 ? 0 : 1))}${unit}`;
}

// 123450 -> "1234.50", for showing a saved amount inside an input
export const paiseToInput = (paise) => (paise / 100).toFixed(2);

// "1,234.5" -> 123450. Works on text to avoid floating point mistakes.
// Returns null when the text is not a valid amount above zero.
export function inputToPaise(text) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.replace(/[,\s]/g, ''));
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return paise > 0 ? paise : null;
}

// Dates and months are UTC in the database, so they are shown in UTC too.
// Otherwise a date could move by one day.
export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const utc = (options) => (date) =>
  new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' });

export const formatDay = utc({ day: 'numeric', month: 'short' });
export const formatLongDay = utc({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatShortMonth = utc({ month: 'short', year: '2-digit' });

export const addDays = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

export const daysUntil = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const formatMonth = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

// Today as "2026-12-24" in the user's own time zone.
export function today() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
