const express = require('express');
const multer = require('multer');
const { ZodError } = require('zod');
const { HttpError } = require('./errors');
const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const transactionsRouter = require('./routes/transactions');
const categoriesRouter = require('./routes/categories');
const budgetsRouter = require('./routes/budgets');
const reportsRouter = require('./routes/reports');
const goalsRouter = require('./routes/goals');
const recurringRouter = require('./routes/recurring');
const insightsRouter = require('./routes/insights');

const app = express();

app.use(express.json());
app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/transactions', transactionsRouter);
app.use('/categories', categoriesRouter);
app.use('/budgets', budgetsRouter);
app.use('/reports', reportsRouter);
app.use('/goals', goalsRouter);
app.use('/recurring', recurringRouter);
app.use('/insights', insightsRouter);

// One place for all errors. Express 5 also sends async errors here.
app.use((error, req, res, next) => {
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({ error: 'Invalid input', details });
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message, code: error.code });
  }
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is larger than 4 MB' });
    }
    return res.status(400).json({ error: 'Upload one statement in the "file" field' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;
