const { z } = require('zod');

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

const transactionSchema = z.object({
  date: z.iso.date(),
  description: z.string().trim().min(1).max(255),
  // Money is integer paise. The upper limit is what a database Int can hold.
  amountPaise: z.number().int().positive().max(2147483647),
  type: z.enum(['DEBIT', 'CREDIT']),
  category: z.string().trim().min(1).max(50).nullable().default(null),
});

const idSchema = z.coerce.number().int().positive().max(2147483647);

module.exports = { registerSchema, loginSchema, transactionSchema, idSchema };
