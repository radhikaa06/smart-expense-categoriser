import { useState } from 'react';
import { api } from '../api.js';
import { CategoryIcon } from '../components/Icon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import TransactionForm from '../components/TransactionForm.jsx';
import { formatDate, formatMonth, formatPaise } from '../format.js';
import { useLoad } from '../useLoad.js';

// Neither the model nor the rules were sure about these. The backend decides.
const needsReview = (item) => item.needsReview;

function Row({ item, categories, onEdit, onChanged, onError }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true);
    onError(null);
    try {
      await action();
      onChanged();
    } catch (failure) {
      onError(failure.message);
    }
    setBusy(false);
  }

  // Saving a category, even the same one, tells the backend the user is sure.
  const saveCategory = (category) =>
    run(() =>
      api.put(`/transactions/${item.id}`, {
        date: item.date.slice(0, 10),
        description: item.description,
        amountPaise: item.amountPaise,
        type: item.type,
        category,
      })
    );

  return (
    <tr className={needsReview(item) ? 'unsure' : undefined}>
      <td className="cell-date">{formatDate(item.date)}</td>
      <td className="cell-description">
        <span className="with-icon">
          <CategoryIcon category={item.category ?? 'Other'} />
          {item.description}
        </span>
      </td>
      <td className="cell-category">
        <select
          aria-label={`Category for ${item.description}`}
          value={item.category ?? 'Other'}
          onChange={(event) => saveCategory(event.target.value)}
          disabled={busy}
        >
          {categories.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
        {needsReview(item) && (
          <div className="review-note">
            <span className="tag">Not sure</span>
            <button
              type="button"
              className="link"
              disabled={busy}
              aria-label={`Keep ${item.category ?? 'Other'} for ${item.description}`}
              onClick={() => saveCategory(item.category ?? 'Other')}
            >
              Keep this
            </button>
          </div>
        )}
      </td>
      <td className={item.type === 'CREDIT' ? 'cell-amount credit' : 'cell-amount'}>
        {item.type === 'CREDIT' ? '+' : '−'}
        {formatPaise(item.amountPaise)}
      </td>
      <td className="cell-actions">
        {confirming ? (
          <>
            <button
              type="button"
              className="link danger"
              disabled={busy}
              onClick={() => run(() => api.delete(`/transactions/${item.id}`))}
            >
              Delete
            </button>
            <button type="button" className="link" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </>
        ) : (
          <>
            <button type="button" className="link" onClick={() => onEdit(item)}>
              Edit
            </button>
            <button type="button" className="link" onClick={() => setConfirming(true)}>
              Delete…
            </button>
          </>
        )}
      </td>
    </tr>
  );
}

export default function Transactions({ month, months, onMonthChange, categories, onChanged }) {
  const { data, error, loading, reload } = useLoad(`/transactions?month=${month}`);
  const [onlyReview, setOnlyReview] = useState(false);
  // null: closed, 'new': adding, an object: editing that transaction
  const [editing, setEditing] = useState(null);
  const [actionError, setActionError] = useState(null);

  const reviewCount = data?.filter(needsReview).length ?? 0;
  const visible = onlyReview ? data?.filter(needsReview) : data;

  function changed() {
    reload();
    onChanged();
  }

  function saved(transaction) {
    setEditing(null);
    // Show the month the saved transaction belongs to.
    onMonthChange(transaction.date.slice(0, 7));
    changed();
  }

  function edit(item) {
    setEditing(item);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <div className="page-head">
        <h1>Transactions</h1>
        <MonthPicker month={month} months={months} onChange={onMonthChange} />
      </div>

      {editing ? (
        <TransactionForm
          key={editing.id ?? 'new'}
          transaction={editing === 'new' ? null : editing}
          categories={categories}
          onSaved={saved}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Show">
            <button type="button" aria-pressed={!onlyReview} onClick={() => setOnlyReview(false)}>
              All
            </button>
            <button type="button" aria-pressed={onlyReview} onClick={() => setOnlyReview(true)}>
              Needs review ({reviewCount})
            </button>
          </div>
          <button type="button" className="secondary" onClick={() => setEditing('new')}>
            Add transaction
          </button>
        </div>
      )}

      <FormError message={actionError} />
      {loading && <Loading />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.length === 0 && (
        <EmptyState
          title={`No transactions in ${formatMonth(month)}`}
          linkTo="/upload"
          linkText="Upload statement"
        >
          Upload a bank statement, or add a transaction by hand.
        </EmptyState>
      )}

      {data?.length > 0 && visible.length === 0 && (
        <EmptyState title="Nothing left to review">
          Every category in {formatMonth(month)} is confirmed or certain enough.
        </EmptyState>
      )}

      {visible?.length > 0 && (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th className="cell-amount">Amount</th>
                <th>
                  <span className="hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  categories={categories}
                  onEdit={edit}
                  onChanged={changed}
                  onError={setActionError}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
