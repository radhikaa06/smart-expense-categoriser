const { HttpError } = require('../errors');
const {
  findColumns,
  findPeriod,
  addYear,
  missingColumns,
  parseDate,
  rupeesToPaise,
  cleanAmount,
} = require('./tableFormat');

// A PDF has no rows or columns, only pieces of text with a position. This file
// rebuilds the transaction table from those positions.

const MAX_PAGES = 200;
const AMOUNT_COLUMNS = ['debit', 'credit', 'balance', 'amount'];
// Text that can wrap over several lines. Type and status are always one word.
const TEXT_COLUMNS = ['description', 'reference', 'sender', 'receiver'];
const COLUMN_TITLES = {
  date: 'Date',
  description: 'Description',
  reference: 'Reference No',
  debit: 'Debit',
  credit: 'Credit',
  balance: 'Balance',
  amount: 'Amount',
  type: 'Type',
  sender: 'Sender',
  receiver: 'Receiver',
  status: 'Status',
};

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
      if (score >= bestScore && missingColumns(found).length === 0) {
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

const isAmountText = (text) => rupeesToPaise(cleanAmount(text.replace(/^[+-]\s*/, ''))) !== null;

// Splits one page into row starts (a date with amounts) and pieces of text.
function readCells({ lines, columns, period }, ruleForAmounts) {
  const starts = [];
  const texts = Object.fromEntries(TEXT_COLUMNS.map((name) => [name, []]));
  for (const { cells, height } of lines) {
    const row = {};
    for (const cell of cells) {
      const isAmount = isAmountText(cell.text);
      const rule = isAmount ? ruleForAmounts : COLUMN_RULES.nearest;
      const { name } = rule(cell, columns);
      if (AMOUNT_COLUMNS.includes(name)) {
        if (isAmount) row[name] = cell.text;
      } else if (name === 'date') {
        const date = addYear(cell.text, period);
        if (parseDate(date)) Object.assign(row, { date, y: cell.y, height });
      } else if (name === 'type' || name === 'status') {
        row[name] = cell.text;
      } else if (name && !/^(grand )?total$/i.test(cell.text)) {
        texts[name].push({ ...cell, height });
      }
    }
    if (row.date && AMOUNT_COLUMNS.some((name) => row[name])) starts.push(row);
  }
  return { starts, texts };
}

// Gives each row its text. Long text wraps over several lines, and some banks
// centre the date beside it. Between two dates, the widest gap in the text shows
// where one row ends and the next begins.
function textForRows(starts, cells) {
  const rows = starts.map(() => []);
  if (starts.length === 0 || cells.length === 0) return rows;
  const gapAfter = (index) => cells[index + 1].y - cells[index].y;

  // firstCells[i] is the position of the first cell of row i.
  const firstCells = [0];
  for (let row = 1; row < starts.length; row += 1) {
    const from = cells.findLastIndex((cell) => cell.y <= starts[row - 1].y + 3);
    const to = cells.findIndex((cell) => cell.y >= starts[row].y - 3);
    const between = [];
    for (let index = Math.max(from, 0); index < (to < 0 ? cells.length - 1 : to); index += 1) {
      between.push(index);
    }
    const widest = Math.max(...between.map(gapAfter));
    const isClear = between.filter((index) => gapAfter(index) > widest * 0.87).length === 1;
    // Rows without space between them begin on the line of their date.
    const nextRow = to < 0 ? cells.length : to;
    firstCells.push(isClear ? between.find((index) => gapAfter(index) === widest) + 1 : nextRow);
  }
  firstCells.push(cells.length);
  starts.forEach((_, row) => rows[row].push(...cells.slice(firstCells[row], firstCells[row + 1])));

  // Notes above the first row or under the last one stand further away than the
  // lines inside a row.
  const inside = rows.slice(1, -1).flatMap((row) => row.slice(1).map((cell, i) => cell.y - row[i].y));
  const limit = Math.max(starts[0].height * 1.9, ...inside.map((gap) => gap * 1.3));
  return rows.map((row, index) => {
    if (index > 0 && index < rows.length - 1) return row;
    const nearest = row.findIndex((cell) => cell.y >= starts[index].y - 3);
    const middle = nearest < 0 ? row.length - 1 : nearest;
    if (middle < 0 || Math.abs(row[middle].y - starts[index].y) > limit) return [];
    let first = middle;
    let last = middle;
    while (first > 0 && row[first].y - row[first - 1].y <= limit) first -= 1;
    while (last < row.length - 1 && row[last + 1].y - row[last].y <= limit) last += 1;
    return row.slice(first, last + 1);
  });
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
  const parsed = pages.map((page) => {
    const { starts, texts } = readCells(page, ruleForAmounts);
    return { starts, texts: TEXT_COLUMNS.map((name) => textForRows(starts, texts[name])) };
  });
  const edges = TEXT_COLUMNS.map((_, column) =>
    Math.max(...parsed.flatMap(({ texts }) => texts[column].flat().map((cell) => cell.x1)))
  );

  return parsed.flatMap(({ starts, texts }) =>
    starts.map((start, index) => {
      const row = { ...start };
      TEXT_COLUMNS.forEach((name, column) => {
        const cells = texts[column][index];
        row[name] =
          name === 'reference'
            ? cells.map((cell) => cell.text).join('')
            : joinText(cells, edges[column]);
      });
      return row;
    })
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
  const amounts = (rows) => JSON.stringify(rows.map(({ debit, credit, amount }) => [debit, credit, amount]));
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
    let period = null;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      let lines = await readLines(pdf, number);
      hasText ||= lines.length > 0;
      const header = findPdfHeader(lines);
      period ??= findPeriod(
        lines.map((line) => line.cells.map((cell) => cell.text).join(' ')).join('\n')
      );
      if (header) {
        columns = header.columns;
        lines = lines.slice(header.end);
      }
      if (columns) pages.push({ lines, columns, period });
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
        'No transaction table was found in this PDF. It needs a date, a description and amounts.'
      );
    }
    const rows = chooseRows(pages);
    if (rows.length === 0) {
      throw new HttpError(422, 'No transactions could be read from the table in this PDF.');
    }

    const names = Object.keys(COLUMN_TITLES).filter((name) =>
      columns.some((column) => column.name === name)
    );
    return [
      names.map((name) => COLUMN_TITLES[name]),
      ...rows.map((row) => names.map((name) => row[name] ?? '')),
    ];
  } finally {
    await pdf.loadingTask?.destroy();
  }
}

module.exports = { readPdfTable };
