const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { transactionSchema, idSchema } = require('../schemas');
const { findOwnTransaction } = require('../services/transactionAccess');

const router = express.Router();

// Every route below needs a valid token.
router.use(requireAuth);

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
  const transaction = await prisma.transaction.create({
    data: { ...toData(input), userId: req.userId },
  });
  res.status(201).json(transaction);
});

router.get('/', async (req, res) => {
  const transactions = await prisma.transaction.findMany({
    where: { userId: req.userId },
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
