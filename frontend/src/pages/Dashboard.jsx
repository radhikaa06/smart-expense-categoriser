import { Link } from 'react-router-dom';
import BudgetMeter from '../components/BudgetMeter.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import SpendingBars from '../components/SpendingBars.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { formatMonth, formatPaise } from '../format.js';
import { useLoad } from '../useLoad.js';

export default function Dashboard({ month, months, onMonthChange }) {
  const { data, error, loading, reload } = useLoad(`/reports/summary?month=${month}`);
  const net = data ? data.receivedPaise - data.spentPaise : 0;
  // Only useful while less went out than came in.
  const usedPercent = net >= 0 && data?.receivedPaise > 0
    ? Math.round((data.spentPaise / data.receivedPaise) * 100)
    : null;

  return (
    <>
      <div className="page-head">
        <h1>Dashboard</h1>
        <MonthPicker month={month} months={months} onChange={onMonthChange} />
      </div>

      {loading && <Loading />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.transactionCount === 0 && (
        <EmptyState
          title={`No transactions in ${formatMonth(month)}`}
          linkTo="/upload"
          linkText="Upload statement"
        >
          Upload a bank statement to see your spending here.
        </EmptyState>
      )}

      {data?.transactionCount > 0 && (
        <>
          <section className="summary" aria-label={`Summary for ${formatMonth(month)}`}>
            <dl>
              <div className="summary-main">
                <dt>Spent in {formatMonth(month)}</dt>
                <dd>{formatPaise(data.spentPaise)}</dd>
              </div>
              <div>
                <dt>Received</dt>
                <dd>{formatPaise(data.receivedPaise)}</dd>
              </div>
              <div>
                <dt>{net < 0 ? 'Spent more than received' : 'Left over'}</dt>
                <dd>{formatPaise(Math.abs(net))}</dd>
              </div>
            </dl>
            {usedPercent !== null && (
              <div className="summary-used">
                <div className="summary-meter" aria-hidden="true">
                  <span style={{ width: `${usedPercent}%` }} />
                </div>
                <p>You spent {usedPercent}% of the money you received.</p>
              </div>
            )}
          </section>

          <section className="card">
            <h2>Spending by category</h2>
            {data.spendingByCategory.length > 0 ? (
              <SpendingBars items={data.spendingByCategory} total={data.spentPaise} />
            ) : (
              <p className="muted">No money went out this month.</p>
            )}
          </section>

          <section className="card">
            <div className="section-head">
              <h2>Budgets</h2>
              <Link to="/budgets">{data.budgets.length > 0 ? 'Change budgets' : 'Set a budget'}</Link>
            </div>
            {data.budgets.length > 0 ? (
              <ul className="budgets">
                {data.budgets.map((budget) => (
                  <BudgetMeter key={budget.id} budget={budget} />
                ))}
              </ul>
            ) : (
              <p className="muted">No budgets for {formatMonth(month)} yet.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
