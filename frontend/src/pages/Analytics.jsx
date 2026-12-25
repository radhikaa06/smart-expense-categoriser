import { ChartColumn } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../AppContext.js';
import { CategoryBars, CategoryPie, EXPENSE, INCOME, MoneyChart, SAVINGS } from '../components/charts.jsx';
import Segmented from '../components/Segmented.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { addDays, formatDate, formatDay, formatLongDay, formatRupees, formatShortMonth, plural, today } from '../format.js';
import { useLoad } from '../useLoad.js';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function presets(now) {
  const month = now.slice(0, 7);
  const lastMonthEnd = addDays(`${month}-01`, -1);
  const yearAgo = `${Number(now.slice(0, 4)) - 1}${now.slice(4)}`;
  return {
    month: ['This month', `${month}-01`, now],
    last: ['Last month', `${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd],
    quarter: ['Last 90 days', addDays(now, -89), now],
    year: ['This year', `${now.slice(0, 4)}-01-01`, now],
    twelve: ['Last 12 months', addDays(yearAgo, 1), now],
  };
}

const UNITS = {
  daily: { name: 'Daily', label: (point) => formatDay(point.start), title: (point) => formatLongDay(point.start) },
  weekly: { name: 'Weekly', label: (point) => formatDay(point.start), title: (point) => `Week from ${formatDay(point.start)}` },
  monthly: { name: 'Monthly', label: (point) => formatShortMonth(point.start) },
  yearly: { name: 'Yearly', label: (point) => point.start.slice(0, 4) },
};

function compare(percent, what) {
  if (percent === null) return `No ${what} in the period before to compare with`;
  if (percent === 0) return 'Same as the period before';
  return `${Math.abs(percent)}% ${percent > 0 ? 'more' : 'less'} than the period before`;
}

// Sentences built only from the numbers on this page.
function explain(data) {
  const lines = [];
  if (data.expensePaise > 0) {
    lines.push(`You spent ${formatRupees(data.expensePaise)} in ${plural(data.days, 'day')}, about ${formatRupees(data.averagePerDayPaise)} a day.`);
    const [top] = data.categories;
    lines.push(`${top.category} is the largest category with ${top.percent}% of all spending.`);
    const [peak] = data.highestDays;
    const share = Math.round((peak.expensePaise / data.expensePaise) * 100);
    lines.push(`${formatLongDay(peak.date)} was the most expensive day: ${formatRupees(peak.expensePaise)}, ${share}% of the total.`);
  }
  if (data.savingsRate !== null) {
    lines.push(
      data.savingsRate >= 0
        ? `You kept ${data.savingsRate}% of the money you received.`
        : `You spent ${formatRupees(-data.savingsPaise)} more than you received.`
    );
  }
  return lines;
}

function Report({ data, refreshing }) {
  const { ownCategories } = useApp();
  const [unit, setUnit] = useState('daily');
  const { label, title, name } = UNITS[unit];
  const weekdays = data.weekdays.filter((day) => day.averagePaise > 0);
  const largest = Math.max(...weekdays.map((day) => day.averagePaise));
  const months = data.monthly.map((month, index) => {
    const before = data.monthly[index - 1]?.expensePaise;
    return {
      ...month,
      change: before ? Math.round(((month.expensePaise - before) / before) * 100) : null,
      rate: month.incomePaise > 0 ? Math.round((month.savingsPaise / month.incomePaise) * 100) : null,
    };
  });

  return (
    <div className={refreshing ? 'refreshing' : undefined}>
      <dl className="stats four-stats">
        <div className="stat">
          <dt>Expenses</dt>
          <dd>{formatRupees(data.expensePaise)}</dd>
          <dd className="stat-note">{compare(data.expenseChange, 'spending')}</dd>
        </div>
        <div className="stat">
          <dt>Income</dt>
          <dd>{formatRupees(data.incomePaise)}</dd>
          <dd className="stat-note">{compare(data.incomeChange, 'income')}</dd>
        </div>
        <div className="stat">
          <dt>Savings rate</dt>
          <dd>{data.savingsRate === null ? 'No income' : `${data.savingsRate}%`}</dd>
          <dd className="stat-note">Part of your income that you did not spend</dd>
        </div>
        <div className="stat">
          <dt>Average per day</dt>
          <dd>{formatRupees(data.averagePerDayPaise)}</dd>
          <dd className="stat-note">Expenses divided by {plural(data.days, 'day')}</dd>
        </div>
      </dl>

      <div className="grid">
        <section className="card span-8">
          <div className="card-head">
            <h2>Spending over time</h2>
            <Segmented
              label="Group by"
              options={Object.entries(UNITS).map(([key, value]) => [key, value.name])}
              value={unit}
              onChange={setUnit}
            />
          </div>
          <MoneyChart data={data[unit]} lines={[EXPENSE]} label={label} title={title} summary={`${name} spending`} />
        </section>
        <section className="card span-4">
          <div className="card-head">
            <h2>What this means</h2>
          </div>
          <ul className="explain">
            {explain(data).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className="card span-6">
          <div className="card-head">
            <h2>Income vs expenses</h2>
          </div>
          <MoneyChart data={data.monthly} lines={[INCOME, EXPENSE]} label={UNITS.monthly.label} summary="Income and expenses per month" />
        </section>
        <section className="card span-6">
          <div className="card-head">
            <h2>Savings</h2>
          </div>
          <MoneyChart data={data.monthly} lines={[SAVINGS]} label={UNITS.monthly.label} summary="Income minus expenses per month" />
        </section>

        <div className="span-6 stack">
          <section className="card">
            <div className="card-head">
              <h2>Where your money went</h2>
            </div>
            <CategoryPie items={data.categories} own={ownCategories} />
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Highest spending days</h2>
            </div>
            {data.highestDays.length > 0 ? (
              <ol className="ranking">
                {data.highestDays.map((day) => (
                  <li key={day.date}>
                    <span>{formatDate(day.date)}</span>
                    <b>{formatRupees(day.expensePaise)}</b>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">No money went out in this period.</p>
            )}
          </section>
          {weekdays.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>Average by weekday</h2>
              </div>
              <ul className="weekdays">
                {data.weekdays.map((day) => (
                  <li key={day.index}>
                    <span>{WEEKDAYS[day.index]}</span>
                    <span className="category-track">
                      <span style={{ width: `${(day.averagePaise / largest) * 100}%` }} />
                    </span>
                    <b>{formatRupees(day.averagePaise)}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <section className="card span-6">
          <div className="card-head">
            <h2>Spending by category</h2>
          </div>
          <CategoryBars items={data.categories} />
        </section>

        <section className="card span-12">
          <div className="card-head">
            <h2>Month over month</h2>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Income</th>
                  <th>Expenses</th>
                  <th>Change in expenses</th>
                  <th>Savings rate</th>
                </tr>
              </thead>
              <tbody>
                {[...months].reverse().map((month) => (
                  <tr key={month.start}>
                    <td>{formatShortMonth(month.start)}</td>
                    <td>{formatRupees(month.incomePaise)}</td>
                    <td>{formatRupees(month.expensePaise)}</td>
                    <td>{month.change === null ? 'No data before' : `${month.change > 0 ? '+' : ''}${month.change}%`}</td>
                    <td>{month.rate === null ? 'No income' : `${month.rate}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small-text">The first and the last month only include days inside the chosen period.</p>
        </section>
      </div>
    </div>
  );
}

export default function Analytics() {
  const ranges = presets(today());
  const [preset, setPreset] = useState('quarter');
  const [range, setRange] = useState(ranges.quarter.slice(1));
  const [from, to] = range;
  const { data, error, loading, refreshing, reload } = useLoad(`/insights/analytics?from=${from}&to=${to}`);

  function choose(key) {
    setPreset(key);
    if (key !== 'custom') setRange(ranges[key].slice(1));
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Analytics</h1>
          <p className="muted">
            {formatDate(from)} to {formatDate(to)}
          </p>
        </div>
        <div className="date-range">
          <label>
            <span>Period</span>
            <select value={preset} onChange={(event) => choose(event.target.value)}>
              {Object.entries(ranges).map(([key, [name]]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
              <option value="custom">Choose dates</option>
            </select>
          </label>
          {preset === 'custom' && (
            <>
              <label>
                <span>From</span>
                <input type="date" value={from} max={to} onChange={(event) => event.target.value && setRange([event.target.value, to])} />
              </label>
              <label>
                <span>To</span>
                <input type="date" value={to} min={from} onChange={(event) => event.target.value && setRange([from, event.target.value])} />
              </label>
            </>
          )}
        </div>
      </div>
      {loading && <Loading />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data?.count === 0 && (
        <EmptyState icon={ChartColumn} title="No transactions in this period" text="Choose a longer period to see your analysis." />
      )}
      {data?.count > 0 && <Report data={data} refreshing={refreshing} />}
    </>
  );
}
