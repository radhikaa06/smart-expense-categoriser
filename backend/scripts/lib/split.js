// A small random number generator with a seed (mulberry32), so the same seed
// always gives the same split and the test set stays fixed.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Stratified split: every category is split separately, so the test set has
 * the same mix of categories as the full data.
 *
 * @param {object[]} rows - each row has a `category`
 * @param {number} testShare - for example 0.2 for 20 percent
 * @param {number} seed
 * @returns {{ train: object[], test: object[] }}
 */
function stratifiedSplit(rows, testShare, seed) {
  const random = seededRandom(seed);
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.category)) groups.set(row.category, []);
    groups.get(row.category).push(row);
  }

  const train = [];
  const test = [];
  for (const category of [...groups.keys()].sort()) {
    const shuffled = shuffle(groups.get(category), random);
    // A category with one row cannot be in both parts, so it stays in train.
    const testCount = shuffled.length < 2 ? 0 : Math.max(1, Math.round(shuffled.length * testShare));
    test.push(...shuffled.slice(0, testCount));
    train.push(...shuffled.slice(testCount));
  }
  return { train, test };
}

module.exports = { stratifiedSplit };
