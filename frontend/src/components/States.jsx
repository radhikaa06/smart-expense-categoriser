import { CircleAlert, RotateCw } from 'lucide-react';

// Grey shapes in the size of the real content, so the page does not jump.
export function Loading({ cards = 4 }) {
  return (
    <div role="status">
      <span className="hidden">Loading</span>
      <div className="skeleton-row" aria-hidden="true">
        {Array.from({ length: cards }, (_, index) => (
          <span key={index} className="skeleton" />
        ))}
      </div>
      <span className="skeleton tall" aria-hidden="true" />
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card state" role="alert">
      <span className="tile large danger">
        <CircleAlert aria-hidden="true" />
      </span>
      <h2>This page could not load</h2>
      <p>{message}</p>
      <button type="button" className="secondary" onClick={onRetry}>
        <RotateCw aria-hidden="true" /> Try again
      </button>
    </div>
  );
}

// `children` is the button or link that starts the first step.
export function EmptyState({ icon: Icon, title, text, children }) {
  return (
    <div className="card state">
      <span className="tile large">
        <Icon aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

// A short error next to a form. Renders nothing when there is no message.
export function FormError({ message }) {
  return message ? (
    <p className="form-error" role="alert">
      <CircleAlert aria-hidden="true" /> {message}
    </p>
  ) : null;
}
