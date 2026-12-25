const express = require('express');
const multer = require('multer');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { transactionSchema, transactionQuerySchema, idSchema } = require('../schemas');
const { findOwnTransaction } = require('../services/transactionAccess');
const { importStatement } = require('../services/statementImport');
const { readStatementFile, toCsv } = require('../services/statementFile');
const { checkCategory } = require('../services/categoryList');
const { categoriseForUser, applyChoice } = require('../services/userCategories');
const { HttpError } = require('../errors');
const { monthRange } = require('../month');

const router = express.Router();

// The file stays in memory (no temp files) and is limited to 4 MB.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
});

// Every route below needs a valid token.
router.use(requireAuth);

function checkFile(req) {
  if (!req.file) {
    throw new HttpError(400, 'Upload one statement in the "file" field');
  }
  if (!/\.(csv|txt|xls|xlsx|pdf)$/i.test(req.file.originalname)) {
    throw new HttpError(400, 'Only PDF, Excel and CSV statements are accepted');
  }
}

// The password is used to open the PDF and is not saved or logged.
router.post('/import', upload.single('file'), async (req, res) => {
  checkFile(req);
  const summary = await importStatement(req.userId, req.file.buffer, req.body?.password);
  res.json(summary);
});

// Gives the statement back in the app's CSV format, without saving anything.
router.post('/convert', upload.single('file'), async (req, res) => {
  checkFile(req);
  const { rows, errors } = await readStatementFile(req.file.buffer, req.body?.password);
  res.json({ csv: toCsv(rows), rows: rows.length, failed: errors.length });
});

// Loads the transaction named in the URL, or answers 404.
router.param('id', async (req, res, next, value) => {
  const id = idSchema.safeParse(value);
  const transaction = id.success ? await findOwnTransaction(req.userId, id.data) : null;

  // 404 (not 403), so we do not reveal that another user's record exists.
  if (!transaction) {
    return res.status(404).json({ error: 'Transaction not found' });
  }
  req.transaction = transaction;
  next();
});

// What to save when the user picked the category. This is never a guess, so it
// leaves the review list, and it can be used later to retrain the model.
const chosenByUser = { confidence: null, categorySource: 'USER', needsReview: false };

const SORTING = {
  newest: [{ date: 'desc' }, { id: 'desc' }],
  oldest: [{ date: 'asc' }, { id: 'asc' }],
  highest: [{ amountPaise: 'desc' }, { id: 'desc' }],
  lowest: [{ amountPaise: 'asc' }, { id: 'desc' }],
};

// Turns "2026-01-15" into a Date object for Prisma.
function toData(input) {
  return { ...input, date: new Date(input.date) };
}

router.post('/', async (req, res) => {
  const input = transactionSchema.parse(req.body);
  if (input.category) await checkCategory(req.userId, input.category);
  // If the user did not choose a category, the model or the rules pick one.
  const picked = input.category ? chosenByUser : (await categoriseForUser(req.userId, [input]))[0];
  const transaction = await prisma.transaction.create({
    data: { ...toData(input), ...picked, userId: req.userId },
  });
  res.status(201).json(transaction);
});

router.get('/', async (req, res) => {
  // All filters are optional, for example /transactions?month=2026-12&type=DEBIT
  const { month, from, to, category, type, search, sort } = transactionQuerySchema.parse(req.query);
  const where = { userId: req.userId, category, type };
  if (month) where.date = monthRange(month);
  else if (from || to) {
    where.date = { gte: from && new Date(from), lte: to && new Date(to) };
  }
  if (search) {
    const contains = { contains: search, mode: 'insensitive' };
    where.OR = [
      { description: contains },
      { merchant: contains },
      { notes: contains },
      { tags: { has: search.replace(/^#/, '').toLowerCase() } },
    ];
  }
  const transactions = await prisma.transaction.findMany({ where, orderBy: SORTING[sort] });
  res.json(transactions);
});

router.get('/:id', (req, res) => {
  res.json(req.transaction);
});

router.put('/:id', async (req, res) => {
  const input = transactionSchema.parse(req.body);
  if (input.category) await checkCategory(req.userId, input.category);
  const picked = input.category ? chosenByUser : (await categoriseForUser(req.userId, [input]))[0];
  const transaction = await prisma.transaction.update({
    where: { id: req.transaction.id },
    data: { ...toData(input), ...picked },
  });
  // Only a new choice is copied to other payments, not a change of the notes.
  const isNewChoice =
    input.category && (req.transaction.needsReview || req.transaction.category !== input.category);
  const alsoChanged = isNewChoice ? await applyChoice(req.userId, transaction) : 0;
  res.json({ ...transaction, alsoChanged });
});

router.delete('/:id', async (req, res) => {
  await prisma.transaction.delete({ where: { id: req.transaction.id } });
  res.status(204).end();
});

module.exports = router;
