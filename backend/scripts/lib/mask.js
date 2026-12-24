// Removes personal identifiers from a transaction description.
// The order matters: UPI ids and phone numbers are replaced before the
// general "long number" rule, so they get the more specific label.

const STEPS = [
  // UPI id or email: name@bank
  [/[a-z0-9._-]+@[a-z0-9.-]+/gi, '<UPI_ID>'],
  // Indian mobile number, with or without +91 / 91 / 0 in front
  [/(?<![0-9])(?:\+?91[\s-]?|0)?[6-9][0-9]{9}(?![0-9])/g, '<PHONE>'],
  // Partly hidden account or card number: XXXXXX1234, ****1234
  [/[x*]{2,}[0-9]{2,}/gi, '<ACCOUNT>'],
  // Any other run of 6 or more digits: account, card or reference number
  [/[0-9]{6,}/g, '<NUMBER>'],
];

/**
 * @param {string} description - raw text from a statement
 * @returns {string} the same text with identifiers replaced by labels
 */
function maskDescription(description) {
  let text = description;
  for (const [pattern, label] of STEPS) {
    text = text.replace(pattern, label);
  }
  return text.replace(/\s+/g, ' ').trim();
}

module.exports = { maskDescription };
