const crypto = require('node:crypto');
const { parse } = require('csv-parse/sync');
const { HttpError } = require('../errors');
const { transactionSchema } = require('../schemas');
const {
  COLUMN_NAMES,
  missingColumns,
  findColumns,
  parseDate,
  rupeesToPaise,
  cleanAmount,
} = require('./tableFormat');

// Many banks print the account details above the table.
const MAX_ROWS_BEFORE_TABLE = 50;
// Excel sometimes saves a .csv file with tabs or semicolons between the columns.
const SEPARATORS = [',', '\t', ';'];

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

// Finds out if money went out or came in when there is only one amount column.
function readDirection({ type, amount, description }) {
  for (const text of [type, amount]) {
    if (/^dr\b|debit|paid|sent|\bdr\.?\)?$/i.test(text)) return 'debit';
    if (/^cr\b|credit|received|\bcr\.?\)?$/i.test(text)) return 'credit';
  }
  if (/^-/.test(amount)) return 'debit';
  if (/^\+/.test(amount)) return 'credit';
  if (/^(paid|sent|payment|money sent|self transfer) to\b/i.test(description)) return 'debit';
  if (/^(money )?received from\b/i.test(description)) return 'credit';
  return null;
}

// PhonePe writes the name, transaction id, UTR and account in one cell. UTR is
// the 12-digit number that every bank and app shows for the same UPI payment.
function tidyUpiText(text) {
  const [name] = text.split(/\s*\b(?:UPI )?(?:Transaction ID|UTR No|Ref(?:erence)?\.? No|ID\s*:)/i);
  if (!name || name === text) return text;
  const utr = /\b(?:UTR No\.?|UPI Transaction ID|UPI Ref(?:erence)?\.? No\.?)\s*:?\s*(\d{12})\b/i.exec(text);
  const id = /\bTransaction ID\s*:?\s*(\w+)/i.exec(text);
  if (utr) return `${name} (UPI ${utr[1]})`;
  return id ? `${name} (ID ${id[1]})` : name;
}

// BHIM writes "name@bank(Full Name)" for both sides. The other person is the
// receiver when money went out and the sender when it came in.
function describeParty(cells, direction) {
  const upi = /^\d{12}$/.test(cells.reference) ? ` (UPI ${cells.reference})` : '';
  const start = direction === 'debit' ? 'Paid to' : 'Received from';
  if (cells.name) {
    const id = cells.upiId.includes('@') ? `, ${cells.upiId}` : '';
    const note = cells.note ? `, note: ${cells.note}` : '';
    return `${start} ${cells.name}${id}${upi}${note}`;
  }

  const party = direction === 'debit' ? cells.receiver : cells.sender;
  const match = /^([^\s(]+)\s*\((.+)\)$/.exec(party);
  const name = match ? `${match[2]}, ${match[1]}` : party;
  return `${start} ${name}${upi}`;
}

// Paytm's Excel file has the UPI number in its own column.
function addUpiNumber(description, reference) {
  const isNew = /^\d{12}$/.test(reference) && !description.includes(reference);
  return isNew ? `${description} (UPI ${reference})` : description;
}

// Turns a row with one amount column into a row with debit and credit. Returns
// null when the direction is not known.
function splitAmount(cells) {
  const direction = readDirection(cells);
  if (!direction) return null;
  return {
    ...cells,
    description: cells.description
      ? addUpiNumber(tidyUpiText(cells.description), cells.reference)
      : describeParty(cells, direction),
    debit: '',
    credit: '',
    [direction]: cells.amount.replace(/^[+-]\s*/, ''),
  };
}

// Checks one row. Returns { row } when it is fine or { message } when it is not.
function readRow(cells) {
  const date = parseDate(cells.date);
  if (!date) {
    return { message: 'Date must look like 15/01/2026 or 2026-01-15' };
  }

  const amounts = {};
  for (const column of ['debit', 'credit']) {
    const paise = ['', '-'].includes(cells[column]) ? 0 : rupeesToPaise(cleanAmount(cells[column]));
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
    description: cells.description.slice(0, 255),
    amountPaise: amounts.debit || amounts.credit,
    type: amounts.debit > 0 ? 'DEBIT' : 'CREDIT',
  });
  if (!checked.success) {
    const issue = checked.error.issues[0];
    return { message: `${issue.path.join('.')}: ${issue.message}` };
  }

  const row = checked.data;
  return {
    row: { ...row, reference: cells.reference, fingerprint: makeFingerprint(row, cells.reference) },
  };
}

// Finds the row that holds the column names.
function findHeader(records) {
  let bestMissing = ['date', 'description', 'debit', 'credit'];
  for (const [index, { record }] of records.slice(0, MAX_ROWS_BEFORE_TABLE).entries()) {
    const columns = findColumns(record);
    const missing = missingColumns(columns);
    if (missing.length === 0) return { index, columns };
    if (missing.length < bestMissing.length) bestMissing = missing;
  }
  throw new HttpError(400, `Missing column(s): ${bestMissing.join(', ')}`);
}

// Totals, opening balances and the bank's notes are not transactions.
const FAILED = /fail|declin|reject|expire|cancel|pending/i;

function isNotTransaction(record, columns) {
  const filled = record.filter((cell) => cell !== '');
  // UPI apps also list payments that did not go through.
  if (FAILED.test(record[columns.status] ?? '')) return true;
  const hasAmount = record[columns.debit] || record[columns.credit] || record[columns.amount];
  if (!hasAmount && /^(opening|closing) balance|brought forward|^b\/f/i.test(record[columns.description] ?? '')) {
    return true;
  }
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
 * Reads a statement CSV. It needs a date, a description, and debit and credit
 * columns or one amount column; a reference column is optional. Rows above the table are ignored.
 *
 * @param {string} text - the file content
 * @returns {{ totalRows: number, notPaid: number, rows: object[], errors: { row: number, message: string }[] }}
 */
function parseStatement(text) {
  return parseTable(readTable(text));
}

// The same for a table that is already split into cells (from Excel or a PDF).
function parseRecords(records) {
  if (records.length === 0) {
    throw new HttpError(400, 'The file is empty');
  }
  const { index, columns } = findHeader(records);
  return parseTable({ records, headerIndex: index, columns });
}

function parseTable({ records, headerIndex, columns }) {
  const header = records[headerIndex].record;
  const table = records
    .slice(headerIndex + 1)
    .filter(({ record }) => !isNotTransaction(record, columns));

  const hasOneAmount = columns.debit === undefined || columns.credit === undefined;
  let hasDirection = !hasOneAmount || table.length === 0;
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

    let cells = {};
    for (const name of Object.keys(COLUMN_NAMES)) cells[name] = record[columns[name]] ?? '';
    if (hasOneAmount) cells = splitAmount(cells);

    const result = cells
      ? readRow(cells)
      : { message: 'It is not clear if this money was paid or received' };
    if (cells) hasDirection = true;

    if (result.row) rows.push(result.row);
    else errors.push({ row: info.lines, message: result.message });
  }

  // One amount column, and nothing in the file says which way the money went.
  if (!hasDirection) {
    throw new HttpError(400, 'Missing column(s): debit, credit');
  }

  const notPaid = records.filter(({ record }) => FAILED.test(record[columns.status] ?? '')).length;
  return { totalRows: table.length, notPaid, rows, errors };
}

module.exports = { rupeesToPaise, parseDate, parseStatement, parseRecords };
