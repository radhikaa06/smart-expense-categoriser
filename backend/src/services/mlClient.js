const { z } = require('zod');
const { CATEGORIES } = require('./keywordRules');

// Long enough for a sleeping service to wake up.
const TIMEOUT_MS = 10000;
const CHUNK_SIZE = 1000; // the ML service accepts at most 1000 at once

const responseSchema = z.object({
  predictions: z.array(
    z.object({
      category: z.enum(CATEGORIES),
      confidence: z.number().min(0).max(1),
      sure: z.boolean(),
    })
  ),
});

async function predictChunk(url, descriptions) {
  const response = await fetch(new URL('/predict', url), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.ML_API_KEY ?? '',
    },
    body: JSON.stringify({ descriptions }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);

  const { predictions } = responseSchema.parse(await response.json());
  if (predictions.length !== descriptions.length) throw new Error('wrong number of answers');
  return predictions;
}

/**
 * Asks the ML service for categories.
 *
 * @param {string[]} descriptions
 * @returns {Promise<object[] | null>} one answer per description, or null when
 *   the service is not set up, down, slow or answers something unexpected
 */
async function predictCategories(descriptions) {
  const url = process.env.ML_SERVICE_URL;
  if (!url) return null;

  try {
    const predictions = [];
    for (let start = 0; start < descriptions.length; start += CHUNK_SIZE) {
      predictions.push(...(await predictChunk(url, descriptions.slice(start, start + CHUNK_SIZE))));
    }
    return predictions;
  } catch (error) {
    // Never log descriptions here: they are bank data.
    console.warn(`ML service not available, using keyword rules (${error.name}: ${error.message.slice(0, 80)})`);
    return null;
  }
}

module.exports = { predictCategories };
