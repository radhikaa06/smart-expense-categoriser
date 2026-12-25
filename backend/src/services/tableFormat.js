// What a statement table looks like: column names, dates and amounts.

// Banks use different names for the same column. The first name found wins, so
// "Transaction Date" is preferred over "Value Date".
const COLUMN_NAMES = {
  date: ['date', 'date time', 'transaction date', 'txn date', 'tran date', 'value date'],
  description: [
    'description', 'description narration', 'narration', 'particulars',
    'transaction details', 'transaction remarks', 'remarks', 'details',
  ],
  reference: [
    'reference no', 'cheque reference no', 'reference number', 'ref no',
    'chq ref no', 'ref no cheque no', 'cheque no', 'payment id reference number',
    'utr', 'utr no', 'upi ref no', 'upi transaction id', 'transaction id',
  ],
  debit: ['debit', 'debit amount', 'withdrawal', 'withdrawals', 'withdrawal amount', 'withdrawal amt'],
  credit: ['credit', 'credit amount', 'deposit', 'deposits', 'deposit amount', 'deposit amt'],
  // UPI apps use one amount column and write the direction beside it.
  amount: ['amount', 'amount in rs', 'amount in inr', 'transaction amount'],
  type: ['type', 'dr cr', 'cr dr', 'debit credit', 'transaction type'],
  sender: ['sender', 'payer', 'from'],
  receiver: ['receiver', 'payee', 'to'],
  // Some files give the other person or shop a column of its own.
  name: ['counterparty name', 'counterparty', 'payee name', 'merchant name', 'name'],
  upiId: ['upi id', 'vpa', 'upi address'],
  note: ['note', 'notes', 'message'],
  status: ['status', 'transaction status', 'payment status'],
  balance: ['balance', 'closing balance', 'running balance', 'available balance', 'balance amount'],
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "1,234.50" -> 123450. Works on text, so there are no floating point mistakes.
// Returns null when the text is not a valid amount.
function rupeesToPaise(text) {
  const cleaned = text.replace(/[,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;

  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

// Paytm prints "24 Dec" without a year. The period above the table, for example
// "1 JUL'26 - 24 DEC'26", shows which year it is.
function findPeriod(text) {
  const day = "(\\d{1,2})(?:st|nd|rd|th)? ([a-z]{3})[a-z]*,?(?: ?'?| 20)(\\d{2})";
  const match = new RegExp(`\\b${day}\\s*(?:-|–|to)\\s*${day}\\b`, 'i').exec(text);
  if (!match) return null;
  const from = parseDate(`${match[1]} ${match[2]} ${match[3]}`);
  const to = parseDate(`${match[4]} ${match[5]} ${match[6]}`);
  return from && to && from <= to ? { from, to } : null;
}

function addYear(text, period) {
  if (!period || !/^\d{1,2} [a-z]{3}$/i.test(text)) return text;
  const years = [period.from, period.to].map((date) => date.slice(0, 4));
  const inside = years
    .map((year) => `${text} ${year}`)
    .filter((full) => parseDate(full) >= period.from && parseDate(full) <= period.to);
  return inside[0] ?? text;
}

// Accepts 15/01/2026, 15-01-26, 2026-01-15, 15-Jan-26, 15 Jan 2026 and
// Jan 15, 2026. A time after the date is ignored. Returns "2026-01-15" or null.
function parseDate(value) {
  const text = value.replace(/[,\s]+\d{1,2}:\d{2}.*$/, '');
  let year, month, day;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    [, year, month, day] = match.map(Number);
  } else {
    match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})$/.exec(text);
    if (match) {
      [, day, month, year] = match.map(Number);
      if (match[3].length === 2) year += 2000;
    } else {
      const dayFirst = /^(\d{1,2})[/ -]([a-z]{3}),?[/ -](\d{4}|\d{2})$/i.exec(text);
      const monthFirst = /^([a-z]{3}) (\d{1,2}),? (\d{4})$/i.exec(text);
      if (!dayFirst && !monthFirst) return null;
      const [, first, second, yearText] = dayFirst ?? monthFirst;
      const [dayText, monthText] = dayFirst ? [first, second] : [second, first];
      day = Number(dayText);
      month = MONTHS.indexOf(monthText.toLowerCase()) + 1; // 0 when unknown, rejected below
      year = Number(yearText.length === 2 ? `20${yearText}` : yearText);
    }
  }

  // Date.UTC silently turns 31 Feb into 3 Mar, so we check it stayed the same.
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return isReal ? date.toISOString().slice(0, 10) : null;
}

// "Debit (INR)" -> "debit", "Cheque/Reference No." -> "chequereferenceno".
// Spaces are dropped too, because a narrow PDF column can cut a name anywhere.
function normaliseName(name) {
  return name.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z]+/g, '');
}

// Returns the position of each column in this row, for example { date: 0, debit: 4 }.
function findColumns(record) {
  const names = record.map(normaliseName);
  const columns = {};
  for (const [column, accepted] of Object.entries(COLUMN_NAMES)) {
    const name = accepted.map(normaliseName).find((option) => names.includes(option));
    if (name) columns[column] = names.indexOf(name);
  }
  return columns;
}

// Names the columns that are still needed before the table can be read. A table
// has debit and credit columns, or one amount column.
function missingColumns(columns) {
  const has = (name) => columns[name] !== undefined;
  const missing = [];
  if (!has('date')) missing.push('date');
  const hasParty = has('name') || (has('sender') && has('receiver'));
  if (!has('description') && !hasParty) missing.push('description');
  if (!has('amount')) missing.push(...['debit', 'credit'].filter((name) => !has(name)));
  return missing;
}

// "₹1,234.50", "Rs. 1,234.50" and "1,234.50 Cr" -> "1,234.50"
function cleanAmount(text) {
  return text.replace(/^(₹|rs\.?|inr)\s*/i, '').replace(/\s*\(?(cr|dr)\.?\)?$/i, '');
}

module.exports = {
  COLUMN_NAMES,
  missingColumns,
  findColumns,
  findPeriod,
  addYear,
  parseDate,
  rupeesToPaise,
  cleanAmount,
};
