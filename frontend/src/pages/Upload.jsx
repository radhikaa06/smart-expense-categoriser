import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { FormError } from '../components/States.jsx';

const MAX_BYTES = 4 * 1024 * 1024;

export default function Upload({ onImported }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);

  function choose(event) {
    setFile(event.target.files[0] ?? null);
    setResult(null);
    setError(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (file.size > MAX_BYTES) {
      setError('This file is larger than 4 MB. Download a shorter period and try again.');
      return;
    }

    setUploading(true);
    setError(null);
    setResult(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const summary = await api.post('/transactions/import', body);
      setResult(summary);
      if (summary.imported > 0) onImported();
    } catch (failure) {
      setError(failure.message);
    }
    setUploading(false);
  }

  return (
    <>
      <div className="page-head">
        <h1>Upload statement</h1>
      </div>

      <form className="card" onSubmit={submit}>
        <label>
          <span>Bank statement (.csv, up to 4 MB)</span>
          <input type="file" accept=".csv,text/csv" onChange={choose} />
        </label>
        <p className="muted">
          The first row must have these column names: <strong>Date</strong>,{' '}
          <strong>Description</strong>, <strong>Reference No</strong> (optional),{' '}
          <strong>Debit</strong>, <strong>Credit</strong>. You can upload the same file again;
          repeated transactions are skipped.
        </p>
        <FormError message={error} />
        <button type="submit" disabled={!file || uploading}>
          {uploading ? 'Uploading…' : 'Upload statement'}
        </button>
      </form>

      {result && (
        <section className="card" aria-live="polite">
          <h2>
            {result.imported > 0
              ? `${result.imported} new ${result.imported === 1 ? 'transaction' : 'transactions'} added`
              : 'Nothing new was added'}
          </h2>
          <ul className="plain">
            <li>{result.totalRows} rows in the file</li>
            <li>{result.duplicates} already added before, skipped</li>
            <li>{result.failed} could not be read</li>
          </ul>

          {result.errors.length > 0 && (
            <>
              <h3>Rows to fix</h3>
              <ul className="row-errors">
                {result.errors.map((item) => (
                  <li key={item.row}>
                    <strong>Line {item.row}</strong> {item.message}
                  </li>
                ))}
              </ul>
              {result.failed > result.errors.length && (
                <p className="muted">
                  Showing the first {result.errors.length} of {result.failed}.
                </p>
              )}
              <p className="muted">
                Correct these lines in the file and upload it again. Rows already added will not
                repeat.
              </p>
            </>
          )}

          <Link className="button" to="/transactions">
            Review transactions
          </Link>
        </section>
      )}
    </>
  );
}
