import { formatPaise } from '../format.js';
import { CategoryIcon } from './Icon.jsx';

// Horizontal bars, longest first. One colour, because the length shows the
// amount and the name beside each bar says which category it is.
export default function SpendingBars({ items, total }) {
  const largest = items[0].spentPaise;

  return (
    <ul className="bars">
      {items.map((item) => {
        const share = Math.round((item.spentPaise / total) * 100);
        const percent = share < 1 ? 'under 1%' : `${share}%`;
        const detail = `${item.category}: ${percent} of spending, ${item.count} ${
          item.count === 1 ? 'transaction' : 'transactions'
        }`;
        return (
          <li key={item.category} tabIndex={0}>
            <span className="bar-name with-icon">
              <CategoryIcon category={item.category} />
              {item.category}
            </span>
            <span className="bar-track">
              <span
                className="bar-fill"
                style={{ width: `${(item.spentPaise / largest) * 100}%` }}
              />
            </span>
            <span className="bar-value">
              <strong>{formatPaise(item.spentPaise)}</strong>
              <span className="bar-share">{share < 1 ? '<1' : share}%</span>
            </span>
            <span className="bar-detail">{detail}</span>
          </li>
        );
      })}
    </ul>
  );
}
