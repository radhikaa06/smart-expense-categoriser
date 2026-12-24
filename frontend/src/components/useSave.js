import { useState } from 'react';

// Runs one save at a time and keeps its error message for the form.
export function useSave() {
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function save(action) {
    setSaving(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { error, setError, saving, save };
}
