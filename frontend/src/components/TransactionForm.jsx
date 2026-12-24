import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import { inputToPaise, paiseToInput, today } from '../format.js';
import Drawer from './Drawer.jsx';
import Segmented from './Segmented.jsx';
import { FormError } from './States.jsx';
import { useSave } from './useSave.js';

// Used for both adding (no `transaction`) and editing.
export default function TransactionForm({ transaction, date, onSaved, onClose }) {
  const { categories } = useApp();
  const [form, setForm] = useState({
    date: transaction?.date.slice(0, 10) ?? date ?? today(),
    description: transaction?.description ?? '',
    amount: transaction ? paiseToInput(transaction.amountPaise) : '',
    type: transaction?.type ?? 'DEBIT',
    category: transaction?.category ?? '',
    merchant: transaction?.merchant ?? '',
    notes: transaction?.notes ?? '',
    tags: transaction?.tags.join(', ') ?? '',
  });
  const { error, setError, saving, save } = useSave();
  const income = form.type === 'CREDIT';

  const set = (values) => setForm({ ...form, ...values });
  const change = (event) => set({ [event.target.name]: event.target.value });

  function changeType(type) {
    // An expense cannot be in the Income category.
    set({ type, category: type === 'DEBIT' && form.category === 'Income' ? '' : form.category });
  }

  function submit(event) {
    event.preventDefault();
    const amountPaise = inputToPaise(form.amount);
    if (amountPaise === null) {
      setError('Enter an amount in rupees, for example 250 or 99.50');
      return;
    }
    const body = {
      date: form.date,
      description: form.description,
      amountPaise,
      type: form.type,
      category: form.category || null,
      merchant: form.merchant,
      notes: form.notes,
      tags: form.tags.split(',').map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean),
    };
    save(async () =>
      onSaved(
        transaction
          ? await api.put(`/transactions/${transaction.id}`, body)
          : await api.post('/transactions', body)
      )
    );
  }

  return (
    <Drawer title={transaction ? 'Edit transaction' : 'Add transaction'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Segmented
          label="Type"
          options={[['DEBIT', 'Expense'], ['CREDIT', 'Income']]}
          value={form.type}
          onChange={changeType}
        />
        <label className="amount-field">
          <span>Amount (₹)</span>
          <input name="amount" inputMode="decimal" placeholder="0" value={form.amount} onChange={change} required autoFocus />
        </label>
        <label>
          <span>Description</span>
          <input name="description" maxLength={255} value={form.description} onChange={change} required />
        </label>
        <div className="form-row">
          <label>
            <span>Date</span>
            <input type="date" name="date" value={form.date} onChange={change} required />
          </label>
          <label>
            <span>Category</span>
            <select name="category" value={form.category} onChange={change} required={!!transaction}>
              <option value="">{transaction ? 'Choose a category' : 'Pick for me'}</option>
              {categories
                .filter((category) => income || category !== 'Income')
                .map((category) => (
                  <option key={category}>{category}</option>
                ))}
            </select>
          </label>
        </div>
        <label>
          <span>{income ? 'Payment source' : 'Merchant'} (optional)</span>
          <input name="merchant" maxLength={100} value={form.merchant} onChange={change} />
        </label>
        <label>
          <span>Tags (optional, separated by commas)</span>
          <input name="tags" placeholder="college, trip" value={form.tags} onChange={change} />
        </label>
        <label>
          <span>Notes (optional)</span>
          <textarea name="notes" rows={3} maxLength={500} value={form.notes} onChange={change} />
        </label>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save transaction'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Drawer>
  );
}
