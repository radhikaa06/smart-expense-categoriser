const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

// 123450 -> "₹1,234.50"
export const formatPaise = (paise) => rupees.format(paise / 100);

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
