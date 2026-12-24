import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

/**
 * Loads one backend path and tells the page which state it is in.
 * It loads again by itself after any change (add, edit, delete).
 * While new data is on the way the old data stays on screen (`refreshing`),
 * so changing the month does not make the page jump.
 */
export function useLoad(path) {
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const key = `${path}#${attempt}`;

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    window.addEventListener('data-changed', reload);
    return () => window.removeEventListener('data-changed', reload);
  }, [reload]);

  useEffect(() => {
    // If the path changes before the answer arrives, the old answer is ignored.
    let active = true;
    api
      .get(path)
      .then((data) => active && setState({ key, data, error: null }))
      .catch((error) => active && setState({ key, data: null, error: error.message }));
    return () => {
      active = false;
    };
  }, [path, key]);

  const waiting = state.key !== key;
  return {
    data: state.data,
    error: waiting ? null : state.error,
    loading: waiting && !state.data,
    refreshing: waiting && Boolean(state.data),
    reload,
  };
}
