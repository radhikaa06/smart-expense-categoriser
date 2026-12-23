const { PrismaClient } = require('@prisma/client');

// One shared client, so the app does not open a new connection pool per file.
const prisma = new PrismaClient();

module.exports = prisma;
