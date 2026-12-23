const express = require('express');
const { ZodError } = require('zod');
const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const transactionsRouter = require('./routes/transactions');

const app = express();

app.use(express.json());
app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/transactions', transactionsRouter);

// One place for all errors. Express 5 also sends async errors here.
app.use((error, req, res, next) => {
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({ error: 'Invalid input', details });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;
