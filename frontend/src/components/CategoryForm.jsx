import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import { plural } from '../format.js';
import Drawer from './Drawer.jsx';
import { FormError } from './States.jsx';
import { useSave } from './useSave.js';

// Used for both adding (no `category`) and editing.
export default function CategoryForm({ category, onSaved, onClose }) {
  const { showToast } = useApp();
  const [name, setName] = useState(category?.name ?? '');
  const [words, setWords] = useState(category?.words.join(', ') ?? '');
  const { error, saving, save } = useSave();

  async function submit(event) {
    event.preventDefault();
    const body = { name, words: words.split(',').map((word) => word.trim()).filter(Boolean) };
    let saved;
    const done = await save(async () => {
      saved = category ? await api.put(`/categories/${category.id}`, body) : await api.post('/categories', body);
    });
    if (!done) return;
    const moved = saved.moved > 0 ? `, ${plural(saved.moved, 'payment')} moved` : '';
    const kept = saved.kept > 0 ? `, ${saved.kept} you sorted before stay` : '';
    showToast(`${saved.name} saved${moved}${kept}`);
    onClose();
    onSaved?.(saved.name);
  }

  return (
    <Drawer title={category ? `Edit ${category.name}` : 'New category'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          <span>Name</span>
          <input maxLength={40} placeholder="Gym" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
        </label>
        <label>
          <span>Words to look for (optional, separated by commas)</span>
          <input placeholder="gym, cult fit" value={words} onChange={(event) => setWords(event.target.value)} />
        </label>
        <p className="muted">
          Payments with one of these words go here, old ones and new ones. Payments you sorted yourself stay where they are.
        </p>
        <FormError message={error} />
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save category'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Drawer>
  );
}
