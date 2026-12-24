const express = require('express');
const prisma = require('../prisma');
const requireAuth = require('../middleware/auth');
const { goalSchema, contributionSchema, idSchema } = require('../schemas');
const { HttpError } = require('../errors');
const { toDate, todayInIndia } = require('../dates');
const { loadGoals } = require('../services/userData');

const router = express.Router();

router.use(requireAuth);

// Loads the goal named in the URL, or answers 404 (also for another user's goal).
router.param('id', async (req, res, next, value) => {
  const id = idSchema.safeParse(value);
  const goal = id.success
    ? await prisma.savingsGoal.findFirst({ where: { id: id.data, userId: req.userId } })
    : null;
  if (!goal) throw new HttpError(404, 'Goal not found');
  req.goal = goal;
  next();
});

const toData = (input) => ({ ...input, targetDate: input.targetDate && toDate(input.targetDate) });

router.get('/', async (req, res) => {
  res.json(await loadGoals(req.userId, todayInIndia()));
});

router.post('/', async (req, res) => {
  const input = goalSchema.parse(req.body);
  const goal = await prisma.savingsGoal.create({ data: { ...toData(input), userId: req.userId } });
  res.status(201).json(goal);
});

router.put('/:id', async (req, res) => {
  const input = goalSchema.parse(req.body);
  res.json(await prisma.savingsGoal.update({ where: { id: req.goal.id }, data: toData(input) }));
});

router.delete('/:id', async (req, res) => {
  await prisma.savingsGoal.delete({ where: { id: req.goal.id } });
  res.status(204).end();
});

router.post('/:id/contributions', async (req, res) => {
  const { amountPaise, date } = contributionSchema.parse(req.body);
  if (date > todayInIndia()) throw new HttpError(400, 'The date cannot be in the future');
  const contribution = await prisma.goalContribution.create({
    data: { goalId: req.goal.id, amountPaise, date: toDate(date) },
  });
  res.status(201).json(contribution);
});

router.delete('/:id/contributions/:contributionId', async (req, res) => {
  const id = idSchema.safeParse(req.params.contributionId);
  const { count } = id.success
    ? await prisma.goalContribution.deleteMany({ where: { id: id.data, goalId: req.goal.id } })
    : { count: 0 };
  if (count === 0) throw new HttpError(404, 'Contribution not found');
  res.status(204).end();
});

module.exports = router;
