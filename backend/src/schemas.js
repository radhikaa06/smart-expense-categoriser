const { z } = require('zod');
const { plainWords } = require('./plainWords');

// Saved in the category column of a budget that covers every category.
const TOTAL_BUDGET = 'Total';

// bcrypt only reads the first 72 bytes of a password.
const password = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Password is too long');

const email = z.string().trim().toLowerCase().pipe(z.email());

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  password,
});

const loginSchema = z.object({
  email,
  password: z.string().min(1),
});

// "2026-12"
const monthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Month must look like 2026-12');

const paise = z.number().int().positive().max(2147483647);

// Empty text is saved as null.
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((text) => text || null)
    .optional();

// Each user has their own list, so the routes check that the name is in it.
const categoryName = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((text) => text.replace(/\s+/g, ' '));

const transactionSchema = z.object({
  date: z.iso.date(),
  description: z.string().trim().min(1).max(255),
  // Money is integer paise. The upper limit is what a database Int can hold.
  amountPaise: z.number().int().positive().max(2147483647),
  type: z.enum(['DEBIT', 'CREDIT']),
  category: categoryName.nullable().default(null),
  // Left out means "do not change", so a quick category change keeps the notes.
  merchant: optionalText(100),
  notes: optionalText(500),
  tags: z
    .array(z.string().trim().toLowerCase().min(1).max(30))
    .max(10)
    .transform((tags) => [...new Set(tags)])
    .optional(),
});

// Filters of the transaction list. All are optional.
const transactionQuerySchema = z.object({
  month: monthSchema.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  category: categoryName.optional(),
  type: z.enum(['DEBIT', 'CREDIT']).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest', 'highest', 'lowest']).default('newest'),
});

const idSchema = z.coerce.number().int().positive().max(2147483647);

const spendingCategory = categoryName.refine((name) => name !== 'Income', 'Income is not spending');

const categorySchema = z.object({
  name: categoryName,
  // "Gym" with the words "cult fit" and "gym". One letter would match too much.
  words: z
    .array(z.string().max(40).transform(plainWords).pipe(z.string().min(2, 'A word needs at least 2 letters')))
    .max(20)
    .transform((words) => [...new Set(words)])
    .default([]),
});

// Where the payments of a deleted category go.
const moveSchema = z.object({ moveTo: spendingCategory.default('Other') });

const budgetSchema = z.object({
  month: monthSchema,
  // A budget limits spending, so Income is not allowed here.
  // TOTAL_BUDGET is the limit for the whole month.
  category: spendingCategory,
  limitPaise: paise,
});

const goalSchema = z.object({
  name: z.string().trim().min(1).max(100),
  targetPaise: paise,
  targetDate: z.iso.date().nullable().default(null),
});

const contributionSchema = z.object({ amountPaise: paise, date: z.iso.date() });

const recurringSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: spendingCategory,
  amountPaise: paise,
  frequency: z.enum(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
  // The limit keeps the list of unpaid dates short.
  nextDate: z.iso.date().refine((date) => date >= '2020-01-01', 'Choose a date after 2020'),
});

// dueDate says which payment the user means, so a double click pays only once.
const paySchema = z.object({ dueDate: z.iso.date(), addTransaction: z.boolean() });

const rangeSchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => from <= to, 'The start date must be before the end date')
  .refine(
    ({ from, to }) => Date.parse(to) - Date.parse(from) <= 3 * 366 * 86400000,
    'Choose a period of up to 3 years'
  );

module.exports = {
  registerSchema,
  loginSchema,
  transactionSchema,
  idSchema,
  monthSchema,
  categorySchema,
  moveSchema,
  budgetSchema,
  goalSchema,
  contributionSchema,
  recurringSchema,
  paySchema,
  rangeSchema,
  transactionQuerySchema,
  TOTAL_BUDGET,
};
