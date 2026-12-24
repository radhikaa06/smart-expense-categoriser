import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Loads one backend path and tells the page which state it is in.
export function useLoad(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // If the path changes before the answer arrives, the old answer is ignored.
    let active = true;
    api
      .get(path)
      .then((data) => active && setState({ path, data, error: null }))
      .catch((error) => active && setState({ path, data: null, error: error.message }));
    return () => {
      active = false;
    };
  }, [path, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const loading = state.path !== path;
  return {
    data: loading ? null : state.data,
    error: loading ? null : state.error,
    loading,
    reload,
  };
}
