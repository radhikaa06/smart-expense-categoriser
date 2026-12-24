import { useState } from 'react';
import { api, saveToken } from '../api.js';
import { FormError } from '../components/States.jsx';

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
      <h1>Smart Expense</h1>
      <p className="muted">Upload your bank statement and see where your money goes.</p>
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
    </main>
  );
}
