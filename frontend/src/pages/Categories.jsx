import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import CategoryIcon from '../components/CategoryIcon.jsx';
import Drawer from '../components/Drawer.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useSave } from '../components/useSave.js';
import { plural } from '../format.js';
import { useLoad } from '../useLoad.js';

function DeleteDrawer({ category, onClose }) {
  const { categories, showToast } = useApp();
  const [moveTo, setMoveTo] = useState('Other');
  const { error, saving, save } = useSave();

  async function submit(event) {
    event.preventDefault();
    if (await save(() => api.delete(`/categories/${category.id}?${new URLSearchParams({ moveTo })}`))) {
      showToast(`${category.name} deleted`);
      onClose();
    }
  }

  return (
    <Drawer title={`Delete ${category.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p>
          No payment is deleted. {category.count > 0 && `${plural(category.count, 'payment')} will move to another category.`}
        </p>
        <label>
          <span>Move its payments to</span>
          <select value={moveTo} onChange={(event) => setMoveTo(event.target.value)}>
            {categories
              .filter((name) => name !== 'Income' && name !== category.name)
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
        <p className="muted">Its recurring payments move too. Its budgets and words are removed.</p>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Deleting…' : 'Delete category'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Keep it
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export default function Categories() {
  const { openCategory } = useApp();
  const { data, error, loading, reload } = useLoad('/categories');
  const [deleting, setDeleting] = useState(null);
  const addButton = (
    <button type="button" onClick={() => openCategory()}>
      <Plus aria-hidden="true" /> New category
    </button>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Categories</h1>
          <p className="muted">Make your own, next to the ones the app knows</p>
        </div>
        {data?.own.length > 0 && addButton}
      </div>
      {loading && <Loading cards={2} />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.own.length === 0 && (
        <EmptyState
          icon={Tags}
          title="No own categories yet"
          text="Add one for something you want to follow, for example Gym, Rent or Pets. Only you can see it."
        >
          {addButton}
        </EmptyState>
      )}
      {data?.own.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Your categories</h2>
          </div>
          <ul className="rows">
            {data.own.map((category) => (
              <li key={category.id}>
                <CategoryIcon category={category.name} />
                <div className="row-text">
                  <strong>{category.name}</strong>
                  <span className="muted">{plural(category.count, 'payment')}</span>
                  {category.words.length > 0 && (
                    <span className="tags">
                      {category.words.map((word) => (
                        <span key={word}>{word}</span>
                      ))}
                    </span>
                  )}
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit ${category.name}`}
                    title="Edit"
                    onClick={() => openCategory({ category })}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${category.name}`}
                    title="Delete"
                    onClick={() => setDeleting(category)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        <section className="card">
          <div className="card-head">
            <h2>Built-in categories</h2>
          </div>
          <ul className="built-in">
            {data.builtIn.map(({ name, count }) => (
              <li key={name}>
                <CategoryIcon category={name} />
                <div className="row-text">
                  <strong>{name}</strong>
                  <span className="muted">{plural(count, 'payment')}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small-text">The app can pick these by itself, so they cannot be renamed or deleted.</p>
        </section>
      )}
      {deleting && <DeleteDrawer category={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}
