const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../prisma');
const { registerSchema, loginSchema } = require('../schemas');

const router = express.Router();

router.post('/register', async (req, res) => {
  const input = registerSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 10);

  try {
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: { id: true, name: true, email: true },
    });
    res.status(201).json(user);
  } catch (error) {
    // P2002 is Prisma's code for a broken unique rule (email already used).
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email is already registered' });
    }
    throw error;
  }
});

router.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const matches = user && (await bcrypt.compare(input.password, user.passwordHash));

  // Same message for both cases, so nobody can discover which emails exist.
  if (!matches) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  const token = jwt.sign({ sub: String(user.id) }, process.env.JWT_SECRET, {
    expiresIn: '1d',
  });
  res.json({ token });
});

module.exports = router;
