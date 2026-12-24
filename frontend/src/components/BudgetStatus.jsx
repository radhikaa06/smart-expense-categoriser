import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { formatRupees } from '../format.js';

// The backend sends the highest alert reached: 50, 80, 100 or null.
export const budgetTone = ({ alert }) => ({ 100: 'over', 80: 'near', 50: 'half' })[alert] ?? 'ok';

const ICONS = { over: CircleAlert, near: TriangleAlert, half: Info, ok: CircleCheck };

function message({ alert, limitPaise, spentPaise, remainingPaise }) {
  if (remainingPaise < 0) return `Over budget by ${formatRupees(-remainingPaise)}. Try to pause spending here.`;
  if (alert === 100) return 'The budget is fully used. Any new spending goes over it.';
  if (alert === 80) return `Almost used. Only ${formatRupees(remainingPaise)} is left for this month.`;
  if (alert === 50) return `More than half is used. ${formatRupees(remainingPaise)} is left.`;
  return spentPaise === 0
    ? `Nothing spent yet. ${formatRupees(limitPaise)} is available.`
    : `On track. ${formatRupees(remainingPaise)} is left.`;
}

export default function BudgetStatus({ budget }) {
  const tone = budgetTone(budget);
  const Icon = ICONS[tone];
  return (
    <p className={`status ${tone}`}>
      <Icon aria-hidden="true" /> {message(budget)}
    </p>
  );
}
