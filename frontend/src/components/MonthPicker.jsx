import { formatMonth } from '../format.js';

export default function MonthPicker({ month, months, onChange }) {
  return (
    <label className="inline-field">
      <span>Month</span>
      <select value={month} onChange={(event) => onChange(event.target.value)}>
        {months.map((value) => (
          <option key={value} value={value}>
            {formatMonth(value)}
          </option>
        ))}
      </select>
    </label>
  );
}
