'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import EmptyState from '../../components/EmptyState';
import { deleteCheck, listChecksPaged, type CheckSummary } from '../../lib/api';
import { formatDate } from '../../lib/formatters';

const PAGE_SIZE = 10;

export default function SavedChecksPage() {
  const isSharedDemo = process.env.NEXT_PUBLIC_SHARED_DEMO === 'true';
  const [items, setItems] = useState<CheckSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listChecksPaged({ limit: PAGE_SIZE, offset, q: submittedQuery })
      .then(data => {
        if (active) {
          setItems(data.items);
          setTotal(data.total);
        }
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load saved reviews.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [offset, submittedQuery]);

  const remove = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await deleteCheck(id);
      setItems(current => current.filter(item => item.id !== id));
      setTotal(current => Math.max(0, current - 1));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete this review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="page-shell review-shell">
      <div className="review-titlebar">
        <div>
          <span className="eyebrow">{isSharedDemo ? 'SHARED DEMO HISTORY' : 'LOCAL HISTORY'}</span>
          <h1>Saved reviews</h1>
          <p>{isSharedDemo ? 'Reports are visible to every visitor and can be deleted by anyone.' : 'Reviews are stored in your local SQLite database until you delete them.'}</p>
        </div>
        <Link className="button button-primary" href="/checks/new">New review <span aria-hidden="true">→</span></Link>
      </div>
      <form
        className="saved-search"
        onSubmit={event => {
          event.preventDefault();
          setOffset(0);
          setSubmittedQuery(query);
        }}
      >
        <input
          type="search"
          aria-label="Search saved reviews"
          placeholder="Search by review ID, company, URL, or filename…"
          value={query}
          onChange={event => setQuery(event.currentTarget.value)}
        />
        <button type="submit" className="button button-secondary">Search</button>
        {submittedQuery && (
          <button
            type="button"
            className="button button-quiet"
            onClick={() => {
              setQuery('');
              setSubmittedQuery('');
              setOffset(0);
            }}
          >
            Clear
          </button>
        )}
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading && (
        <div className="progress-card" role="status">
          <span className="spinner" />
          <div>
            <strong>Loading saved reviews</strong>
            <p>{isSharedDemo ? 'Reading shared demo history from the API.' : 'Reading local review history from the API.'}</p>
          </div>
        </div>
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState
          title={submittedQuery ? 'No matching saved reviews' : 'No saved reviews yet'}
          message={submittedQuery ? 'Try another search term or clear the filter.' : 'Start a new review or explore the synthetic demo to create your first evidence record.'}
        />
      )}
      {!loading && items.length > 0 && (
        <>
          <div className="saved-list">
            {items.map(item => (
              <article className="panel saved-card" key={item.id}>
                <div className="saved-meta">
                  <div className="saved-top">
                    <span className={`state-pill status-${item.status}`}>{item.status}</span>
                    <code>{item.id}</code>
                  </div>
                  <p>Created {formatDate(item.created_at)} · {item.source_count} source{item.source_count === 1 ? '' : 's'}</p>
                  {item.error && <p className="form-error">{item.error}</p>}
                </div>
                <div className="saved-actions">
                  <Link className="button button-secondary" href={`/checks/${encodeURIComponent(item.id)}`}>Open review →</Link>
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label={`Delete review ${item.id}`}
                    disabled={busyId === item.id}
                    onClick={() => void remove(item.id)}
                  >
                    ⌫
                  </button>
                </div>
              </article>
            ))}
          </div>
          {total > PAGE_SIZE && (
            <div className="pagination-bar">
              <span className="tiny-note">
                Showing {offset + 1}–{offset + items.length} of {total}
              </span>
              <div className="saved-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={offset === 0}
                  onClick={() => setOffset(current => Math.max(0, current - PAGE_SIZE))}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={offset + items.length >= total}
                  onClick={() => setOffset(current => current + PAGE_SIZE)}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
