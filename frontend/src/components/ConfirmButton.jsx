import { Trash2 } from 'lucide-react';
import { useState } from 'react';

// Delete needs two clicks: the bin first, then the word.
export default function ConfirmButton({ label, disabled, onConfirm }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" className="icon-button" aria-label={label} title={label} onClick={() => setAsking(true)}>
        <Trash2 aria-hidden="true" />
      </button>
    );
  }
  return (
    <span className="confirm">
      <button type="button" className="small danger" disabled={disabled} autoFocus onClick={onConfirm}>
        Delete
      </button>
      <button type="button" className="small secondary" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}
