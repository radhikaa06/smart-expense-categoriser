import { useState } from 'react';

// index.html sets the first theme. The user's choice is remembered.
export function useTheme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('expense-theme', next);
    setTheme(next);
  }
  return { theme, toggle };
}
