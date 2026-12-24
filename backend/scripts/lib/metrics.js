// Scores for a classifier, written by hand so every number can be explained.
//
// For one category:
//   precision = of the rows we called this category, how many really were
//   recall    = of the rows that really were this category, how many we found
//   F1        = 2 * precision * recall / (precision + recall)
// Macro F1 is the plain average of F1 over the categories, so a small
// category counts as much as a big one.

function divide(top, bottom) {
  return bottom === 0 ? 0 : top / bottom;
}

/**
 * @param {string[]} actual - the true category of each row
 * @param {string[]} predicted - the category the classifier gave each row
 * @returns accuracy, macro F1, per-category scores and the confusion matrix
 */
function score(actual, predicted) {
  if (actual.length === 0 || actual.length !== predicted.length) {
    throw new Error('actual and predicted must be non-empty and the same length');
  }

  // Every category seen in the true labels or in the predictions.
  const labels = [...new Set([...actual, ...predicted])].sort();

  // matrix[true][predicted] = number of rows
  const matrix = {};
  for (const row of labels) {
    matrix[row] = Object.fromEntries(labels.map((column) => [column, 0]));
  }
  actual.forEach((label, index) => {
    matrix[label][predicted[index]] += 1;
  });

  const perCategory = labels.map((label) => {
    const correct = matrix[label][label];
    const support = actual.filter((value) => value === label).length;
    const predictedCount = predicted.filter((value) => value === label).length;
    const precision = divide(correct, predictedCount);
    const recall = divide(correct, support);
    const f1 = divide(2 * precision * recall, precision + recall);
    return { category: label, precision, recall, f1, support };
  });

  const correctTotal = labels.reduce((sum, label) => sum + matrix[label][label], 0);

  return {
    accuracy: correctTotal / actual.length,
    macroF1: perCategory.reduce((sum, item) => sum + item.f1, 0) / labels.length,
    perCategory,
    labels,
    matrix,
  };
}

module.exports = { score };
