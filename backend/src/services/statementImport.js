const prisma = require('../prisma');
const { HttpError } = require('../errors');
const { readStatementFile } = require('./statementFile');
const { categoriseForUser } = require('./userCategories');

const CHUNK_SIZE = 1000;
const MAX_ERRORS_SHOWN = 100;

// Letters and digits only, so a line break inside a PDF row makes no difference.
// Returns null when the text has no long payment number to identify it.
function paymentKey({ date, amountPaise, type, description }) {
  const text = description.toLowerCase().replace(/[^a-z0-9]/g, '');
  return /\d{9}/.test(text) ? `${date}|${amountPaise}|${type}|${text}` : null;
}

// The 12-digit UPI number is the same in every bank and app. The bank may book
// the payment a day later, so the date is not part of this key.
function upiKey({ amountPaise, type, description }) {
  const number = /\bupi\b(?:\/(?:dr|cr)\/| )(\d{12})\b/i.exec(description)?.[1];
  return number ? `${number}|${amountPaise}|${type}` : null;
}

const DAY = 24 * 60 * 60 * 1000;

// The PDF and the CSV of one statement write the same payment a little
// differently, and one payment can stand in a bank and in a PhonePe statement.
// Their fingerprints differ, but the payment number shows that it is the same.
async function dropRowsAlreadySaved(userId, rows) {
  if (rows.length === 0) return rows;
  const dates = rows.map((row) => new Date(row.date).getTime()).sort((a, b) => a - b);
  const saved = await prisma.transaction.findMany({
    where: {
      userId,
      fingerprint: { not: null },
      date: { gte: new Date(dates[0] - 3 * DAY), lte: new Date(dates.at(-1) + 3 * DAY) },
    },
    select: { date: true, amountPaise: true, type: true, description: true },
  });
  const known = new Set(
    saved.flatMap((row) => [
      paymentKey({ ...row, date: row.date.toISOString().slice(0, 10) }),
      upiKey(row),
    ])
  );
  known.delete(null);
  return rows.filter((row) => !known.has(paymentKey(row)) && !known.has(upiKey(row)));
}

/**
 * Saves the valid, new rows of a statement for one user.
 *
 * @param {number} userId - id of the logged in user
 * @param {Buffer} buffer - the uploaded CSV, Excel or PDF file
 * @param {string} [password] - only for a protected PDF
 */
async function importStatement(userId, buffer, password) {
  const { totalRows, notPaid, rows, errors } = await readStatementFile(buffer, password);
  if (totalRows === 0) {
    throw new HttpError(400, 'The file has no transactions');
  }

  // Step 1: drop rows repeated inside this file.
  const unique = new Map();
  for (const row of rows) {
    if (!unique.has(row.fingerprint)) unique.set(row.fingerprint, row);
  }
  const newRows = await dropRowsAlreadySaved(userId, [...unique.values()]);
  const categories = await categoriseForUser(userId, newRows);
  const data = newRows.map(({ reference, ...row }, index) => ({
    ...row,
    ...categories[index],
    date: new Date(row.date),
    userId,
  }));

  // Step 2: the database skips rows this user already has. The unique rule on
  // (userId, fingerprint) makes this safe even for two uploads at the same time.
  const chunks = [];
  for (let start = 0; start < data.length; start += CHUNK_SIZE) {
    chunks.push(data.slice(start, start + CHUNK_SIZE));
  }
  // One database transaction: either the whole file is saved or nothing is.
  const results = await prisma.$transaction(
    chunks.map((chunk) =>
      prisma.transaction.createMany({ data: chunk, skipDuplicates: true })
    )
  );
  const imported = results.reduce((sum, result) => sum + result.count, 0);

  return {
    totalRows,
    imported,
    duplicates: rows.length - imported,
    notPaid,
    failed: errors.length,
    errors: errors.slice(0, MAX_ERRORS_SHOWN),
  };
}

module.exports = { importStatement };
