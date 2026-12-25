const { categorise, shopCategory } = require('./keywordRules');
const { predictCategories } = require('./mlClient');
const { readPayee, paymentText, isPerson } = require('./payee');

// Here a keyword knows more than the model. The model has never seen a Cash
// example, and it does not know if money came in or went out.
const RULE_FIRST = ['Cash', 'Income'];

const fromRule = (category) => ({
  category,
  confidence: null,
  categorySource: 'RULE',
  needsReview: false,
});

// Decides one category from the model's answer (or null) and the rules.
function decide(item, prediction) {
  const rule = categorise(item.text, item.type);
  if (rule.keyword && RULE_FIRST.includes(rule.category)) return fromRule(rule.category);

  // "HP Petrol Pump" says what it sells. The model can be misled by other words.
  if (item.shopCategory) return fromRule(item.shopCategory);

  // Money going out cannot be income, whatever the model says.
  const possible = prediction && !(item.type === 'DEBIT' && prediction.category === 'Income');

  if (possible && prediction.sure) {
    return {
      category: prediction.category,
      confidence: prediction.confidence,
      categorySource: 'MODEL',
      needsReview: false,
    };
  }

  // The model is not sure (or not there), but a known keyword was found.
  if (rule.keyword) return fromRule(rule.category);

  // A payment to or from a person is a transfer, until the user says more.
  if (item.isPerson) return fromRule('Transfers');

  // Nobody is sure: save the best guess and ask the user.
  return {
    category: possible ? prediction.category : 'Other',
    confidence: possible ? prediction.confidence : null,
    categorySource: possible ? 'MODEL' : 'RULE',
    needsReview: true,
  };
}

/**
 * Picks a category for each transaction. If the ML service is down, the
 * keyword rules do all the work.
 *
 * @param {{ description: string, type: 'DEBIT' | 'CREDIT' }[]} transactions
 * @returns {Promise<{ category: string, confidence: number | null,
 *   categorySource: 'MODEL' | 'RULE', needsReview: boolean }[]>}
 */
async function categoriseAll(transactions) {
  if (transactions.length === 0) return [];
  const items = transactions.map(({ description, type }) => ({
    text: paymentText(description),
    type,
    isPerson: isPerson(description),
    shopCategory: type === 'DEBIT' ? shopCategory(readPayee(description)?.name ?? '') : null,
  }));
  // The same shop appears many times in a statement. Ask once per text.
  const texts = [...new Set(items.map((item) => item.text))];
  const predictions = await predictCategories(texts);
  const byText = new Map(
    predictions?.map((prediction, index) => [texts[index], prediction])
  );
  return items.map((item) => decide(item, byText.get(item.text) ?? null));
}

module.exports = { categoriseAll };
