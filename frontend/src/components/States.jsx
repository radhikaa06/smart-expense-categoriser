import { Link } from 'react-router-dom';

export function Loading() {
  return (
    <p className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      Loading…
    </p>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state" role="alert">
      <p>{message}</p>
      <button type="button" className="secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function EmptyState({ title, children, linkTo, linkText }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      <p>{children}</p>
      {linkTo && (
        <Link className="button" to={linkTo}>
          {linkText}
        </Link>
      )}
    </div>
  );
}

// A short error next to a form. Renders nothing when there is no message.
export function FormError({ message }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}
