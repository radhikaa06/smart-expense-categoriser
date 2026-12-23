const prisma = require('../prisma');

/**
 * Find one transaction, but only if it belongs to this user.
 *
 * @param {number} userId - id of the logged in user
 * @param {number} transactionId - id from the URL
 * @returns the transaction, or null if it does not exist or belongs to someone else
 */
async function findOwnTransaction(userId, transactionId) {
  // TODO (your turn): query prisma.transaction and return the result.
  throw new Error('TODO: write findOwnTransaction');
}

module.exports = { findOwnTransaction };
