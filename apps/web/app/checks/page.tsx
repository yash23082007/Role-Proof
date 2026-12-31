'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { listChecksPaged, type CheckSummary } from '../../lib/api';
import { formatDate } from '../../lib/formatters';
import { missing } from '../../lib/evidence';
import { DeleteDialog } from '../../components/ReviewTools';
const size = 10;
function title(item: CheckSummary) {
  return [item.role, item.company].filter((v) => v && v !== missing).join(' — ') || 'Opportunity review';
}
export default function History() {
  const [query, setQuery] = useState(''),
    [sort, setSort] = useState('newest'),
    [offset, setOffset] = useState(0);
  const [items, setItems] = useState<CheckSummary[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<CheckSummary>(),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    const timer = setTimeout(
      () =>
        listChecksPaged({ limit: size, offset, q: query, sort })
          .then((data) => {
            if (active) {
              setItems(data.items);
              setTotal(data.total);
              if (!data.items.length && offset) setOffset(Math.max(0, offset - size));
            }
          })
          .catch((e) => {
            if (active) setError(e.message);
          })
          .finally(() => {
            if (active) setLoading(false);
          }),
      180,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [offset, query, sort, revision]);
  return (
    <main className="history">
      <div className="mast dark">
        <div className="wrap between">
          <div>
            <small>SQLite archive</small>
            <h1>Review history</h1>
            <p>
              {process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true'
                ? 'Your history cookie expires 30 days after your first review. Export or delete reports before it expires.'
                : 'Anyone with access to this server can view and delete saved reports.'}
            </p>
          </div>
          <code>
            {total} saved {total === 1 ? 'dossier' : 'dossiers'}
          </code>
        </div>
      </div>
      <div className="wrap content">
        <div className="between search">
          <input
            aria-label="Search saved reviews"
            type="search"
            value={query}
            maxLength={120}
            placeholder="Search by company, role, file or report ID…"
            onChange={(e) => {
              setQuery(e.target.value);
              setOffset(0);
            }}
          />
          <label>
            Sort by{' '}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setOffset(0);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        {error ? (
          <p role="alert">
            {error} <button onClick={() => setRevision((n) => n + 1)}>Retry</button>
          </p>
        ) : loading ? (
          <p role="status">Loading saved reviews…</p>
        ) : !total ? (
          <section className="paper pad">
            <h2>{query ? 'No matching reviews' : 'No saved reviews yet'}</h2>
            {query ? (
              <button className="link" onClick={() => setQuery('')}>
                Clear search
              </button>
            ) : (
              <p>
                <Link href="/checks/new">Review an opportunity</Link> or{' '}
                <Link href="/demo">explore the public demo</Link>.
              </p>
            )}
          </section>
        ) : (
          <>
            {items.map((item) => (
              <article
                key={item.id}
                className={'paper pad record between ' + (item.attention_count ? 'flagged' : '')}
              >
                <div>
                  <code>
                    {item.id}　·　{formatDate(item.created_at)}
                  </code>
                  <h2>{title(item)}</h2>
                  <p>{item.error || item.highlight || item.stage.replaceAll('_', ' ')}</p>
                  <div className="row">
                    <span className={'badge ' + (item.attention_count ? 'attention' : '')}>
                      {item.finding_count} {item.finding_count === 1 ? 'finding' : 'findings'}
                    </span>
                    <span className="badge">{item.question_count} open questions</span>
                    {item.status !== 'completed' && <code>{item.status}</code>}
                  </div>
                </div>
                <div className="row">
                  <Link className="btn small" href={'/checks/' + item.id}>
                    Open report
                  </Link>
                  <button
                    aria-label={'Delete review ' + item.id}
                    className="btn small delete"
                    onClick={() => setTarget(item)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
            <div className="between">
              <code>
                {offset + 1}–{offset + items.length} of {total} reviews
              </code>
              {total > size && (
                <div className="filters">
                  <button disabled={!offset} onClick={() => setOffset(offset - size)}>
                    Previous
                  </button>
                  <button disabled={offset + size >= total} onClick={() => setOffset(offset + size)}>
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        )}
        {target && (
          <DeleteDialog
            id={target.id}
            title={title(target)}
            counts={[
              target.claim_count,
              target.source_count,
              target.finding_count,
              target.question_count,
            ]}
            onClose={() => setTarget(undefined)}
            onDeleted={() => {
              setTarget(undefined);
              setRevision((n) => n + 1);
            }}
          />
        )}
      </div>
    </main>
  );
}
