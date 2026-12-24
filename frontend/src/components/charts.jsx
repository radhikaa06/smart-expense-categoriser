import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPaise, formatRupees, formatShort, plural } from '../format.js';
import CategoryIcon from './CategoryIcon.jsx';

// One colour per meaning, the same on every page.
export const INCOME = { key: 'incomePaise', name: 'Income', color: 'var(--income)' };
export const EXPENSE = { key: 'expensePaise', name: 'Expenses', color: 'var(--expense)' };
export const SAVINGS = { key: 'savingsPaise', name: 'Savings', color: 'var(--savings)' };

const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const MANY_POINTS = 31;
const AXIS = { fill: 'var(--muted)' };

function ChartTooltip({ active, payload, label, title }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{title(payload[0].payload, label)}</strong>
      {payload.map((entry) => (
        <span key={entry.dataKey}>
          <i style={{ background: entry.stroke ?? entry.fill }} />
          {entry.name}
          <b>{formatPaise(entry.value)}</b>
        </span>
      ))}
    </div>
  );
}

/**
 * Bars for up to a month of points, a filled line for more.
 *
 * @param {object[]} data - one object per point
 * @param {{ key: string, name: string, color: string }[]} lines
 * @param {(point: object) => string} label - text on the axis
 * @param {(point: object) => string} [title] - text in the tooltip
 * @param {string} summary - what the chart shows, for screen readers
 */
export function MoneyChart({ data, lines, label, title = label, summary }) {
  const points = data.map((point) => ({ ...point, axis: label(point) }));
  const negative = points.some((point) => lines.some(({ key }) => point[key] < 0));
  const bars = points.length <= MANY_POINTS;
  const Chart = bars ? BarChart : AreaChart;

  return (
    <>
      <div className="chart" role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="axis" tickLine={false} axisLine={false} minTickGap={16} tickMargin={8} tick={AXIS} />
            <YAxis tickFormatter={formatShort} tickLine={false} axisLine={false} width={58} tick={AXIS} />
            <Tooltip
              content={<ChartTooltip title={title} />}
              cursor={bars ? { fill: 'var(--hover)' } : { stroke: 'var(--muted)' }}
            />
            {lines.length > 1 && <Legend iconType="circle" iconSize={8} itemSorter={null} />}
            {negative && <ReferenceLine y={0} stroke="var(--field-line)" />}
            {lines.map(({ key, name, color }) =>
              bars ? (
                <Bar key={key} dataKey={key} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={animate} animationDuration={500} />
              ) : (
                <Area key={key} dataKey={key} name={name} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.1} isAnimationActive={animate} animationDuration={500} />
              )
            )}
          </Chart>
        </ResponsiveContainer>
      </div>
      <details className="chart-table">
        <summary>Show as table</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th>Period</th>
                {lines.map(({ key, name }) => (
                  <th key={key}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={index}>
                  <td>{title(point)}</td>
                  {lines.map(({ key }) => (
                    <td key={key}>{formatRupees(point[key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

// Horizontal bars, longest first. One colour, because the length shows the
// amount and the name beside each bar says which category it is.
export function CategoryBars({ items }) {
  if (items.length === 0) return <p className="muted">No money went out in this period.</p>;
  const largest = items[0].spentPaise;
  return (
    <ul className="category-bars">
      {items.map(({ category, spentPaise, count, percent }) => (
        <li key={category}>
          <CategoryIcon category={category} />
          <div>
            <p>
              <strong>{category}</strong>
              <b>{formatRupees(spentPaise)}</b>
            </p>
            <div className="category-track">
              <span style={{ width: `${(spentPaise / largest) * 100}%` }} />
            </div>
            <p className="muted small-text">
              <span>{plural(count, 'transaction')}</span>
              <span>{percent < 1 ? 'under 1' : percent}%</span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
