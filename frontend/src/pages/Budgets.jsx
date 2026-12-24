import { useState } from 'react';
import { api } from '../api.js';
import BudgetMeter from '../components/BudgetMeter.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { formatMonth, inputToPaise } from '../format.js';
import { useLoad } from '../useLoad.js';

export default function Budgets({ month, months, onMonthChange, categories }) {
  const { data, error, loading, reload } = useLoad(`/reports/summary?month=${month}`);
  const spendingCategories = categories.filter((category) => category !== 'Income');
  const [category, setCategory] = useState(spendingCategories[0]);
  const [amount, setAmount] = useState('');
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true);
    setFormError(null);
    try {
      await action();
      setAmount('');
      reload();
    } catch (failure) {
      setFormError(failure.message);
    }
    setBusy(false);
  }

  function submit(event) {
    event.preventDefault();
    const limitPaise = inputToPaise(amount);
    if (limitPaise === null) {
      setFormError('Enter an amount in rupees, for example 5000');
      return;
    }
    run(() => api.put('/budgets', { month, category, limitPaise }));
  }

  return (
    <>
      <div className="page-head">
        <h1>Budgets</h1>
        <MonthPicker month={month} months={months} onChange={onMonthChange} />
      </div>

      <form className="card form-grid" onSubmit={submit}>
        <h2>Set a budget for {formatMonth(month)}</h2>
        <label>
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {spendingCategories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Monthly limit (₹)</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </label>
        <FormError message={formError} />
        <div className="actions wide">
          <button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save budget'}
          </button>
          <span className="muted">Saving the same category again changes its limit.</span>
        </div>
      </form>

      {loading && <Loading />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.budgets.length === 0 && (
        <EmptyState title="No budgets yet">
          Choose a category and a limit above to start tracking it.
        </EmptyState>
      )}

      {data?.budgets.length > 0 && (
        <section className="card">
          <ul className="budgets">
            {data.budgets.map((budget) => (
              <BudgetMeter key={budget.id} budget={budget}>
                <button
                  type="button"
                  className="link"
                  aria-label={`Remove ${budget.category} budget`}
                  disabled={busy}
                  onClick={() => run(() => api.delete(`/budgets/${budget.id}`))}
                >
                  Remove
                </button>
              </BudgetMeter>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
