// "Cult-Fit!" becomes "cult fit", so that small differences in writing do not
// matter. Letters of every language are kept.
const plainWords = (text) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

module.exports = { plainWords };
