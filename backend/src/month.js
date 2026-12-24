// Turns "2026-12" into a Prisma date filter: from 1 Dec up to, but not
// including, 1 Jan. Date.UTC moves month 13 into the next year by itself.
function monthRange(month) {
  const [year, number] = month.split('-').map(Number);
  return {
    gte: new Date(Date.UTC(year, number - 1, 1)),
    lt: new Date(Date.UTC(year, number, 1)),
  };
}

module.exports = { monthRange };
