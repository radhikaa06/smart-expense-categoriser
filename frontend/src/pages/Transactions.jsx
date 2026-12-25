import { ArrowUpDown, CloudUpload, Pencil, Plus, ReceiptText, Search, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import CategoryIcon from '../components/CategoryIcon.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import Segmented from '../components/Segmented.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useSave } from '../components/useSave.js';
import { formatDate, formatPaise, formatRupees, plural } from '../format.js';
import { useLoad } from '../useLoad.js';

const PAGE_SIZE = 50;
const NO_FILTERS = { search: '', type: '', category: '', from: '', to: '', sort: 'newest' };

function Row({ item, onError }) {
  const { categories, openTransaction, showToast } = useApp();
  const { error, saving, save } = useSave();
  const income = item.type === 'CREDIT';
  const category = item.category ?? 'Other';

  useEffect(() => onError(error), [error, onError]);

  // Saving a category, even the same one, tells the backend the user is sure.
  const saveCategory = (value) => {
    let alsoChanged = 0;
    return save(async () => {
      const saved = await api.put(`/transactions/${item.id}`, {
        date: item.date.slice(0, 10),
        description: item.description,
        amountPaise: item.amountPaise,
        type: item.type,
        category: value,
      });
      alsoChanged = saved.alsoChanged;
    }).then((done) => {
      if (!done) return;
      const more = alsoChanged > 0 ? `, and ${alsoChanged} more with this name` : '';
      showToast(`Saved as ${value}${more}`);
    });
  };

  return (
    <li className={item.needsReview ? 'transaction unsure' : 'transaction'}>
      <CategoryIcon category={category} />
      <div className="row-text">
        <strong>{item.description}</strong>
        <span className="muted">
          {formatDate(item.date)}
          {item.merchant && `, ${item.merchant}`}
        </span>
        {item.notes && <span className="note">{item.notes}</span>}
        {item.tags.length > 0 && (
          <span className="tags">
            {item.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </span>
        )}
      </div>
      <div className="transaction-category">
        <select
          aria-label={`Category for ${item.description}`}
          value={category}
          onChange={(event) => saveCategory(event.target.value)}
          disabled={saving}
        >
          {categories
            .filter((name) => income || name !== 'Income' || name === category)
            .map((name) => (
              <option key={name}>{name}</option>
            ))}
        </select>
        {item.needsReview && (
          <span className="review-note">
            <span className="pill near">Not sure</span>
            <button
              type="button"
              className="link"
              disabled={saving}
              aria-label={`Keep ${category} for ${item.description}`}
              onClick={() => saveCategory(category)}
            >
              Keep this
            </button>
          </span>
        )}
      </div>
      <div className="row-end">
        <b className={income ? 'amount credit' : 'amount'}>
          {income ? '+' : '−'}
          {formatPaise(item.amountPaise)}
        </b>
        <span className="muted">{income ? 'Income' : 'Expense'}</span>
      </div>
      <div className="row-actions">
        <button
          type="button"
          className="icon-button"
          aria-label={`Edit ${item.description}`}
          title="Edit"
          onClick={() => openTransaction({ transaction: item })}
        >
          <Pencil aria-hidden="true" />
        </button>
        <ConfirmButton
          label={`Delete ${item.description}`}
          disabled={saving}
          onConfirm={() =>
            save(() => api.delete(`/transactions/${item.id}`)).then((done) => done && showToast('Transaction deleted'))
          }
        />
      </div>
    </li>
  );
}

export default function Transactions() {
  const { month, categories, openTransaction } = useApp();
  // 'month', 'all' or 'dates'
  const [period, setPeriod] = useState('month');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [search, setSearch] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [actionError, setActionError] = useState(null);

  // Wait until the user stops typing before asking the backend.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search.trim()), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const query = new URLSearchParams({ sort: filters.sort });
  if (search) query.set('search', search);
  if (filters.type) query.set('type', filters.type);
  if (filters.category) query.set('category', filters.category);
  if (period === 'month') query.set('month', month);
  if (period === 'dates' && filters.from) query.set('from', filters.from);
  if (period === 'dates' && filters.to) query.set('to', filters.to);
  const path = `/transactions?${query}`;
  const { data, error, loading, refreshing, reload } = useLoad(path);

  useEffect(() => setLimit(PAGE_SIZE), [path, onlyReview]);

  const change = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });
  const review = data?.filter((item) => item.needsReview) ?? [];
  const visible = onlyReview ? review : data ?? [];
  const filtered = Boolean(search || filters.type || filters.category || (period === 'dates' && (filters.from || filters.to)));
  const sum = (type) =>
    visible.filter((item) => item.type === type).reduce((total, item) => total + item.amountPaise, 0);

  function clear() {
    setFilters({ ...NO_FILTERS, sort: filters.sort });
    setSearch('');
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transactions</h1>
          <p className="muted">Search, correct and add your payments</p>
        </div>
        {period === 'month' && <MonthPicker />}
      </div>

      <section className="card filters" aria-label="Filters">
        <label className="search">
          <span className="hidden">Search</span>
          <Search aria-hidden="true" />
          <input
            type="search"
            name="search"
            maxLength={100}
            placeholder="Search description, merchant, notes or tag"
            value={filters.search}
            onChange={change}
          />
        </label>
        <Segmented
          label="Period"
          options={[['month', 'Month'], ['all', 'All time'], ['dates', 'Dates']]}
          value={period}
          onChange={setPeriod}
        />
        <select name="type" aria-label="Type" value={filters.type} onChange={change}>
          <option value="">Income and expenses</option>
          <option value="CREDIT">Only income</option>
          <option value="DEBIT">Only expenses</option>
        </select>
        <select name="category" aria-label="Category" value={filters.category} onChange={change}>
          <option value="">All categories</option>
          {categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <label className="sort">
          <ArrowUpDown aria-hidden="true" />
          <span className="hidden">Sort by</span>
          <select name="sort" value={filters.sort} onChange={change}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
            <option value="lowest">Lowest amount</option>
          </select>
        </label>
        {period === 'dates' && (
          <div className="date-range">
            <label>
              <span>From</span>
              <input type="date" name="from" max={filters.to || undefined} value={filters.from} onChange={change} />
            </label>
            <label>
              <span>To</span>
              <input type="date" name="to" min={filters.from || undefined} value={filters.to} onChange={change} />
            </label>
          </div>
        )}
      </section>

      <div className="toolbar">
        <Segmented
          label="Show"
          options={[[false, 'All'], [true, `Needs review (${review.length})`]]}
          value={onlyReview}
          onChange={setOnlyReview}
        />
        {visible.length > 0 && (
          <p className="muted">
            {plural(visible.length, 'transaction')}: {formatRupees(sum('CREDIT'))} in, {formatRupees(sum('DEBIT'))} out
          </p>
        )}
      </div>

      <FormError message={actionError} />
      {loading && <Loading cards={1} />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.length === 0 && filtered && (
        <EmptyState icon={SearchX} title="Nothing matches these filters" text="Try another word, category or period.">
          <button type="button" className="secondary" onClick={clear}>
            Clear filters
          </button>
        </EmptyState>
      )}
      {data?.length === 0 && !filtered && (
        <EmptyState
          icon={ReceiptText}
          title="No transactions here yet"
          text="Upload a bank statement, or add a payment by hand."
        >
          <Link className="button" to="/upload">
            <CloudUpload aria-hidden="true" /> Upload statement
          </Link>
          <button type="button" className="secondary" onClick={() => openTransaction()}>
            <Plus aria-hidden="true" /> Add transaction
          </button>
        </EmptyState>
      )}
      {data?.length > 0 && visible.length === 0 && (
        <EmptyState icon={ReceiptText} title="Nothing left to review" text="Every category here is confirmed or certain enough." />
      )}

      {visible.length > 0 && (
        <section className={refreshing ? 'card list-card refreshing' : 'card list-card'}>
          <ul>
            {visible.slice(0, limit).map((item) => (
              <Row key={item.id} item={item} onError={setActionError} />
            ))}
          </ul>
          {visible.length > limit && (
            <button type="button" className="secondary show-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, visible.length - limit)} more
            </button>
          )}
        </section>
      )}
    </>
  );
}
