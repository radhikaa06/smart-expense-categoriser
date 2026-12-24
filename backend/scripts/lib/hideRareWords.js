// Letters only, so "Rahul123" is checked as "rahul". The labels made by
// maskDescription, such as <UPI_ID>, are matched first and left alone.
const TOKEN = /<[A-Z_]+>|[\p{L}\p{M}]+/gu;
const words = (text) =>
  (text.match(TOKEN) ?? []).filter((token) => token[0] !== '<').map((word) => word.toLowerCase());

/**
 * Replaces words that might be names with <WORD>.
 *
 * @param {{ userId: number, description: string }[]} rows
 * @param {string[]} knownTexts - every word in these is safe to keep
 * @param {number} minUsers - other words are kept if this many users have them
 * @returns {object[]} rows without userId; rows with no words left are dropped
 */
function hideRareWords(rows, knownTexts, minUsers) {
  const known = new Set(knownTexts.flatMap(words));
  const usersOf = new Map();
  for (const { userId, description } of rows) {
    for (const word of words(description)) {
      if (!usersOf.has(word)) usersOf.set(word, new Set());
      usersOf.get(word).add(userId);
    }
  }
  const keep = (word) => known.has(word) || usersOf.get(word).size >= minUsers;

  return rows
    .map(({ userId, ...row }) => ({
      ...row,
      description: row.description.replace(TOKEN, (token) =>
        token[0] === '<' || keep(token.toLowerCase()) ? token : '<WORD>'
      ),
    }))
    .filter((row) => words(row.description).length > 0);
}

module.exports = { hideRareWords };
