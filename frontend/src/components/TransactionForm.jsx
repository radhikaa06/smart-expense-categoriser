import { useState } from 'react';
import { api } from '../api.js';
import { inputToPaise, paiseToInput, today } from '../format.js';
import { FormError } from './States.jsx';

// Used for both adding (no `transaction`) and editing.
export default function TransactionForm({ transaction, categories, onSaved, onCancel }) {
  const [form, setForm] = useState({
    date: transaction ? transaction.date.slice(0, 10) : today(),
    description: transaction?.description ?? '',
    amount: transaction ? paiseToInput(transaction.amountPaise) : '',
    type: transaction?.type ?? 'DEBIT',
    category: transaction?.category ?? '',
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const amountPaise = inputToPaise(form.amount);
    if (amountPaise === null) {
      setError('Enter an amount in rupees, for example 250 or 99.50');
      return;
    }

    setSaving(true);
    setError(null);
    const body = {
      date: form.date,
      description: form.description,
      amountPaise,
      type: form.type,
      category: form.category || null,
    };
    try {
      onSaved(
        transaction
          ? await api.put(`/transactions/${transaction.id}`, body)
          : await api.post('/transactions', body)
      );
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  return (
    <form className="card form-grid" onSubmit={submit}>
      <h2>{transaction ? 'Edit transaction' : 'Add transaction'}</h2>
      <label>
        <span>Date</span>
        <input type="date" name="date" value={form.date} onChange={change} required />
      </label>
      <label>
        <span>Amount (₹)</span>
        <input
          name="amount"
          inputMode="decimal"
          value={form.amount}
          onChange={change}
          required
        />
      </label>
      <label className="wide">
        <span>Description</span>
        <input
          name="description"
          maxLength={255}
          value={form.description}
          onChange={change}
          required
        />
      </label>
      <label>
        <span>Type</span>
        <select name="type" value={form.type} onChange={change}>
          <option value="DEBIT">Money out</option>
          <option value="CREDIT">Money in</option>
        </select>
      </label>
      <label>
        <span>Category</span>
        <select name="category" value={form.category} onChange={change} required={!!transaction}>
          <option value="">{transaction ? 'Choose a category' : 'Pick for me'}</option>
          {categories.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </label>
      <FormError message={error} />
      <div className="actions wide">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save transaction'}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
