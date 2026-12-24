import { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { api, clearToken, getToken } from './api.js';
import Brand from './components/Brand.jsx';
import Icon from './components/Icon.jsx';
import { ErrorState, Loading } from './components/States.jsx';
import { today } from './format.js';
import Budgets from './pages/Budgets.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Transactions from './pages/Transactions.jsx';
import Upload from './pages/Upload.jsx';

const thisMonth = () => today().slice(0, 7);

// Everything behind the login. It holds what all pages share: the category
// list, the months that have data, and the chosen month.
function Home({ onLogout }) {
  const [categories, setCategories] = useState(null);
  const [months, setMonths] = useState([]);
  const [month, setMonth] = useState(null);
  const [error, setError] = useState(null);

  // `jump` moves to the newest month that has data.
  const loadMonths = useCallback(async (jump) => {
    const found = await api.get('/reports/months');
    setMonths(found);
    if (jump) setMonth(found[0] ?? thisMonth());
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      setCategories(await api.get('/reports/categories'));
      await loadMonths(true);
    } catch (failure) {
      setError(failure.message);
    }
  }, [loadMonths]);

  useEffect(() => {
    start();
  }, [start]);

  // The month list is only a helper, so a failed refresh is not shown.
  const refreshMonths = (jump) => loadMonths(jump).catch(() => {});

  // Always offer the current month and the chosen month, even without data.
  const choices = [...new Set([...months, thisMonth(), month])].filter(Boolean).sort().reverse();
  const shared = { month, months: choices, onMonthChange: setMonth, categories };

  return (
    <>
      <header className="topbar">
        <Brand />
        <nav aria-label="Main">
          <NavLink to="/" end>
            <Icon name="dashboard" /> Dashboard
          </NavLink>
          <NavLink to="/upload">
            <Icon name="upload" /> Upload
          </NavLink>
          <NavLink to="/transactions">
            <Icon name="transactions" /> Transactions
          </NavLink>
          <NavLink to="/budgets">
            <Icon name="budgets" /> Budgets
          </NavLink>
        </nav>
        <button type="button" className="link log-out" onClick={onLogout}>
          Log out
        </button>
      </header>
      <main>
        {error && <ErrorState message={error} onRetry={start} />}
        {!error && !month && <Loading />}
        {!error && month && (
          <Routes>
            <Route path="/" element={<Dashboard {...shared} />} />
            <Route path="/upload" element={<Upload onImported={() => refreshMonths(true)} />} />
            <Route
              path="/transactions"
              element={<Transactions {...shared} onChanged={() => refreshMonths(false)} />}
            />
            <Route path="/budgets" element={<Budgets {...shared} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </>
  );
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()));
  const [notice, setNotice] = useState(null);
  const navigate = useNavigate();

  const logout = useCallback(
    (message = null) => {
      clearToken();
      setNotice(message);
      setLoggedIn(false);
      navigate('/');
    },
    [navigate]
  );

  useEffect(() => {
    const expired = () => logout('Your session has ended. Log in again.');
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [logout]);

  if (!loggedIn) return <Login notice={notice} onLogin={() => setLoggedIn(true)} />;
  return <Home onLogout={() => logout()} />;
}
