import { Pencil, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import CategoryIcon from '../components/CategoryIcon.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import Drawer from '../components/Drawer.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import Upcoming from '../components/Upcoming.jsx';
import { useSave } from '../components/useSave.js';
import { daysUntil, formatDate, formatRupees, inputToPaise, paiseToInput, today } from '../format.js';
import { useLoad } from '../useLoad.js';

const EVERY = { WEEKLY: 'week', MONTHLY: 'month', QUARTERLY: '3 months', YEARLY: 'year' };
const IDEAS = [
  ['Rent', 'Other'],
  ['Subscription', 'Entertainment'],
  ['EMI', 'Other'],
  ['Electricity bill', 'Bills & Recharge'],
  ['Internet bill', 'Bills & Recharge'],
  ['Insurance', 'Bills & Recharge'],
];
const REMIND_DAYS = 7;

function PaymentForm({ payment, onClose }) {
  const { categories, showToast } = useApp();
  const [form, setForm] = useState({
    name: payment?.name ?? '',
    category: payment?.category ?? 'Bills & Recharge',
    amount: payment ? paiseToInput(payment.amountPaise) : '',
    frequency: payment?.frequency ?? 'MONTHLY',
    nextDate: payment?.nextDate ?? today(),
  });
  const { error, setError, saving, save } = useSave();
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const amountPaise = inputToPaise(form.amount);
    if (amountPaise === null) {
      setError('Enter an amount in rupees, for example 599');
      return;
    }
    const { amount, ...rest } = form;
    const body = { ...rest, amountPaise };
    if (await save(() => (payment ? api.put(`/recurring/${payment.id}`, body) : api.post('/recurring', body)))) {
      showToast('Recurring payment saved');
      onClose();
    }
  }

  return (
    <Drawer title={payment ? 'Edit recurring payment' : 'Add recurring payment'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          <span>Name</span>
          <input name="name" maxLength={100} value={form.name} onChange={change} required autoFocus />
        </label>
        {!payment && (
          <div className="chips" role="group" aria-label="Ideas">
            {IDEAS.map(([name, category]) => (
              <button key={name} type="button" aria-pressed={form.name === name} onClick={() => setForm({ ...form, name, category })}>
                {name}
              </button>
            ))}
          </div>
        )}
        <label className="amount-field">
          <span>Amount (₹)</span>
          <input name="amount" inputMode="decimal" placeholder="0" value={form.amount} onChange={change} required />
        </label>
        <div className="form-row">
          <label>
            <span>Repeats every</span>
            <select name="frequency" value={form.frequency} onChange={change}>
              {Object.entries(EVERY).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Next payment date</span>
            <input type="date" name="nextDate" min="2020-01-01" value={form.nextDate} onChange={change} required />
          </label>
        </div>
        <label>
          <span>Category</span>
          <select name="category" value={form.category} onChange={change}>
            {categories
              .filter((name) => name !== 'Income')
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save payment'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Drawer>
  );
}

function PayDrawer({ payment, onClose }) {
  const { showToast } = useApp();
  const { error, saving, save } = useSave();

  async function pay(addTransaction) {
    if (await save(() => api.post(`/recurring/${payment.id}/pay`, { dueDate: payment.nextDate, addTransaction }))) {
      showToast(addTransaction ? 'Marked as paid and added to transactions' : 'Marked as paid');
      onClose();
    }
  }

  return (
    <Drawer title={`Paid: ${payment.name}`} onClose={onClose}>
      <p className="goal-amount">
        <strong>{formatRupees(payment.amountPaise)}</strong>
        <span className="muted"> due on {formatDate(payment.nextDate)}</span>
      </p>
      <p>Is this payment already in your transactions, or will it come with your next bank statement?</p>
      <FormError message={error} />
      <div className="choices">
        <button type="button" className="secondary" disabled={saving} onClick={() => pay(false)}>
          Yes, only mark it as paid
        </button>
        <button type="button" disabled={saving} onClick={() => pay(true)}>
          No, also add it to transactions
        </button>
      </div>
      <p className="muted">The app never adds a payment by itself, so the same payment is not counted twice.</p>
    </Drawer>
  );
}

export default function Recurring() {
  const { showToast } = useApp();
  const { data, error, loading, reload } = useLoad('/recurring');
  // null: closed, 'new': adding, an object: editing that payment
  const [editing, setEditing] = useState(null);
  const [paying, setPaying] = useState(null);
  const action = useSave();

  const now = today();
  const active = data?.filter((payment) => payment.active) ?? [];
  const cancelled = data?.filter((payment) => !payment.active) ?? [];
  const due = active.filter((payment) => daysUntil(payment.nextDate, now) <= REMIND_DAYS);
  const monthly = active.reduce((total, payment) => total + payment.monthlyPaise, 0);
  const addButton = (
    <button type="button" onClick={() => setEditing('new')}>
      <Plus aria-hidden="true" /> Add payment
    </button>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Recurring payments</h1>
          <p className="muted">Rent, bills, EMIs and subscriptions that come again and again</p>
        </div>
        {data?.length > 0 && addButton}
      </div>
      {loading && <Loading cards={3} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      <FormError message={action.error} />
      {data?.length === 0 && (
        <EmptyState
          icon={Repeat}
          title="No recurring payments yet"
          text="Add your rent, bills or subscriptions once. You will see what is due next and how much it costs each month."
        >
          {addButton}
        </EmptyState>
      )}

      {data?.length > 0 && (
        <>
          <dl className="stats three-stats">
            <div className="stat main">
              <dt>Average cost per month</dt>
              <dd>{formatRupees(monthly)}</dd>
              <dd className="stat-note">Weekly and yearly payments are converted to a month</dd>
            </div>
            <div className="stat">
              <dt>Average cost per year</dt>
              <dd>{formatRupees(monthly * 12)}</dd>
              <dd className="stat-note">At today's amounts</dd>
            </div>
            <div className="stat">
              <dt>Active payments</dt>
              <dd>{active.length}</dd>
              <dd className="stat-note">{cancelled.length} cancelled</dd>
            </div>
          </dl>

          <section className="card">
            <div className="card-head">
              <h2>Due now or in the next {REMIND_DAYS} days</h2>
            </div>
            {due.length > 0 ? (
              <Upcoming
                items={due.map((payment) => ({ ...payment, date: payment.nextDate }))}
                today={now}
                action={(item) => (
                  <button type="button" className="small" onClick={() => setPaying(item)}>
                    Mark as paid
                  </button>
                )}
              />
            ) : (
              <p className="muted">Nothing is due soon.</p>
            )}
          </section>

          {[['Active', active], ['Cancelled', cancelled]].map(
            ([title, list]) =>
              list.length > 0 && (
                <section className="card" key={title}>
                  <div className="card-head">
                    <h2>{title}</h2>
                  </div>
                  <ul className="rows">
                    {list.map((payment) => (
                      <li key={payment.id} className="payment">
                        <CategoryIcon category={payment.category} />
                        <div className="row-text">
                          <strong>{payment.name}</strong>
                          <span className="muted">
                            {payment.active ? `Next on ${formatDate(payment.nextDate)}` : 'Not counted any more'}
                          </span>
                        </div>
                        <div className="row-end">
                          <b className="amount">{formatRupees(payment.amountPaise)}</b>
                          <span className="muted">every {EVERY[payment.frequency]}</span>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="small secondary"
                            disabled={action.saving}
                            aria-label={`${payment.active ? 'Cancel' : 'Start again'}: ${payment.name}`}
                            onClick={() =>
                              action
                                .save(() => api.post(`/recurring/${payment.id}/${payment.active ? 'cancel' : 'resume'}`))
                                .then((done) => done && showToast(payment.active ? 'Payment cancelled' : 'Payment started again'))
                            }
                          >
                            {payment.active ? 'Cancel' : 'Start again'}
                          </button>
                          <button type="button" className="icon-button" aria-label={`Edit ${payment.name}`} title="Edit" onClick={() => setEditing(payment)}>
                            <Pencil aria-hidden="true" />
                          </button>
                          <ConfirmButton
                            label={`Delete ${payment.name}`}
                            disabled={action.saving}
                            onConfirm={() =>
                              action
                                .save(() => api.delete(`/recurring/${payment.id}`))
                                .then((done) => done && showToast('Payment deleted'))
                            }
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )
          )}
        </>
      )}
      {editing && <PaymentForm payment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {paying && <PayDrawer payment={paying} onClose={() => setPaying(null)} />}
    </>
  );
}
