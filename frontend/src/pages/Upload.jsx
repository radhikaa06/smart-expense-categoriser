import { CloudUpload, Download, FileCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../AppContext.js';
import { FormError } from '../components/States.jsx';

const MAX_BYTES = 4 * 1024 * 1024;

function saveFile(name, text) {
  // The mark at the start tells Excel that the text is UTF-8.
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Upload() {
  const { setMonth } = useApp();
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');

  function choose(event) {
    setFile(event.target.files[0] ?? null);
    setResult(null);
    setError(null);
    setNeedsPassword(false);
    setPassword('');
  }

  // Used by both buttons: checks the size, sends the file and shows any error.
  async function send(path) {
    if (file.size > MAX_BYTES) {
      setError('This file is larger than 4 MB. Download a shorter period and try again.');
      return null;
    }

    setUploading(true);
    setError(null);
    const body = new FormData();
    if (password) body.append('password', password);
    body.append('file', file);
    try {
      return await api.post(path, body);
    } catch (failure) {
      if (failure.code === 'PDF_PASSWORD') setNeedsPassword(true);
      setError(failure.message);
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setResult(null);
    const summary = await send('/transactions/import');
    if (!summary) return;
    setResult(summary);
    if (summary.imported > 0) {
      // Show the newest month of the new data on the other pages.
      const [newest] = await api.get('/reports/months').catch(() => []);
      if (newest) setMonth(newest);
    }
  }

  async function downloadCsv() {
    const converted = await send('/transactions/convert');
    if (converted) saveFile(`${file.name.replace(/\.[^.]+$/, '')}-converted.csv`, converted.csv);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Upload statement</h1>
          <p className="muted">The app adds new rows, skips repeated ones and picks a category for each</p>
        </div>
      </div>

      <form className="card" onSubmit={submit}>
        {/* The invisible file input covers the whole box, so a click and a
            dropped file both reach it. */}
        <label
          className={dragging ? 'drop-box dragging' : 'drop-box'}
          onDragEnter={() => setDragging(true)}
          onDragLeave={() => setDragging(false)}
          onDrop={() => setDragging(false)}
        >
          {file ? <FileCheck aria-hidden="true" /> : <CloudUpload aria-hidden="true" />}
          <span className="drop-title">
            {file ? file.name : 'Choose your statement, or drop it here'}
          </span>
          <span className="muted">{file ? 'Click to choose another file' : 'PDF, Excel or CSV, up to 4 MB'}</span>
          <input type="file" accept=".pdf,.xlsx,.xls,.csv,.txt" onChange={choose} />
        </label>
        <p className="muted">
          Upload the original statement from your bank, PhonePe or BHIM. The app finds the
          transactions itself and skips the ones you already added.
        </p>
        {needsPassword && (
          <label>
            PDF password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              autoFocus
            />
            <span className="muted">Used once to open this file. It is not saved.</span>
          </label>
        )}
        <FormError message={error} />
        <div className="upload-actions">
          <button type="submit" disabled={!file || uploading}>
            {uploading ? 'Reading the file…' : 'Upload statement'}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={downloadCsv}
            disabled={!file || uploading}
          >
            <Download aria-hidden="true" /> Only convert to CSV
          </button>
        </div>
      </form>

      {result && (
        <section className="card" aria-live="polite">
          <h2>
            {result.imported > 0
              ? `${result.imported} new ${result.imported === 1 ? 'transaction' : 'transactions'} added`
              : 'Nothing new was added'}
          </h2>
          <ul className="counts">
            <li>
              <strong>{result.totalRows}</strong> rows in the file
            </li>
            <li>
              <strong>{result.duplicates}</strong> already added before, skipped
            </li>
            <li>
              <strong>{result.failed}</strong> could not be read
            </li>
            {result.notPaid > 0 && (
              <li>
                <strong>{result.notPaid}</strong> failed payments, left out
              </li>
            )}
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
