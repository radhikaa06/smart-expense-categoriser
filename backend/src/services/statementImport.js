const prisma = require('../prisma');
const { HttpError } = require('../errors');
const { parseStatement } = require('./statementParser');
const { categoriseAll } = require('./categoriser');

const CHUNK_SIZE = 1000;
const MAX_ERRORS_SHOWN = 100;

/**
 * Saves the valid, new rows of a statement for one user.
 *
 * @param {number} userId - id of the logged in user
 * @param {string} text - content of the uploaded CSV
 */
async function importStatement(userId, text) {
  const { totalRows, rows, errors } = parseStatement(text);
  if (totalRows === 0) {
    throw new HttpError(400, 'The file has no transactions');
  }

  // Step 1: drop rows repeated inside this file.
  const unique = new Map();
  for (const row of rows) {
    if (!unique.has(row.fingerprint)) unique.set(row.fingerprint, row);
  }
  const newRows = [...unique.values()];
  const categories = await categoriseAll(newRows);
  const data = newRows.map((row, index) => ({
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
    failed: errors.length,
    errors: errors.slice(0, MAX_ERRORS_SHOWN),
  };
}

module.exports = { importStatement };
