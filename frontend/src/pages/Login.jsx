import { useState } from 'react';
import { api, saveToken } from '../api.js';
import Brand from '../components/Brand.jsx';
import CategoryIcon from '../components/CategoryIcon.jsx';
import { FormError } from '../components/States.jsx';

// Made-up lines that show what the app does.
const EXAMPLES = [
  ['UPI/DR/SAMPLE KIRANA STORE/groceries', 'Groceries', '₹1,240.50'],
  ['UPI/DR/SAMPLE FOOD DELIVERY/order', 'Food', '₹349.00'],
  ['UPI/DR/SAMPLE ELECTRICITY BOARD/bill', 'Bills & Recharge', '₹1,875.25'],
  ['UPI/DR/SAMPLE PHARMACY/medicines', 'Health', '₹462.75'],
];

export default function Login({ notice, onLogin }) {
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isNew) await api.post('/auth/register', form);
      const { token } = await api.post('/auth/login', {
        email: form.email,
        password: form.password,
      });
      saveToken(token);
      onLogin();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  return (
    <main className="login">
      <section className="intro">
        <Brand />
        <h1>See where your money goes.</h1>
        <p>
          Upload your bank statement as PDF, Excel or CSV. The app sorts each payment, tracks your budgets and goals,
          and asks you when it is not sure.
        </p>
        <ul className="examples" aria-label="Examples">
          {EXAMPLES.map(([line, category, amount]) => (
            <li key={line}>
              <code>{line}</code>
              <span className="example-result">
                <CategoryIcon category={category} />
                <strong>{category}</strong>
                <span className="example-amount">{amount}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="login-form">
        {notice && <p className="notice">{notice}</p>}
        <form className="card" onSubmit={submit}>
          <h2>{isNew ? 'Create account' : 'Log in'}</h2>
          {isNew && (
            <label>
              <span>Name</span>
              <input
                name="name"
                autoComplete="name"
                maxLength={100}
                value={form.name}
                onChange={change}
                required
              />
            </label>
          )}
          <label>
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={form.email}
              onChange={change}
              required
            />
          </label>
          <label>
            <span>Password{isNew && ' (at least 8 characters)'}</span>
            <input
              type="password"
              name="password"
              autoComplete={isNew ? 'new-password' : 'current-password'}
              minLength={isNew ? 8 : undefined}
              value={form.password}
              onChange={change}
              required
            />
          </label>
          <FormError message={error} />
          <button type="submit" disabled={saving}>
            {saving ? 'Please wait…' : isNew ? 'Create account' : 'Log in'}
          </button>
        </form>
        <button
          type="button"
          className="link"
          onClick={() => {
            setIsNew(!isNew);
            setError(null);
          }}
        >
          {isNew ? 'I already have an account' : 'Create a new account'}
        </button>
      </div>
    </main>
  );
}
