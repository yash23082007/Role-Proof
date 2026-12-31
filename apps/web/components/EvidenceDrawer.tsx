'use client';

import { useEffect, useRef } from 'react';
import type { Source } from '../lib/schemas';
import SourceBadge from './SourceBadge';
import { formatDate } from '../lib/formatters';

function renderHighlightedExcerpt(excerpt: string, highlightText?: string) {
  if (!highlightText || !excerpt) return excerpt;
  const candidates = [
    highlightText,
    ...highlightText
      .split(/·|\n/)
      .map((part) => part.replace(/^[^:]{1,40}:\s*/, '').trim())
      .filter((part) => part.length >= 4),
  ];
  const lowerExcerpt = excerpt.toLowerCase();
  for (const candidate of candidates) {
    const idx = lowerExcerpt.indexOf(candidate.toLowerCase());
    if (idx !== -1) {
      return (
        <>
          {excerpt.slice(0, idx)}
          <mark className="evidence-highlight">{excerpt.slice(idx, idx + candidate.length)}</mark>
          {excerpt.slice(idx + candidate.length)}
        </>
      );
    }
  }
  return excerpt;
}

export default function EvidenceDrawer({
  source,
  highlightText,
  sourceNumber,
  onClose,
}: {
  source: Source | null;
  highlightText?: string;
  sourceNumber?: number;
  onClose: () => void;
}) {
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!source) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [source, onClose]);

  if (!source) return null;
  const sourceTitle = source.filename || source.url || 'Text supplied in this review';
  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        className="evidence-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-title"
      >
        <div className="drawer-heading">
          <div>
            <span className="eyebrow">
              {sourceNumber ? `SOURCE ${String(sourceNumber).padStart(2, '0')}` : 'SOURCE RECORD'}
            </span>
            <h2 id="evidence-title">Evidence details</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            aria-label="Close evidence"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <SourceBadge status={source.status} />
        <p className="source-url">{sourceTitle}</p>
        <dl className="source-meta">
          <dt>Type</dt>
          <dd>{source.kind.replaceAll('_', ' ')}</dd>
          <dt>Checked</dt>
          <dd>{formatDate(source.retrieved_at)}</dd>
          {typeof source.char_count === 'number' && source.char_count > 0 && (
            <>
              <dt>Characters</dt>
              <dd>{source.char_count.toLocaleString()}</dd>
            </>
          )}
        </dl>
        <h3>What was observed</h3>
        <p>{source.detail}</p>
        {source.excerpt && (
          <>
            <h3>Excerpt</h3>
            <blockquote>{renderHighlightedExcerpt(source.excerpt, highlightText)}</blockquote>
          </>
        )}
      </aside>
    </div>
  );
}
