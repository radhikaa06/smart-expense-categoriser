const crypto = require('node:crypto');
const { parse } = require('csv-parse/sync');
const { HttpError } = require('../errors');
const { transactionSchema } = require('../schemas');
const { REQUIRED_COLUMNS, findColumns, parseDate, rupeesToPaise } = require('./tableFormat');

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

// Checks one row. Returns { row } when it is fine or { message } when it is not.
function readRow(cells) {
  const date = parseDate(cells.date);
  if (!date) {
    return { message: 'Date must look like 15/01/2026 or 2026-01-15' };
  }

  const amounts = {};
  for (const column of ['debit', 'credit']) {
    const paise = ['', '-'].includes(cells[column]) ? 0 : rupeesToPaise(cells[column]);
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
  return {
    row: { ...row, reference: cells.reference, fingerprint: makeFingerprint(row, cells.reference) },
  };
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

// Totals, opening balances and the bank's notes are not transactions.
function isNotTransaction(record, columns) {
  const filled = record.filter((cell) => cell !== '');
  const hasAmount = record[columns.debit] || record[columns.credit];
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
 * Reads a statement CSV. It needs a date, description, debit and credit column;
 * a reference column is optional. Rows above the table are ignored.
 *
 * @param {string} text - the file content
 * @returns {{ totalRows: number, rows: object[], errors: { row: number, message: string }[] }}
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

module.exports = { rupeesToPaise, parseDate, parseStatement, parseRecords };
