const { default: readExcel } = require('read-excel-file/node');
const { HttpError } = require('../errors');
const { parseStatement, parseRecords } = require('./statementParser');
const { readPdfTable } = require('./pdfTable');

const startsWith = (buffer, bytes) => buffer.subarray(0, bytes.length).equals(Buffer.from(bytes));

function cellToText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  // 0.1 + 0.2 style leftovers are removed; rupees have two decimals.
  if (typeof value === 'number' && !Number.isInteger(value)) return String(Number(value.toFixed(2)));
  return String(value).trim();
}

async function readExcelTable(buffer) {
  let sheets;
  try {
    sheets = await readExcel(buffer);
  } catch {
    throw new HttpError(
      400,
      'This Excel file could not be opened. If it has a password, remove it or upload the PDF.'
    );
  }

  let firstError;
  for (const { data } of sheets) {
    const records = data
      .map((row, index) => ({ record: row.map(cellToText), info: { lines: index + 1 } }))
      .filter(({ record }) => record.some((cell) => cell !== ''));
    try {
      return parseRecords(records);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      firstError ??= error;
    }
  }
  throw firstError ?? new HttpError(400, 'The file is empty');
}

/**
 * Reads the original statement from a bank. The type is decided by the content,
 * because banks often give a text file the name .xls.
 *
 * @param {Buffer} buffer - the file content
 * @param {string} [password] - only for a protected PDF
 */
async function readStatementFile(buffer, password) {
  if (startsWith(buffer, [0x25, 0x50, 0x44, 0x46])) {
    const table = await readPdfTable(buffer, password);
    return parseRecords(table.map((record, index) => ({ record, info: { lines: index } })));
  }
  if (startsWith(buffer, [0x50, 0x4b, 0x03, 0x04])) return readExcelTable(buffer);
  if (startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
    throw new HttpError(
      422,
      'This is an old or password-protected Excel file. Open it in Excel, save it as .xlsx without a password, and upload that. The PDF also works.'
    );
  }
  return parseStatement(buffer.toString('utf8'));
}

// A cell that starts with one of these characters would run as a formula in Excel.
const safeCell = (text) => (/^[=+\-@]/.test(text) ? `'${text}` : text);
const quote = (text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
const toRupees = (paise) => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;

// Writes the rows in the app's own CSV format.
function toCsv(rows) {
  const lines = rows.map((row) => [
    row.date,
    safeCell(row.description),
    safeCell(row.reference),
    row.type === 'DEBIT' ? toRupees(row.amountPaise) : '',
    row.type === 'CREDIT' ? toRupees(row.amountPaise) : '',
  ]);
  return [['Date', 'Description', 'Reference No', 'Debit', 'Credit'], ...lines]
    .map((cells) => cells.map(quote).join(','))
    .join('\r\n');
}

module.exports = { readStatementFile, toCsv };
