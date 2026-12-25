const crypto = require('node:crypto');
const { parse } = require('csv-parse/sync');
const { HttpError } = require('../errors');
const { transactionSchema } = require('../schemas');

const REQUIRED_COLUMNS = ['date', 'description', 'debit', 'credit'];

// Banks use different names for the same column. The first name found wins, so
// "Transaction Date" is preferred over "Value Date".
const COLUMN_NAMES = {
  date: ['date', 'transaction date', 'txn date', 'tran date', 'value date'],
  description: [
    'description', 'description narration', 'narration', 'particulars',
    'transaction details', 'transaction remarks', 'remarks', 'details',
  ],
  reference: [
    'reference no', 'cheque reference no', 'reference number', 'ref no',
    'chq ref no', 'ref no cheque no', 'cheque no',
  ],
  debit: ['debit', 'debit amount', 'withdrawal', 'withdrawals', 'withdrawal amount', 'withdrawal amt'],
  credit: ['credit', 'credit amount', 'deposit', 'deposits', 'deposit amount', 'deposit amt'],
};

// Many banks print the account details above the table.
const MAX_ROWS_BEFORE_TABLE = 50;
// Excel sometimes saves a .csv file with tabs or semicolons between the columns.
const SEPARATORS = [',', '\t', ';'];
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

// Accepts 15/01/2026, 15-01-2026, 2026-01-15, 15-Jan-26 and 15 Jan 2026. Returns "2026-01-15" or null.
function parseDate(text) {
  let year, month, day;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    [, year, month, day] = match.map(Number);
  } else {
    match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    if (match) {
      [, day, month, year] = match.map(Number);
    } else {
      match = /^(\d{1,2})[/ -]([a-z]{3})[/ -](\d{4}|\d{2})$/i.exec(text);
      if (!match) return null;
      day = Number(match[1]);
      month = MONTHS.indexOf(match[2].toLowerCase()) + 1; // 0 when unknown, rejected below
      year = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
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

// The same transaction always gives the same fingerprint, even if the case or
// spacing of the description changes between two downloads.
function makeFingerprint(row, reference) {
  const parts = [
    row.date,
    row.amountPaise,
    row.type,
    row.description.toLowerCase().replace(/\s+/g, ' '),
    reference.toLowerCase(),
  ];
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

// Checks one row. Returns { row } when it is fine or { message } when it is not.
function readRow(cells) {
  const date = parseDate(cells.date);
  if (!date) {
    return { message: 'Date must look like 15/01/2026 or 2026-01-15' };
  }

  const amounts = {};
  for (const column of ['debit', 'credit']) {
    const paise = cells[column] === '' ? 0 : rupeesToPaise(cells[column]);
    if (paise === null) {
      return { message: `${column === 'debit' ? 'Debit' : 'Credit'} is not a valid amount` };
    }
    amounts[column] = paise;
  }
  if (amounts.debit > 0 && amounts.credit > 0) {
    return { message: 'A row cannot have both Debit and Credit' };
  }
  if (amounts.debit === 0 && amounts.credit === 0) {
    return { message: 'Debit or Credit amount is missing' };
  }

  const checked = transactionSchema.safeParse({
    date,
    description: cells.description,
    amountPaise: amounts.debit || amounts.credit,
    type: amounts.debit > 0 ? 'DEBIT' : 'CREDIT',
  });
  if (!checked.success) {
    const issue = checked.error.issues[0];
    return { message: `${issue.path.join('.')}: ${issue.message}` };
  }

  const row = checked.data;
  return { row: { ...row, fingerprint: makeFingerprint(row, cells.reference) } };
}

// "Debit (INR)" -> "debit", "Cheque/Reference No." -> "cheque reference no"
function normaliseName(name) {
  return name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z]+/g, ' ').trim();
}

// Returns the position of each column in this row, for example { date: 0, debit: 4 }.
function findColumns(record) {
  const names = record.map(normaliseName);
  const columns = {};
  for (const [column, accepted] of Object.entries(COLUMN_NAMES)) {
    const name = accepted.find((option) => names.includes(option));
    if (name) columns[column] = names.indexOf(name);
  }
  return columns;
}

// Finds the row that holds the column names.
function findHeader(records) {
  let bestMissing = REQUIRED_COLUMNS;
  for (const [index, { record }] of records.slice(0, MAX_ROWS_BEFORE_TABLE).entries()) {
    const columns = findColumns(record);
    const missing = REQUIRED_COLUMNS.filter((name) => columns[name] === undefined);
    if (missing.length === 0) return { index, columns };
    if (missing.length < bestMissing.length) bestMissing = missing;
  }
  throw new HttpError(400, `Missing column(s): ${bestMissing.join(', ')}`);
}

// The total and the bank's notes under the table are not transactions.
function isFooter(record, columns) {
  const filled = record.filter((cell) => cell !== '');
  if (parseDate(record[columns.date] ?? '')) return false;
  if (filled.length === 1) return /[a-z]/i.test(filled[0]);
  return !record[columns.date] && filled.some((cell) => /^(grand )?total$/i.test(cell));
}

// Splits the text into cells and finds the table. Tries each separator and keeps
// the first one that gives all the needed columns.
function readTable(text) {
  let firstError;
  for (const delimiter of SEPARATORS) {
    try {
      const records = readCells(text, delimiter);
      const { index, columns } = findHeader(records);
      return { records, headerIndex: index, columns };
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      firstError ??= error;
    }
  }
  throw firstError;
}

function readCells(text, delimiter) {
  let records;
  try {
    records = parse(text, {
      bom: true,
      delimiter,
      info: true,
      relax_column_count: true,
      skip_empty_lines: true,
      skip_records_with_empty_values: true,
      trim: true,
    });
  } catch {
    throw new HttpError(400, 'The file is not a valid CSV');
  }
  if (records.length === 0) {
    throw new HttpError(400, 'The file is empty');
  }
  return records;
}

/**
 * Reads a statement CSV. It needs a date, description, debit and credit column;
 * a reference column is optional. Rows above the table are ignored.
 *
 * @param {string} text - the file content
 * @returns {{ totalRows: number, rows: object[], errors: { row: number, message: string }[] }}
 */
function parseStatement(text) {
  const { records, headerIndex, columns } = readTable(text);
  const header = records[headerIndex].record;
  const table = records
    .slice(headerIndex + 1)
    .filter(({ record }) => !isFooter(record, columns));

  const rows = [];
  const errors = [];

  for (const { record, info } of table) {
    if (record.length !== header.length) {
      errors.push({
        row: info.lines,
        message: `Expected ${header.length} columns but found ${record.length}`,
      });
      continue;
    }

    const cell = (name) => record[columns[name]] ?? '';
    const result = readRow({
      date: cell('date'),
      description: cell('description'),
      debit: cell('debit'),
      credit: cell('credit'),
      reference: cell('reference'),
    });

    if (result.row) rows.push(result.row);
    else errors.push({ row: info.lines, message: result.message });
  }

  return { totalRows: table.length, rows, errors };
}

module.exports = { rupeesToPaise, parseDate, parseStatement };
