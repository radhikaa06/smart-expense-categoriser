import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../AppContext.js';
import { formatMonth } from '../format.js';

export default function MonthPicker() {
  const { month, months, setMonth } = useApp();
  // `months` is newest first.
  const index = months.indexOf(month);

  return (
    <div className="month-picker">
      <button
        type="button"
        className="icon-button"
        aria-label="Older month"
        disabled={index === months.length - 1}
        onClick={() => setMonth(months[index + 1])}
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <select aria-label="Month" value={month} onChange={(event) => setMonth(event.target.value)}>
        {months.map((value) => (
          <option key={value} value={value}>
            {formatMonth(value)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="icon-button"
        aria-label="Newer month"
        disabled={index <= 0}
        onClick={() => setMonth(months[index - 1])}
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
