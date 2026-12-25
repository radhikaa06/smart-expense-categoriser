import { useApp } from '../AppContext.js';

// Saved names never start with a space, so this cannot be a real category.
const NEW = ' new';

/**
 * The list of categories, with "New category" at the end. A new category is
 * chosen right after it was saved.
 *
 * @param {(name: string) => void} onChange
 * @param {string[]} [names] - only these, instead of all categories
 * @param {boolean} [income] - also offer Income
 * @param {ReactNode} [children] - options in front of the categories
 */
export default function CategorySelect({ value, onChange, names, income = false, children, ...rest }) {
  const { categories, openCategory } = useApp();
  const listed = (names ?? categories).filter((name) => income || name !== 'Income' || name === value);
  // A category that was made a moment ago may not be in the list yet.
  const missing = value && !names && !listed.includes(value);

  return (
    <select
      value={value}
      onChange={({ target }) => (target.value === NEW ? openCategory({ onSaved: onChange }) : onChange(target.value))}
      {...rest}
    >
      {children}
      {(missing ? [value, ...listed] : listed).map((name) => (
        <option key={name}>{name}</option>
      ))}
      <option value={NEW}>+ New category…</option>
    </select>
  );
}
