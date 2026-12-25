const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { recurringSchema, paySchema, idSchema } = require('../schemas');
const { HttpError } = require('../errors');
const { nextOccurrence, toDate, toText } = require('../dates');
const { checkCategory } = require('../services/categoryList');
const { loadRecurring } = require('../services/userData');

const router = express.Router();

router.use(requireAuth);

router.param('id', async (req, res, next, value) => {
  const id = idSchema.safeParse(value);
  const payment = id.success
    ? await prisma.recurringPayment.findFirst({ where: { id: id.data, userId: req.userId } })
    : null;
  if (!payment) throw new HttpError(404, 'Recurring payment not found');
  req.payment = payment;
  next();
});

const toData = (input) => ({
  ...input,
  nextDate: toDate(input.nextDate),
  anchorDay: Number(input.nextDate.slice(8)),
});

router.get('/', async (req, res) => {
  res.json(await loadRecurring(req.userId));
});

router.post('/', async (req, res) => {
  const input = recurringSchema.parse(req.body);
  await checkCategory(req.userId, input.category);
  const payment = await prisma.recurringPayment.create({
    data: { ...toData(input), userId: req.userId },
  });
  res.status(201).json(payment);
});

router.put('/:id', async (req, res) => {
  const input = recurringSchema.parse(req.body);
  await checkCategory(req.userId, input.category);
  const data = toData(input);
  // Same date as before: keep the remembered day (28 Feb may stand for the 31st).
  if (toText(req.payment.nextDate) === input.nextDate) delete data.anchorDay;
  res.json(await prisma.recurringPayment.update({ where: { id: req.payment.id }, data }));
});

// Cancel and start again. The payment stays in the list.
for (const [path, active] of [['cancel', false], ['resume', true]]) {
  router.post(`/:id/${path}`, async (req, res) => {
    res.json(await prisma.recurringPayment.update({ where: { id: req.payment.id }, data: { active } }));
  });
}

router.delete('/:id', async (req, res) => {
  await prisma.recurringPayment.delete({ where: { id: req.payment.id } });
  res.status(204).end();
});

/**
 * The user says "this one is paid". Nothing is ever added by itself, so an
 * imported bank statement and this page cannot both add the same payment
 * unless the user asks for it (addTransaction).
 */
router.post('/:id/pay', async (req, res) => {
  const { dueDate, addTransaction } = paySchema.parse(req.body);
  const { id, name, category, amountPaise, frequency, anchorDay } = req.payment;

  await prisma.$transaction(async (tx) => {
    // Only one of two equal requests finds the old date here.
    const { count } = await tx.recurringPayment.updateMany({
      where: { id, active: true, nextDate: toDate(dueDate) },
      data: { nextDate: toDate(nextOccurrence(dueDate, frequency, anchorDay)) },
    });
    if (count === 0) throw new HttpError(409, 'This payment is already marked as paid');

    if (addTransaction) {
      // skipDuplicates and the fingerprint are a second guard for one due date.
      await tx.transaction.createMany({
        data: {
          userId: req.userId,
          date: toDate(dueDate),
          description: name,
          amountPaise,
          type: 'DEBIT',
          category,
          categorySource: 'USER',
          fingerprint: `recurring:${id}:${dueDate}`,
        },
        skipDuplicates: true,
      });
    }
  });
  res.status(204).end();
});

module.exports = router;
