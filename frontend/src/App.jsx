import {
  CalendarDays,
  ChartColumn,
  CircleCheck,
  CloudUpload,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  Sun,
  Tags,
  Target,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, clearToken, getToken } from './api.js';
import { AppContext } from './AppContext.js';
import Brand from './components/Brand.jsx';
import CategoryForm from './components/CategoryForm.jsx';
import Drawer from './components/Drawer.jsx';
import { ErrorState, Loading } from './components/States.jsx';
import TransactionForm from './components/TransactionForm.jsx';
import { today } from './format.js';
import Login from './pages/Login.jsx';
import { useTheme } from './useTheme.js';

// A page is downloaded when it is opened for the first time, so the login page
// does not wait for the chart library.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Transactions = lazy(() => import('./pages/Transactions.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Calendar = lazy(() => import('./pages/Calendar.jsx'));
const Budgets = lazy(() => import('./pages/Budgets.jsx'));
const Categories = lazy(() => import('./pages/Categories.jsx'));
const Goals = lazy(() => import('./pages/Goals.jsx'));
const Recurring = lazy(() => import('./pages/Recurring.jsx'));
const Upload = lazy(() => import('./pages/Upload.jsx'));

// The first three are also in the bottom menu on a phone.
const PAGES = [
  ['/', 'Dashboard', LayoutDashboard, Dashboard],
  ['/transactions', 'Transactions', ReceiptText, Transactions],
  ['/budgets', 'Budgets', Target, Budgets],
  ['/categories', 'Categories', Tags, Categories],
  ['/analytics', 'Analytics', ChartColumn, Analytics],
  ['/calendar', 'Calendar', CalendarDays, Calendar],
  ['/goals', 'Savings goals', PiggyBank, Goals],
  ['/recurring', 'Recurring', Repeat, Recurring],
  ['/upload', 'Upload', CloudUpload, Upload],
];

const PageLink = ({ page: [path, name, Icon], onClick }) => (
  <NavLink to={path} end={path === '/'} title={name} onClick={onClick}>
    <Icon aria-hidden="true" />
    <span>{name}</span>
  </NavLink>
);

function ThemeButton() {
  const { theme, toggle } = useTheme();
  const Icon = theme === 'dark' ? Sun : Moon;
  const name = theme === 'dark' ? 'Light mode' : 'Dark mode';
  return (
    <button type="button" className="nav-button" title={name} onClick={toggle}>
      <Icon aria-hidden="true" />
      <span>{name}</span>
    </button>
  );
}

// Everything behind the login. It holds what all pages share: the category
// list, the months that have data, the chosen month and the transaction form.
function Home({ onLogout }) {
  // { builtIn, own }: the user's own categories come first in every list.
  const [lists, setLists] = useState(null);
  const [found, setFound] = useState([]);
  const [month, setMonth] = useState(null);
  const [error, setError] = useState(null);
  // null: closed, { transaction?, date? }: open
  const [form, setForm] = useState(null);
  // null: closed, { category?, onSaved? }: open
  const [categoryForm, setCategoryForm] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const { pathname } = useLocation();

  const start = useCallback(async () => {
    setError(null);
    try {
      const [names, list] = await Promise.all([api.get('/categories'), api.get('/reports/months')]);
      setLists(names);
      setFound(list);
      // Open the newest month with data that is not in the future.
      const now = today().slice(0, 7);
      setMonth(list.find((value) => value <= now) ?? now);
    } catch (failure) {
      setError(failure.message);
    }
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  useEffect(() => {
    // These lists are only helpers, so a failed refresh is not shown.
    const refresh = () => {
      api.get('/reports/months').then(setFound).catch(() => {});
      api.get('/categories').then(setLists).catch(() => {});
    };
    window.addEventListener('data-changed', refresh);
    return () => window.removeEventListener('data-changed', refresh);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const shared = useMemo(() => {
    // Always offer the current month and the chosen month, even without data.
    const months = [...new Set([...found, today().slice(0, 7), month])].filter(Boolean).sort().reverse();
    const namesOf = (list) => lists?.[list].map(({ name }) => name) ?? [];
    return {
      categories: [...namesOf('own'), ...namesOf('builtIn')],
      ownCategories: namesOf('own'),
      month,
      months,
      setMonth,
      openTransaction: (options = {}) => setForm(options),
      openCategory: (options = {}) => setCategoryForm(options),
      showToast: (text) => setToast({ text }),
    };
  }, [lists, found, month]);

  function saved(transaction) {
    setForm(null);
    // Show the month the saved transaction belongs to.
    setMonth(transaction.date.slice(0, 7));
    setToast({ text: 'Transaction saved' });
  }

  return (
    <AppContext.Provider value={shared}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Brand />
        <button type="button" className="add-button" title="Add transaction" onClick={() => setForm({})}>
          <Plus aria-hidden="true" />
          <span>Add transaction</span>
        </button>
        <nav aria-label="Main">
          {PAGES.map((page) => (
            <PageLink key={page[0]} page={page} />
          ))}
        </nav>
        <div className="sidebar-foot">
          <ThemeButton />
          <button type="button" className="nav-button" title="Log out" onClick={onLogout}>
            <LogOut aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <nav className="bottom-bar" aria-label="Main">
        <PageLink page={PAGES[0]} />
        <PageLink page={PAGES[1]} />
        <button type="button" className="round-add" aria-label="Add transaction" onClick={() => setForm({})}>
          <Plus aria-hidden="true" />
        </button>
        <PageLink page={PAGES[2]} />
        <button type="button" onClick={() => setMenuOpen(true)}>
          <Menu aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      <main id="content">
        {error && <ErrorState message={error} onRetry={start} />}
        {!error && !month && <Loading />}
        {!error && month && (
          <Suspense fallback={<Loading />}>
            <Routes>
              {PAGES.map(([path, , , Page]) => (
                <Route key={path} path={path} element={<Page />} />
              ))}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        )}
      </main>

      {form && (
        <TransactionForm {...form} onSaved={saved} onClose={() => setForm(null)} />
      )}
      {/* After the transaction form, so that it opens on top of it. */}
      {categoryForm && <CategoryForm {...categoryForm} onClose={() => setCategoryForm(null)} />}
      {menuOpen && (
        <Drawer title="More" onClose={() => setMenuOpen(false)}>
          <nav className="more-menu" aria-label="More pages">
            {PAGES.slice(3).map((page) => (
              <PageLink key={page[0]} page={page} onClick={() => setMenuOpen(false)} />
            ))}
            <ThemeButton />
            <button type="button" className="nav-button" onClick={onLogout}>
              <LogOut aria-hidden="true" />
              <span>Log out</span>
            </button>
          </nav>
        </Drawer>
      )}
      <div className="toast-area" role="status">
        {toast && (
          <p className="toast">
            <CircleCheck aria-hidden="true" /> {toast.text}
          </p>
        )}
      </div>
    </AppContext.Provider>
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
