const prisma = require('../prisma');

/**
 * Find one transaction, but only if it belongs to this user.
 *
 * @param {number} userId - id of the logged in user
 * @param {number} transactionId - id from the URL
 * @returns the transaction, or null if it does not exist or belongs to someone else
 */
async function findOwnTransaction(userId, transactionId) {
  // Both conditions are in one query, so another user's record is never loaded.
  return prisma.transaction.findFirst({
    where: { id: transactionId, userId },
  });
}

module.exports = { findOwnTransaction };
