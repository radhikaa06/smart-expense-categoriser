const { HttpError } = require('../errors');
const { findColumns, parseDate, rupeesToPaise, REQUIRED_COLUMNS } = require('./tableFormat');

// A PDF has no rows or columns, only pieces of text with a position. This file
// rebuilds the transaction table from those positions.

const MAX_PAGES = 200;
const AMOUNT_COLUMNS = ['debit', 'credit', 'balance'];
const TABLE_HEADER = ['Date', 'Description', 'Reference No', 'Debit', 'Credit', 'Balance'];

async function openPdf(buffer, password) {
  // unpdf is an ES module, so it is loaded with import().
  const { getDocumentProxy } = await import('unpdf');
  try {
    return await getDocumentProxy(new Uint8Array(buffer), { password: password || undefined });
  } catch (error) {
    if (error?.name === 'PasswordException') {
      throw new HttpError(
        422,
        password
          ? 'That password did not open the PDF. Check it and try again.'
          : 'This PDF has a password. Enter it to continue.',
        'PDF_PASSWORD'
      );
    }
    throw new HttpError(400, 'This PDF could not be opened. Download it from your bank again.');
  }
}

// Text drawn with several spaces inside usually covers more than one column.
function splitWideSpaces(item) {
  const pieces = [];
  const perCharacter = (item.x1 - item.x0) / item.text.length;
  for (const match of item.text.matchAll(/\S+(?:\s\S+)*/g)) {
    pieces.push({
      ...item,
      text: match[0],
      x0: item.x0 + match.index * perCharacter,
      x1: item.x0 + (match.index + match[0].length) * perCharacter,
    });
  }
  return pieces;
}

// Returns the lines of one page from top to bottom. Each line has cells, which
// are pieces of text that stand close together.
async function readLines(pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();

  const pieces = items
    .filter((item) => item.str?.trim())
    .flatMap((item) => {
      const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      const height = item.height || Math.abs(item.transform[3]) || 8;
      return splitWideSpaces({ text: item.str, x0: x, x1: x + item.width, y, height });
    })
    .sort((a, b) => a.y - b.y);

  const lines = [];
  for (const piece of pieces) {
    const line = lines.at(-1);
    if (line && piece.y - line.y < piece.height * 0.4) line.pieces.push(piece);
    else lines.push({ y: piece.y, height: piece.height, pieces: [piece] });
  }

  return lines.map(({ height, pieces: onLine }) => {
    const cells = [];
    for (const piece of onLine.sort((a, b) => a.x0 - b.x0)) {
      const last = cells.at(-1);
      const gap = last ? piece.x0 - last.x1 : Infinity;
      if (gap < piece.height * 0.5) {
        last.text += (gap > piece.height * 0.12 ? ' ' : '') + piece.text;
        last.x1 = Math.max(last.x1, piece.x1);
      } else {
        cells.push({ text: piece.text, x0: piece.x0, x1: piece.x1, y: piece.y });
      }
    }
    return { height, cells };
  });
}

// Column names can wrap over two or three lines, so cells that stand above each
// other are joined into one name.
function joinHeaderLines(lines) {
  const columns = [];
  for (const cell of lines.flatMap((line) => line.cells)) {
    const above = columns.find((column) => cell.x0 < column.x1 && cell.x1 > column.x0);
    if (above) {
      above.text += ` ${cell.text}`;
      above.x0 = Math.min(above.x0, cell.x0);
      above.x1 = Math.max(above.x1, cell.x1);
    } else {
      columns.push({ ...cell });
    }
  }
  return columns.sort((a, b) => a.x0 - b.x0);
}

// Tries every group of one to three lines and keeps the one that names the most
// columns. Of equal groups the longest wins, so no part of a name is left over.
function findPdfHeader(lines) {
  let best = null;
  let bestScore = 0;
  for (let size = 1; size <= 3; size += 1) {
    for (let start = 0; start + size <= lines.length; start += 1) {
      const columns = joinHeaderLines(lines.slice(start, start + size));
      const found = findColumns(columns.map((column) => column.text));
      const usesValueDate = /value/i.test(columns[found.date]?.text ?? '');
      const score = Object.keys(found).length - (usesValueDate ? 0.5 : 0);
      if (score >= bestScore && REQUIRED_COLUMNS.every((name) => found[name] !== undefined)) {
        for (const [name, index] of Object.entries(found)) columns[index].name = name;
        best = { columns, end: start + size };
        bestScore = score;
      }
    }
  }
  return best;
}

// Dates, text and amounts are aligned in different ways, and the column name is
// often aligned differently from the amounts under it. These are the possible
// ways to decide the column of a cell; the balance check shows which is right.
const COLUMN_RULES = {
  nearest: (cell, columns) => {
    const distance = (column) =>
      Math.min(
        Math.abs(cell.x0 - column.x0),
        Math.abs(cell.x1 - column.x1),
        Math.abs((cell.x0 + cell.x1 - column.x0 - column.x1) / 2)
      );
    return columns.reduce((best, column) => (distance(column) < distance(best) ? column : best));
  },
  leftAligned: (cell, columns) =>
    columns.findLast((column) => column.x0 <= cell.x0 + 2) ?? columns[0],
  rightAligned: (cell, columns) =>
    columns.find((column) => column.x1 >= cell.x1 - 2) ?? columns.at(-1),
};

const cleanAmount = (text) => text.replace(/^(₹|rs\.?|inr)\s*/i, '').replace(/\s*(cr|dr)\.?$/i, '');

// Splits one page into row starts (a date with amounts) and pieces of text.
function readCells(lines, columns, ruleForAmounts) {
  const starts = [];
  const texts = { description: [], reference: [] };
  for (const { cells, height } of lines) {
    const row = {};
    for (const cell of cells) {
      const isAmount = rupeesToPaise(cleanAmount(cell.text)) !== null;
      const rule = isAmount ? ruleForAmounts : COLUMN_RULES.nearest;
      const { name } = rule(cell, columns);
      if (AMOUNT_COLUMNS.includes(name)) {
        if (isAmount) row[name] = cell.text;
      } else if (name === 'date') {
        if (parseDate(cell.text)) Object.assign(row, { date: cell.text, y: cell.y, height });
      } else if (name && !/^(grand )?total$/i.test(cell.text)) {
        texts[name].push({ ...cell, height });
      }
    }
    if (row.date && AMOUNT_COLUMNS.some((name) => row[name])) starts.push(row);
  }
  return { starts, texts };
}

// Gives each row its text. Long text wraps over several lines, and some banks
// centre the date beside it. Lines of one row stand closer together than lines
// of two rows, so the gaps show where a row ends.
function textForRows(starts, cells) {
  const gaps = cells.slice(1).map((cell, index) => cell.y - cells[index].y);
  const lineGap = Math.min(...gaps.filter((gap) => gap > 3));
  const blocks = [];
  cells.forEach((cell, index) => {
    if (index > 0 && gaps[index - 1] <= lineGap * 1.2) blocks.at(-1).push(cell);
    else blocks.push([cell]);
  });

  const rows = starts.map(() => []);
  for (const block of blocks) {
    const inside = starts.flatMap((start, index) =>
      start.y > block[0].y - start.height && start.y < block.at(-1).y + start.height ? [index] : []
    );
    // No date beside it: a note or footer, not a transaction.
    if (inside.length === 0) continue;
    // Rows without space between them: each one begins on the line of its date.
    for (const cell of block) {
      const owner = inside.findLast((index) => starts[index].y <= cell.y + 3) ?? inside[0];
      rows[owner].push(cell);
    }
  }
  return rows;
}

// A word that is wider than its column is cut at the edge, and the next line
// continues it. Then no space is added.
function joinText(cells, edge) {
  let text = '';
  cells.forEach((cell, index) => {
    const previous = cells[index - 1];
    if (previous) {
      const characterWidth = (cell.x1 - cell.x0) / cell.text.length;
      const word = text.split(' ').at(-1) + cell.text.split(' ')[0];
      const isFull = edge - previous.x1 < characterWidth;
      const isTooWide = word.length * characterWidth > (edge - previous.x0) * 0.9;
      if (!isFull || !isTooWide) text += ' ';
    }
    text += cell.text;
  });
  return text;
}

function readRows(pages, ruleForAmounts) {
  const parsed = pages.map(({ lines, columns }) => {
    const { starts, texts } = readCells(lines, columns, ruleForAmounts);
    return {
      starts,
      descriptions: textForRows(starts, texts.description),
      references: textForRows(starts, texts.reference),
    };
  });
  const edge = Math.max(
    ...parsed.flatMap((page) => page.descriptions.flat().map((cell) => cell.x1))
  );

  return parsed.flatMap(({ starts, descriptions, references }) =>
    starts.map((row, index) => ({
      ...row,
      description: joinText(descriptions[index], edge),
      reference: references[index].map((cell) => cell.text).join(''),
    }))
  );
}

function toBalance(text) {
  const paise = rupeesToPaise(cleanAmount(text));
  return /dr\.?$/i.test(text) ? -paise : paise;
}

// Each balance must equal the one before it plus credit minus debit. Returns the
// first row where this is not true, which shows an amount in the wrong column or
// a missing row.
function findMistake(rows) {
  const change = (row) =>
    rupeesToPaise(cleanAmount(row.credit || '0')) - rupeesToPaise(cleanAmount(row.debit || '0'));
  const check = (list) =>
    list.find(
      (row, index) =>
        index > 0 && toBalance(row.balance) !== toBalance(list[index - 1].balance) + change(row)
    );
  // Some banks print the newest transaction first.
  const oldestFirst = check(rows);
  const newestFirst = check([...rows].reverse());
  if (!oldestFirst || !newestFirst) return undefined;
  return parseDate(rows[0].date) <= parseDate(rows.at(-1).date) ? oldestFirst : newestFirst;
}

// Reads the table with each rule and returns the result that is proved right.
function chooseRows(pages) {
  const results = Object.values(COLUMN_RULES)
    .map((rule) => readRows(pages, rule))
    .filter((rows) => rows.length > 0);
  if (results.length === 0) return [];

  const withBalance = results.filter((rows) => rows.every((row) => row.balance));
  const proved = withBalance.filter((rows) => rows.length > 1 && !findMistake(rows));
  if (proved.length > 0) return proved.reduce((a, b) => (b.length > a.length ? b : a));

  // Without a balance to check, every rule has to give the same amounts.
  const amounts = (rows) => JSON.stringify(rows.map(({ debit, credit }) => [debit, credit]));
  if (results.every((rows) => amounts(rows) === amounts(results[0])) && withBalance.length === 0) {
    return results[0];
  }

  const place = withBalance.length > 0 ? ` near ${findMistake(withBalance[0])?.date}` : '';
  throw new HttpError(
    422,
    `The amounts in this PDF could not be checked against its balance column${place}, so nothing was added. Download the statement as Excel or CSV and upload that.`
  );
}

/**
 * Finds the transaction table in a PDF statement.
 *
 * @param {Buffer} buffer - the file content
 * @param {string} [password] - used once to open the file, never stored
 * @returns {Promise<string[][]>} column names first, then one array for each row
 */
async function readPdfTable(buffer, password) {
  const pdf = await openPdf(buffer, password);
  try {
    if (pdf.numPages > MAX_PAGES) {
      throw new HttpError(400, `This PDF has more than ${MAX_PAGES} pages. Use a shorter period.`);
    }

    const pages = [];
    let columns = null;
    let hasText = false;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      let lines = await readLines(pdf, number);
      hasText ||= lines.length > 0;
      const header = findPdfHeader(lines);
      if (header) {
        columns = header.columns;
        lines = lines.slice(header.end);
      }
      if (columns) pages.push({ lines, columns });
    }

    if (!hasText) {
      throw new HttpError(
        422,
        'This PDF is a scanned picture, so its text cannot be read. Download the statement from your bank instead.'
      );
    }
    if (!columns) {
      throw new HttpError(
        422,
        'No transaction table was found in this PDF. It needs date, description, debit and credit columns.'
      );
    }
    const rows = chooseRows(pages);
    if (rows.length === 0) {
      throw new HttpError(422, 'No transactions could be read from the table in this PDF.');
    }

    return [
      TABLE_HEADER,
      ...rows.map((row) => [
        row.date,
        row.description.slice(0, 255),
        row.reference,
        cleanAmount(row.debit || ''),
        cleanAmount(row.credit || ''),
        cleanAmount(row.balance || ''),
      ]),
    ];
  } finally {
    await pdf.loadingTask?.destroy();
  }
}

module.exports = { readPdfTable };
