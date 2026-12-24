const crypto = require('node:crypto');
const { parse } = require('csv-parse/sync');
const { HttpError } = require('../errors');
const { transactionSchema } = require('../schemas');

const REQUIRED_COLUMNS = ['date', 'description', 'debit', 'credit'];
const REFERENCE_COLUMN = 'reference no';

// "1,234.50" -> 123450. Works on text, so there are no floating point mistakes.
// Returns null when the text is not a valid amount.
function rupeesToPaise(text) {
  const cleaned = text.replace(/[,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;

  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

// Accepts 15/01/2026, 15-01-2026 and 2026-01-15. Returns "2026-01-15" or null.
function parseDate(text) {
  let year, month, day;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    [, year, month, day] = match.map(Number);
  } else {
    match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    if (!match) return null;
    [, day, month, year] = match.map(Number);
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

/**
 * Reads a statement CSV with the columns
 * Date, Description, Reference No (optional), Debit, Credit.
 *
 * @param {string} text - the file content
 * @returns {{ totalRows: number, rows: object[], errors: { row: number, message: string }[] }}
 */
function parseStatement(text) {
  let records;
  try {
    records = parse(text, {
      bom: true,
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

  const header = records[0].record.map((name) => name.toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((name) => !header.includes(name));
  if (missing.length > 0) {
    throw new HttpError(400, `Missing column(s): ${missing.join(', ')}`);
  }

  const rows = [];
  const errors = [];

  for (const { record, info } of records.slice(1)) {
    if (record.length !== header.length) {
      errors.push({
        row: info.lines,
        message: `Expected ${header.length} columns but found ${record.length}`,
      });
      continue;
    }

    const cell = (name) => record[header.indexOf(name)] ?? '';
    const result = readRow({
      date: cell('date'),
      description: cell('description'),
      debit: cell('debit'),
      credit: cell('credit'),
      reference: cell(REFERENCE_COLUMN),
    });

    if (result.row) rows.push(result.row);
    else errors.push({ row: info.lines, message: result.message });
  }

  return { totalRows: records.length - 1, rows, errors };
}

module.exports = { rupeesToPaise, parseDate, parseStatement };
