import { PiggyBank, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../AppContext.js';
import CategoryIcon from '../components/CategoryIcon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { ErrorState, Loading } from '../components/States.jsx';
import { formatLongDay, formatPaise, formatRupees, formatShort } from '../format.js';
import { useLoad } from '../useLoad.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// The same facts as the coloured marks, as words for screen readers.
function describe(day) {
  const parts = [formatLongDay(day.date)];
  if (day.expensePaise > 0) parts.push(`spent ${formatRupees(day.expensePaise)}`);
  if (day.incomePaise > 0) parts.push(`received ${formatRupees(day.incomePaise)}`);
  if (day.payments.length > 0) parts.push(`${day.payments.length} payments due`);
  if (day.savings.length > 0) parts.push('money saved for a goal');
  return parts.join(', ');
}

function DayPanel({ day }) {
  const { openTransaction } = useApp();
  const { data, error, loading, reload } = useLoad(`/transactions?from=${day.date}&to=${day.date}`);
  const nothing = data?.length === 0 && day.payments.length === 0 && day.savings.length === 0;
  return (
    <section className="card day-panel" aria-live="polite">
      <div className="card-head">
        <h2>{formatLongDay(day.date)}</h2>
        <button type="button" className="small secondary" onClick={() => openTransaction({ date: day.date })}>
          <Plus aria-hidden="true" /> Add
        </button>
      </div>
      {loading && <Loading cards={1} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {nothing && <p className="muted">Nothing happened on this day.</p>}
      <ul className="rows">
        {day.payments.map((item) => (
          <li key={`payment-${item.id}`}>
            <span className="tile" aria-hidden="true">
              <Repeat />
            </span>
            <div className="row-text">
              <strong>{item.name}</strong>
              <span className="muted">Recurring payment, not marked as paid</span>
            </div>
            <b className="amount">{formatRupees(item.amountPaise)}</b>
          </li>
        ))}
        {day.savings.map((item) => (
          <li key={`saving-${item.id}`}>
            <span className="tile" aria-hidden="true">
              <PiggyBank />
            </span>
            <div className="row-text">
              <strong>{item.goal}</strong>
              <span className="muted">Saved for this goal</span>
            </div>
            <b className="amount">{formatRupees(item.amountPaise)}</b>
          </li>
        ))}
        {data?.map((item) => (
          <li key={item.id}>
            <CategoryIcon category={item.category ?? 'Other'} />
            <div className="row-text">
              <strong>{item.description}</strong>
              <span className="muted">{item.category ?? 'Other'}</span>
            </div>
            <b className={item.type === 'CREDIT' ? 'amount credit' : 'amount'}>
              {item.type === 'CREDIT' ? '+' : '−'}
              {formatPaise(item.amountPaise)}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Calendar() {
  const { month } = useApp();
  const { data, error, loading, refreshing, reload } = useLoad(`/insights/calendar?month=${month}`);
  const [chosen, setChosen] = useState(null);

  // The chosen day, or today, or the last day with money movement.
  const day =
    data &&
    (data.days.find((item) => item.date === chosen) ??
      data.days.find((item) => item.date === data.today) ??
      data.days.findLast((item) => item.expensePaise || item.incomePaise) ??
      data.days[0]);
  // Empty places before the 1st, because a week starts on Monday.
  const offset = data ? (new Date(data.days[0].date).getUTCDay() + 6) % 7 : 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Calendar</h1>
          <p className="muted">Click a date to see what happened</p>
        </div>
        <MonthPicker />
      </div>
      {loading && <Loading />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && (
        <div className={refreshing ? 'refreshing' : undefined}>
          <dl className="stats four-stats">
            <div className="stat">
              <dt><i className="dot income" /> Income</dt>
              <dd>{formatRupees(data.incomePaise)}</dd>
            </div>
            <div className="stat">
              <dt><i className="dot expense" /> Expenses</dt>
              <dd>{formatRupees(data.expensePaise)}</dd>
            </div>
            <div className="stat">
              <dt><Repeat aria-hidden="true" /> Payments due</dt>
              <dd>{formatRupees(data.duePaise)}</dd>
            </div>
            <div className="stat">
              <dt><PiggyBank aria-hidden="true" /> Saved for goals</dt>
              <dd>{formatRupees(data.savedToGoalsPaise)}</dd>
            </div>
          </dl>
          <div className="calendar-layout">
            <section className="card calendar">
              <div className="weekday-names" aria-hidden="true">
                {WEEKDAYS.map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </div>
              <div className="days">
                {data.days.map((item, index) => (
                  <button
                    key={item.date}
                    type="button"
                    className={item.date === data.today ? 'day today' : 'day'}
                    style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                    aria-label={describe(item)}
                    aria-pressed={item.date === day.date}
                    onClick={() => setChosen(item.date)}
                  >
                    <span className="day-number">{Number(item.date.slice(8))}</span>
                    {item.incomePaise > 0 && <span className="mark income">+{formatShort(item.incomePaise)}</span>}
                    {item.expensePaise > 0 && <span className="mark expense">−{formatShort(item.expensePaise)}</span>}
                    <span className="day-icons">
                      {item.payments.length > 0 && <Repeat />}
                      {item.savings.length > 0 && <PiggyBank />}
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <DayPanel key={day.date} day={day} />
          </div>
        </div>
      )}
    </>
  );
}
