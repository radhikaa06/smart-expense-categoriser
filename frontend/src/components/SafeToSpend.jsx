import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatRupees, plural } from '../format.js';

export default function SafeToSpend({ safe }) {
  return (
    <section className="card span-6 safe">
      <div className="card-head">
        <h2>Safe to spend per day</h2>
      </div>
      {safe ? (
        <>
          <p className="safe-amount">
            {formatRupees(safe.perDayPaise)}
            <span className="muted"> a day for {plural(safe.daysLeft, 'day')}</span>
          </p>
          <dl className="sum">
            <div>
              <dt>Left in the monthly budget</dt>
              <dd>{formatRupees(safe.remainingPaise)}</dd>
            </div>
            <div>
              <dt>Recurring payments still due this month</dt>
              <dd>− {formatRupees(safe.duePaise)}</dd>
            </div>
            <div>
              <dt>Still to save for your goals this month</dt>
              <dd>− {formatRupees(safe.goalsPaise)}</dd>
            </div>
            <div className="sum-total">
              <dt>Free to spend</dt>
              <dd>{formatRupees(safe.availablePaise)}</dd>
            </div>
          </dl>
          {safe.availablePaise <= 0 && (
            <p className="status over">
              <Info aria-hidden="true" /> Your payments and goals already need more than the budget has left.
            </p>
          )}
          <p className="muted small-text">
            This is a budgeting estimate from the data in this app. It does not guarantee that you can afford a purchase.
          </p>
        </>
      ) : (
        <div className="mini-empty">
          <p className="muted">
            This divides what is left in your monthly budget by the days left, after your recurring payments and savings
            goals. It needs a monthly budget first.
          </p>
          <Link className="button secondary" to="/budgets">
            Set a monthly budget
          </Link>
        </div>
      )}
    </section>
  );
}
