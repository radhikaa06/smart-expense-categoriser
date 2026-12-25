// Keyword rules: the first rule with a matching keyword decides the category.
// The order matters. For example "swiggy instamart" must become Groceries,
// so Groceries is checked before Food.

const CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills & Recharge',
  'Health',
  'Entertainment',
  'Transfers',
  'Cash',
  'Income',
  'Other',
];

const RULES = [
  { category: 'Cash', keywords: ['atm', 'cash'] },
  {
    category: 'Income',
    // Only money coming in can be income. "interest" on a debit is a charge.
    type: 'CREDIT',
    keywords: ['salary', 'refund', 'cashback', 'interest', 'dividend', 'reversal', 'stocks'],
  },
  {
    category: 'Bills & Recharge',
    keywords: [
      'recharge', 'recharged', 'recharges', 'airtel', 'jio', 'vodafone', 'bsnl', 'electricity', 'bescom',
      'bill', 'billpay', 'bbps', 'broadband', 'fibernet', 'dth', 'tata play',
      'gas', 'indane', 'water', 'postpaid', 'prepaid', 'wifi',
    ],
  },
  {
    category: 'Groceries',
    keywords: [
      'blinkit', 'zepto', 'bigbasket', 'instamart', 'dmart', 'jiomart', 'kirana',
      'grocery', 'groceries', 'supermarket', 'supermarts', 'reliance fresh', 'milk', 'dairy',
      'vegetable', 'vegetables', 'bread', 'paneer', 'biscuits',
    ],
  },
  {
    category: 'Food',
    keywords: [
      'swiggy', 'zomato', 'dominos', 'mcdonalds', 'kfc', 'pizza', 'burger',
      'restaurant', 'cafe', 'starbucks', 'chai', 'tea', 'bakery', 'dhaba',
      'sweets', 'haldiram', 'subway', 'biryani', 'canteen', 'mess', 'juice',
      'food', 'veg', 'fried rice', 'dosa', 'eatclub', 'bakers', 'burger king',
    ],
  },
  {
    category: 'Transport',
    keywords: [
      'uber', 'ola', 'rapido', 'irctc', 'metro', 'redbus', 'rsrtc', 'petrol', 'fuel',
      'indian oil', 'iocl', 'hpcl', 'bpcl', 'fastag', 'toll', 'parking',
      'makemytrip', 'goibibo', 'indigo', 'air india', 'railway', 'railways',
      'auto', 'bus', 'station', 'travels',
    ],
  },
  {
    category: 'Health',
    keywords: [
      'pharmacy', 'pharma', 'medical', 'medicine', 'medicines', 'hospital',
      'clinic', 'apollo', '1mg', 'pharmeasy', 'netmeds', 'diagnostic',
      'diagnostics', 'pathlabs', 'dental', 'dentist', 'doctor', 'medplus',
      'practo', 'strepsils', 'tablet', 'gloves',
    ],
  },
  {
    category: 'Entertainment',
    keywords: [
      'netflix', 'hotstar', 'spotify', 'bookmyshow', 'pvr', 'inox',
      'prime video', 'youtube', 'sonyliv', 'zee5', 'steam', 'google play',
      'cinema', 'movie',
    ],
  },
  {
    category: 'Shopping',
    keywords: [
      'amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'decathlon',
      'reliance digital', 'croma', 'tatacliq', 'tata cliq', 'snapdeal',
      'lifestyle', 'pantaloons', 'zara', 'mall', 'firstcry', 'purse',
      'zudio', 'westside', 'ekart', 'savana', 'boutique',
    ],
  },
  {
    category: 'Transfers',
    keywords: ['transfer', 'trf', 'imps', 'neft', 'rtgs', 'self'],
  },
];

// Lower case, and every run of other characters becomes one space, so
// "UPI/DR/SWIGGY-Order" turns into " upi dr swiggy order ".
function normalise(text) {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/**
 * Picks a category for a transaction description.
 *
 * @param {string} description - text from the statement
 * @param {'DEBIT' | 'CREDIT'} type
 * @returns {{ category: string, keyword: string | null }} the keyword that
 *   matched, or null with category "Other" when nothing matched
 */
function categorise(description, type) {
  const text = normalise(description);

  for (const rule of RULES) {
    if (rule.type && rule.type !== type) continue;

    // Spaces on both sides mean whole words only: "ola" does not match "cola".
    const keyword = rule.keywords.find((word) => text.includes(` ${word} `));
    if (keyword) return { category: rule.category, keyword };
  }
  return { category: 'Other', keyword: null };
}

// Words in the name of a shop that say what it sells. The order matters:
// "Medical & General Store" is Health and "Metro Mart" is Groceries.
const SHOP_TYPES = [
  {
    category: 'Health',
    words: ['medical', 'medicals', 'medicos', 'pharmacy', 'pharma', 'chemist', 'chemists', 'hospital', 'clinic'],
  },
  {
    category: 'Transport',
    words: ['petrol', 'petroleum', 'fuel', 'filling station', 'taxi', 'cabs', 'metro rail'],
  },
  {
    category: 'Food',
    words: ['cafe', 'restaurant', 'dhaba', 'canteen', 'bakery', 'bakers', 'pizza', 'burger', 'chai', 'tea stall', 'juice'],
  },
  {
    category: 'Shopping',
    words: ['stationers', 'stationery', 'book house', 'book store', 'books', 'clothing', 'garments', 'footwear', 'shoes', 'boutique'],
  },
  {
    category: 'Groceries',
    words: ['grocery', 'groceries', 'kirana', 'supermarket', 'supermart', 'mart', 'fruits', 'vegetables'],
  },
];

// Picks a category from the name of a shop, or returns null.
function shopCategory(name) {
  const text = normalise(name);
  return SHOP_TYPES.find(({ words }) => words.some((word) => text.includes(` ${word} `)))?.category ?? null;
}

const KEYWORDS = RULES.flatMap((rule) => rule.keywords);

module.exports = { CATEGORIES, KEYWORDS, categorise, shopCategory };
