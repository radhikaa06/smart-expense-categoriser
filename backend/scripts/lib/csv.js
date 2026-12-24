const fs = require('node:fs');
const { parse } = require('csv-parse/sync');

// Reads a CSV with a header row into an array of objects.
function readCsv(file) {
  return parse(fs.readFileSync(file, 'utf8'), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

function escapeCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Writes an array of objects as a CSV with the given columns.
function writeCsv(file, columns, rows) {
  const lines = [columns, ...rows.map((row) => columns.map((name) => row[name]))];
  fs.writeFileSync(file, lines.map((line) => line.map(escapeCell).join(',')).join('\n') + '\n');
}

module.exports = { readCsv, writeCsv };
