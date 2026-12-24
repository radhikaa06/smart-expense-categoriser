import { formatPaise } from '../format.js';
import { CategoryIcon } from './Icon.jsx';

// Under 80% is fine, 80% to 100% is a warning, above 100% is over budget.
function getStatus({ spentPaise, limitPaise }) {
  const left = limitPaise - spentPaise;
  if (left < 0) return { level: 'over', text: `✕ Over by ${formatPaise(-left)}` };
  if (spentPaise >= limitPaise * 0.8) {
    return { level: 'near', text: `! Only ${formatPaise(left)} left` };
  }
  return { level: 'ok', text: `${formatPaise(left)} left` };
}

export default function BudgetMeter({ budget, children }) {
  const status = getStatus(budget);
  const percent = Math.min(100, (budget.spentPaise / budget.limitPaise) * 100);

  return (
    <li className="budget">
      <div className="budget-head">
        <span className="with-icon">
          <CategoryIcon category={budget.category} />
          <strong>{budget.category}</strong>
        </span>
        <span className={`budget-status ${status.level}`}>{status.text}</span>
      </div>
      <div className={`meter ${status.level}`} aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="budget-foot">
        <span className="muted">
          {formatPaise(budget.spentPaise)} of {formatPaise(budget.limitPaise)}
        </span>
        {children}
      </div>
    </li>
  );
}
