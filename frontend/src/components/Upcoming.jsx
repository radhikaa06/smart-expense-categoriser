import { daysUntil, formatDay, formatRupees } from '../format.js';
import CategoryIcon from './CategoryIcon.jsx';

function when(date, today) {
  const days = daysUntil(date, today);
  if (days < 0) return `Was due on ${formatDay(date)}`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days, ${formatDay(date)}`;
}

// Payments that come next. `action` draws the button of one row.
export default function Upcoming({ items, today, action }) {
  return (
    <ul className="rows">
      {items.map((item) => (
        <li key={`${item.id}-${item.date}`}>
          <CategoryIcon category={item.category} />
          <div className="row-text">
            <strong>{item.name}</strong>
            <span className={item.date < today ? 'late' : 'muted'}>{when(item.date, today)}</span>
          </div>
          <b className="amount">{formatRupees(item.amountPaise)}</b>
          {action?.(item)}
        </li>
      ))}
    </ul>
  );
}
