// Finds out who a UPI payment went to or came from.

// Notes that apps and banks write by themselves. They say nothing about what
// the money was for.
const EMPTY_NOTE =
  /^(upi( qr)?|\d+|pay|scan and pay|payment (from|to) .*|mandate ?\w+|sent using .*|paid (via|securely) .*|pay by \w+|verified merchant)$/i;

// BHIM hides the start of a name: "XXXXXXXXarma".
const HIDDEN_NAME = /^x{4,}/i;

// UPI ids that apps give to shops, for example "paytmqr281005@paytm".
const SHOP_ID = /^(paytmqr|paytm[-.]|gpay-|bharatpe|q\d{6}|vyapar|eazypay|merchant)|\.(rzp|razorpay|payu|cf|cashfree|billdesk)$/i;
const PHONE_ID = /^(91)?[6-9]\d{9}(-\d+)?$/;

const BUSINESS_WORDS = new Set(
  `agency and art arts auto bakers bakery bank bazaar bhandar boutique cafe canteen centre
  center clinic clothing coffee collection college communication company corporation creation
  dairy dhaba electricals electronics enterprise enterprises fashion food foods garments gems
  general glass handicrafts hardware hospital hotel india industries institute jewellers juice
  kirana limited llc llp ltd mall mart medical medicos merchant mobile motors optical palace
  parlour petroleum pharma pharmacy photo plastics private products provision pvt restaurant
  retail salon school service services shop shopping solutions sons stall station stationers
  stationery store stores studio super supermarket supermarts sweets tea technologies textiles
  tours traders trading travels university vegetables water`.split(/\s+/)
);

const SURNAMES = `acharya agarwal aggarwal agnihotri agrawal ahmed ali anand ansari arora babu
  bajaj banerjee bansal basu bhalla bhandari bhargava bhat bhatia bhatnagar bhatt bhattacharya
  bose chakraborty chatterjee chaturvedi chaudhary chauhan chawla chopra choudhary chouhan das
  dasgupta desai deshmukh deshpande devi dixit dubey dutta dwivedi fernandes gandhi garg ghosh
  gill goel goswami goyal gupta hegde hussain iyengar iyer jadhav jain jha jindal joshi kapoor
  kashyap kaul kaur khan khandelwal khanna khatri kohli kulkarni kumar kumari lal maheshwari
  malhotra malik mathur meena mehra mehta menon mishra mittal mohammad mukherjee nair naidu
  nayak pandey pandit parekh parmar patel pathak patil pillai prajapati prasad purohit rajput
  ram rana rani rao rathore rawat reddy roy sahu saini saxena sen sethi shah shaikh sharma
  shekhawat shetty shukla singh singhal sinha solanki soni srivastava swami tiwari tripathi
  trivedi tyagi varma verma vyas yadav`.split(/\s+/);

const clean = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Splits a UPI description into its parts. Returns null for other text.
 *
 * "UPI/DR/617745480129/SAMPLE STORE/HDFC/575000/UPI"
 * "Paid to SAMPLE STORE, store@okbank (UPI 617745480129)"
 */
function readPayee(description) {
  const bank = /^UPI\/(?:DR|CR)\/\d{12}\/([^/]+)(?:\/[^/]*\/[^/]*\/(.*))?$/i.exec(description);
  if (bank) {
    const note = (bank[2] ?? '').trim();
    return { name: bank[1].trim(), id: '', note: EMPTY_NOTE.test(note) ? '' : note };
  }
  const app = /^(?:Paid to|Received from) (.+?)(?:, (\S+)@\S+)?(?: \((?:UPI|ID) \w+\))?(?:, note: (.*))?$/i.exec(description);
  if (!app) return null;
  const [, name, id = '', note = ''] = app;
  return { name, id, note: EMPTY_NOTE.test(note) ? '' : note };
}

/**
 * Keeps only the words that help to choose a category. Words such as "Paid to"
 * confuse the model, because it learned "to" from notes about journeys.
 */
function paymentText(description) {
  const payee = readPayee(description);
  if (!payee) return description.replace(/ \((?:UPI|ID) \w+\)$/, '');
  // Behind a hidden name, the UPI id often still shows the shop.
  const name = HIDDEN_NAME.test(payee.name)
    ? payee.id.replace(/[^a-z]+/gi, ' ').trim() || payee.name
    : payee.name;
  return `${name} ${payee.note}`.trim();
}

// Payments with the same key belong to the same shop or person.
function payeeKey(description) {
  const payee = readPayee(description);
  if (!payee) return clean(description);
  return HIDDEN_NAME.test(payee.name) && payee.id ? `id ${clean(payee.id)}` : clean(payee.name);
}

// True when the name is clearly a person and not a shop.
function isPerson(description) {
  const payee = readPayee(description);
  if (!payee || SHOP_ID.test(payee.id)) return false;
  const words = clean(payee.name).split(' ');
  if (words.some((word) => BUSINESS_WORDS.has(word))) return false;

  const last = words.at(-1);
  if (HIDDEN_NAME.test(payee.name)) {
    const visible = last.replace(/^x+/, '');
    const matches = visible.length >= 3 && SURNAMES.some((surname) => surname.endsWith(visible));
    return matches || PHONE_ID.test(payee.id);
  }
  return (words.length > 1 && SURNAMES.includes(last)) || PHONE_ID.test(payee.id);
}

module.exports = { readPayee, paymentText, payeeKey, isPerson };
