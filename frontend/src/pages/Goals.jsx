import { CircleCheck, Pencil, PiggyBank, Plus, Trophy } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import ConfirmButton from '../components/ConfirmButton.jsx';
import Drawer from '../components/Drawer.jsx';
import Progress from '../components/Progress.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useSave } from '../components/useSave.js';
import { formatDate, formatRupees, inputToPaise, paiseToInput, today } from '../format.js';
import { useLoad } from '../useLoad.js';

const IDEAS = ['New laptop', 'New phone', 'Vacation', 'Emergency fund', 'Education'];

function GoalForm({ goal, onClose }) {
  const { showToast } = useApp();
  const [form, setForm] = useState({
    name: goal?.name ?? '',
    amount: goal ? paiseToInput(goal.targetPaise) : '',
    targetDate: goal?.targetDate ?? '',
  });
  const { error, setError, saving, save } = useSave();
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const targetPaise = inputToPaise(form.amount);
    if (targetPaise === null) {
      setError('Enter the target in rupees, for example 60000');
      return;
    }
    const body = { name: form.name, targetPaise, targetDate: form.targetDate || null };
    if (await save(() => (goal ? api.put(`/goals/${goal.id}`, body) : api.post('/goals', body)))) {
      showToast('Goal saved');
      onClose();
    }
  }

  return (
    <Drawer title={goal ? 'Edit goal' : 'New savings goal'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          <span>What are you saving for?</span>
          <input name="name" maxLength={100} value={form.name} onChange={change} required autoFocus />
        </label>
        {!goal && (
          <div className="chips" role="group" aria-label="Ideas">
            {IDEAS.map((name) => (
              <button key={name} type="button" aria-pressed={form.name === name} onClick={() => setForm({ ...form, name })}>
                {name}
              </button>
            ))}
          </div>
        )}
        <label className="amount-field">
          <span>Target amount (₹)</span>
          <input name="amount" inputMode="decimal" placeholder="0" value={form.amount} onChange={change} required />
        </label>
        <label>
          <span>Target date (optional)</span>
          <input type="date" name="targetDate" min={goal ? undefined : today()} value={form.targetDate} onChange={change} />
        </label>
        <p className="muted">With a date, the app tells you how much to save each month.</p>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save goal'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Drawer>
  );
}

// Add money, and see or remove what was added before.
function MoneyForm({ goal, onClose }) {
  const { showToast } = useApp();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const { error, setError, saving, save } = useSave();

  async function submit(event) {
    event.preventDefault();
    const amountPaise = inputToPaise(amount);
    if (amountPaise === null) {
      setError('Enter an amount in rupees, for example 2000');
      return;
    }
    if (await save(() => api.post(`/goals/${goal.id}/contributions`, { amountPaise, date }))) {
      showToast(`${formatRupees(amountPaise)} added to ${goal.name}`);
      onClose();
    }
  }

  return (
    <Drawer title={`Add money: ${goal.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="amount-field">
          <span>Amount (₹)</span>
          <input inputMode="decimal" placeholder="0" value={amount} onChange={(event) => setAmount(event.target.value)} required autoFocus />
        </label>
        <label>
          <span>Date</span>
          <input type="date" max={today()} value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <p className="muted">This only records what you set aside. No money moves, and it does not count as spending.</p>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Add money'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
      {goal.contributions.length > 0 && (
        <>
          <h3>Added so far</h3>
          <ul className="rows">
            {goal.contributions.map((item) => (
              <li key={item.id}>
                <div className="row-text">
                  <strong>{formatRupees(item.amountPaise)}</strong>
                  <span className="muted">{formatDate(item.date)}</span>
                </div>
                <ConfirmButton
                  label={`Delete ${formatRupees(item.amountPaise)} from ${formatDate(item.date)}`}
                  disabled={saving}
                  onConfirm={() => save(() => api.delete(`/goals/${goal.id}/contributions/${item.id}`))}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Drawer>
  );
}

function plan(goal) {
  if (goal.overdue) return `The date has passed and ${formatRupees(goal.remainingPaise)} is still missing. Choose a new date.`;
  if (goal.monthlyPaise === null) return `${formatRupees(goal.remainingPaise)} to go. Add a date to get a monthly plan.`;
  return `Save ${formatRupees(goal.monthlyPaise)} a month to reach it by ${formatDate(goal.targetDate)}.`;
}

function GoalCard({ goal, onEdit, onAdd }) {
  const { showToast } = useApp();
  const { error, saving, save } = useSave();
  const percent = Math.floor((goal.savedPaise / goal.targetPaise) * 100);
  return (
    <section className="card goal">
      <div className="card-head">
        <span className="tile" aria-hidden="true">
          {goal.completed ? <Trophy /> : <PiggyBank />}
        </span>
        <h2>{goal.name}</h2>
        <button type="button" className="icon-button" aria-label={`Edit ${goal.name}`} title="Edit" onClick={() => onEdit(goal)}>
          <Pencil aria-hidden="true" />
        </button>
        <ConfirmButton
          label={`Delete ${goal.name}`}
          disabled={saving}
          onConfirm={() => save(() => api.delete(`/goals/${goal.id}`)).then((done) => done && showToast('Goal deleted'))}
        />
      </div>
      <p className="goal-amount">
        <strong>{formatRupees(goal.savedPaise)}</strong>
        <span className="muted"> of {formatRupees(goal.targetPaise)}</span>
        <span className="goal-percent">{percent}%</span>
      </p>
      <Progress percent={percent} label={`${goal.name} saved`} />
      {goal.completed ? (
        <p className="status ok">
          <CircleCheck aria-hidden="true" /> Goal reached
        </p>
      ) : (
        <>
          <p className={goal.overdue ? 'status near' : 'muted'}>{plan(goal)}</p>
          {goal.stillThisMonthPaise > 0 && (
            <p className="muted">Still to save this month: {formatRupees(goal.stillThisMonthPaise)}</p>
          )}
        </>
      )}
      <FormError message={error} />
      <button type="button" className="secondary" onClick={() => onAdd(goal)}>
        {goal.completed ? 'See history' : <><Plus aria-hidden="true" /> Add money</>}
      </button>
    </section>
  );
}

export default function Goals() {
  const { data, error, loading, reload } = useLoad('/goals');
  // null: closed, 'new': adding, an object: editing that goal
  const [editing, setEditing] = useState(null);
  const [addingTo, setAddingTo] = useState(null);

  const open = data?.filter((goal) => !goal.completed) ?? [];
  const completed = data?.filter((goal) => goal.completed) ?? [];
  const moneyGoal = data?.find((goal) => goal.id === addingTo);
  const cards = (goals) => (
    <div className="card-grid">
      {goals.map((goal) => (
        <GoalCard key={goal.id} goal={goal} onEdit={setEditing} onAdd={({ id }) => setAddingTo(id)} />
      ))}
    </div>
  );
  const newButton = (
    <button type="button" onClick={() => setEditing('new')}>
      <Plus aria-hidden="true" /> New goal
    </button>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Savings goals</h1>
          <p className="muted">Save for something, one step at a time</p>
        </div>
        {data?.length > 0 && newButton}
      </div>
      {loading && <Loading cards={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data?.length === 0 && (
        <EmptyState
          icon={PiggyBank}
          title="What are you saving for?"
          text="Set a target and a date. The app works out how much to save each month."
        >
          {newButton}
        </EmptyState>
      )}
      {open.length > 0 && cards(open)}
      {completed.length > 0 && (
        <>
          <h2 className="section-title">Completed</h2>
          {cards(completed)}
        </>
      )}
      {editing && <GoalForm goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {moneyGoal && <MoneyForm goal={moneyGoal} onClose={() => setAddingTo(null)} />}
    </>
  );
}
