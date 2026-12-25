// Notes that apps and banks write by themselves. They say nothing about what
// the money was for.
const EMPTY_NOTE =
  /^(upi( qr)?|\d+|pay|scan and pay|payment from \w+|sent using .*|paid (via|securely) .*|pay by \w+|verified merchant)$/i;

/**
 * Keeps only the words that help to choose a category: the shop or person and
 * their note. Words such as "Paid to" confuse the model, because it learned
 * "to" from notes about journeys.
 *
 * "UPI/DR/617745480129/SAMPLE STORE/HDFC/575000/UPI" -> "SAMPLE STORE"
 * "Paid to SAMPLE STORE, store@okbank (UPI 617745480129)" -> "SAMPLE STORE"
 */
function paymentText(description) {
  const bank = /^UPI\/(?:DR|CR)\/\d{12}\/([^/]+)(?:\/[^/]*\/[^/]*\/(.*))?$/i.exec(description);
  if (bank) {
    const [, name, note = ''] = bank;
    return EMPTY_NOTE.test(note.trim()) ? name.trim() : `${name} ${note}`.trim();
  }

  const app = /^(?:Paid to|Received from) (.+?)(?:, \S+@\S+)?(?: \((?:UPI|ID) \w+\))?$/i.exec(description);
  return app ? app[1] : description;
}

module.exports = { paymentText };
