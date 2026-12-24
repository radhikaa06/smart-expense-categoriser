const express = require('express');
const multer = require('multer');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { transactionSchema, idSchema, monthSchema } = require('../schemas');
const { findOwnTransaction } = require('../services/transactionAccess');
const { importStatement } = require('../services/statementImport');
const { categorise } = require('../services/keywordRules');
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

router.post('/import', upload.single('file'), async (req, res) => {
  if (!req.file) {
    throw new HttpError(400, 'Upload one CSV file in the "file" field');
  }
  if (!/\.csv$/i.test(req.file.originalname)) {
    throw new HttpError(400, 'Only .csv files are accepted');
  }

  const summary = await importStatement(req.userId, req.file.buffer.toString('utf8'));
  res.json(summary);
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

// Turns "2026-01-15" into a Date object for Prisma.
function toData(input) {
  return { ...input, date: new Date(input.date) };
}

router.post('/', async (req, res) => {
  const input = transactionSchema.parse(req.body);
  // If the user did not choose a category, the keyword rules pick one.
  const category = input.category ?? categorise(input.description, input.type).category;
  const transaction = await prisma.transaction.create({
    data: { ...toData(input), category, userId: req.userId },
  });
  res.status(201).json(transaction);
});

router.get('/', async (req, res) => {
  // Optional filter: /transactions?month=2026-12
  const month = monthSchema.optional().parse(req.query.month);
  const transactions = await prisma.transaction.findMany({
    where: { userId: req.userId, date: month && monthRange(month) },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
  });
  res.json(transactions);
});

router.get('/:id', (req, res) => {
  res.json(req.transaction);
});

router.put('/:id', async (req, res) => {
  const input = transactionSchema.parse(req.body);
  const transaction = await prisma.transaction.update({
    where: { id: req.transaction.id },
    data: toData(input),
  });
  res.json(transaction);
});

router.delete('/:id', async (req, res) => {
  await prisma.transaction.delete({ where: { id: req.transaction.id } });
  res.status(204).end();
});

module.exports = router;
