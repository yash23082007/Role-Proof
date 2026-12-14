'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import EmptyState from '../../components/EmptyState';
import { deleteCheck, listChecks } from '../../lib/api';
import { formatDate } from '../../lib/formatters';

type CheckSummary = Awaited<ReturnType<typeof listChecks>>[number];

export default function SavedChecksPage() {
  const isSharedDemo = process.env.NEXT_PUBLIC_SHARED_DEMO === 'true';
  const [items, setItems] = useState<CheckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listChecks()
      .then(data => { if (active) setItems(data); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load saved reviews.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const remove = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await deleteCheck(id);
      setItems(current => current.filter(item => item.id !== id));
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
        <EmptyState title="No saved reviews yet" message="Start a new review or explore the synthetic demo to create your first evidence record." />
      )}
      {!loading && items.length > 0 && (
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
      )}
    </main>
  );
}
