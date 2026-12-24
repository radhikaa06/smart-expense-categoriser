// Small line icons, drawn on a 24 x 24 grid. They sit next to a text label,
// so screen readers skip them.
const PATHS = {
  // Categories
  Food: 'M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21v-7M17 14c-2 0-2.5-2-2.5-5S15.5 3 17 3z',
  Groceries: 'M4 9h16l-1.5 11h-13zM8 9l3-6M16 9l-3-6M9.5 13v3M14.5 13v3',
  Transport: 'M5 17V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v10zM5 12h14M7 17v3M17 17v3M8.5 14.5h.01M15.5 14.5h.01',
  Shopping: 'M5 8h14l1 13H4zM8.5 11V7a3.5 3.5 0 0 1 7 0v4',
  'Bills & Recharge': 'M13 2 5 14h6l-1 8 9-12h-6z',
  Health: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
  Entertainment: 'M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14 7v10',
  Transfers: 'M4 8h15l-4-4M20 16H5l4 4',
  Cash: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 12h.01M17.5 12h.01',
  Income: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  Other: 'M3 4h8l10 10-7 7L3 11zM7.5 8.5h.01',
  // Menu and actions
  dashboard: 'M4 20v-7M10 20V5M16 20v-10M21 20H3',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  transactions: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  budgets: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01',
  file: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6',
};

export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.Other} />
    </svg>
  );
}

// A category icon on a soft round background.
export function CategoryIcon({ category }) {
  return (
    <span className="category-icon">
      <Icon name={category} />
    </span>
  );
}
