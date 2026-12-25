import { Pencil, Plus, Target } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import BudgetStatus, { budgetTone } from '../components/BudgetStatus.jsx';
import CategoryIcon from '../components/CategoryIcon.jsx';
import CategorySelect from '../components/CategorySelect.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import Drawer from '../components/Drawer.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import Progress from '../components/Progress.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useSave } from '../components/useSave.js';
import { formatMonth, formatRupees, inputToPaise, paiseToInput } from '../format.js';
import { useLoad } from '../useLoad.js';

// The backend's name for the limit on all spending of the month.
const TOTAL = 'Total';
const nameOf = (category) => (category === TOTAL ? 'Whole month' : category);

function BudgetForm({ budget, options, onClose }) {
  const { month, showToast } = useApp();
  const [category, setCategory] = useState(budget?.category ?? options[0]);
  const [amount, setAmount] = useState(budget ? paiseToInput(budget.limitPaise) : '');
  const { error, setError, saving, save } = useSave();

  async function submit(event) {
    event.preventDefault();
    const limitPaise = inputToPaise(amount);
    if (limitPaise === null) {
      setError('Enter an amount in rupees, for example 5000');
      return;
    }
    if (await save(() => api.put('/budgets', { month, category, limitPaise }))) {
      showToast('Budget saved');
      onClose();
    }
  }

  return (
    <Drawer title={budget ? `Edit budget: ${nameOf(category)}` : 'Add budget'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="muted">For {formatMonth(month)}</p>
        {!budget && (
          <label>
            <span>Budget for</span>
            <CategorySelect value={category} onChange={setCategory} names={options.filter((name) => name !== TOTAL)}>
              {options.includes(TOTAL) && <option value={TOTAL}>{nameOf(TOTAL)}</option>}
            </CategorySelect>
          </label>
        )}
        <label className="amount-field">
          <span>Monthly limit (₹)</span>
          <input inputMode="decimal" placeholder="0" value={amount} onChange={(event) => setAmount(event.target.value)} required autoFocus />
        </label>
        <p className="muted">You will see a message at 50%, 80% and 100% of this limit.</p>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save budget'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Drawer>
  );
}

function BudgetCard({ budget, onEdit }) {
  const { showToast } = useApp();
  const { error, saving, save } = useSave();
  const name = nameOf(budget.category);
  const tone = budgetTone(budget);
  return (
    <section className={budget.category === TOTAL ? 'card budget total' : 'card budget'}>
      <div className="card-head">
        <CategoryIcon category={budget.category} />
        <h2>{name}</h2>
        <button type="button" className="icon-button" aria-label={`Edit ${name} budget`} title="Edit" onClick={() => onEdit(budget)}>
          <Pencil aria-hidden="true" />
        </button>
        <ConfirmButton
          label={`Delete ${name} budget`}
          disabled={saving}
          onConfirm={() => save(() => api.delete(`/budgets/${budget.id}`)).then((done) => done && showToast('Budget deleted'))}
        />
      </div>
      <Progress percent={budget.percent} tone={tone} label={`${name} budget used`} />
      <p className="budget-numbers">
        <span>
          <strong>{formatRupees(budget.spentPaise)}</strong> of {formatRupees(budget.limitPaise)}
        </span>
        <span className={`pill ${tone}`}>{budget.percent}% used</span>
      </p>
      <BudgetStatus budget={budget} />
      <FormError message={error} />
    </section>
  );
}

export default function Budgets() {
  const { month, categories } = useApp();
  const { data, error, loading, refreshing, reload } = useLoad(`/insights/budgets?month=${month}`);
  // null: closed, 'new': adding, an object: editing that budget
  const [editing, setEditing] = useState(null);

  const all = data ? [data.total, ...data.categories].filter(Boolean) : [];
  // Only categories without a budget can be added.
  const options = [TOTAL, ...categories.filter((name) => name !== 'Income')].filter(
    (name) => !all.some((budget) => budget.category === name)
  );
  const addButton = options.length > 0 && (
    <button type="button" onClick={() => setEditing('new')}>
      <Plus aria-hidden="true" /> Add budget
    </button>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Budgets</h1>
          <p className="muted">One limit for the whole month, and one for each category you want to watch</p>
        </div>
        <div className="page-actions">
          <MonthPicker />
          {all.length > 0 && addButton}
        </div>
      </div>

      {loading && <Loading cards={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data && all.length === 0 && (
        <EmptyState
          icon={Target}
          title={`No budgets for ${formatMonth(data.month)}`}
          text="Start with a limit for the whole month. It also switches on the daily safe-to-spend estimate."
        >
          {addButton}
        </EmptyState>
      )}

      {all.length > 0 && (
        <div className={refreshing ? 'card-grid refreshing' : 'card-grid'}>
          {all.map((budget) => (
            <BudgetCard key={budget.id} budget={budget} onEdit={setEditing} />
          ))}
        </div>
      )}

      {editing && (
        <BudgetForm budget={editing === 'new' ? null : editing} options={options} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
