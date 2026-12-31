'use client';
import { useState } from 'react';
import { CircleHelp, FileSearch } from 'lucide-react';
import Link from 'next/link';
import { demoSampleReport as sample } from '../lib/demo-data';
export default function EvidenceBoard() {
  const [tab, setTab] = useState(0);
  return (
    <article className="board paper">
      <div className="dark between">
        <span>
          <code>{sample.id}</code>　·　Sample dossier
        </span>
        <time>26 Dec 2026</time>
      </div>
      <div className="board-title">
        <div className="between">
          <h2>Junior Product Research Intern</h2>
          <code>4 sources · 5 open questions</code>
        </div>
        <p>Northbridge Applied Labs · Remote / Toronto, ON</p>
        <div className="tabs">
          {['Finding', 'Source excerpts', 'Open questions'].map((name, i) => (
            <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
              <span className="long">{name}</span>
              <span className="short">{['Finding', 'Excerpt', 'Question'][i]}</span>
              <span className="desktop">{[' (R-CONFLICT-01)', ' (2)', ' (5)'][i]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="board-content">
        {tab === 0 ? (
          <>
            <div className="pair contacts">
              <div>
                Contact email <code>(SRC-002)</code>
                <p>talent.northbridge@gmail.com</p>
              </div>
              <div>
                Application URL <code>(SRC-001)</code>
                <p>northbridge-apply.example/intern</p>
              </div>
            </div>
            <div className="finding conflict">
              <div className="between">
                <code>R-CONFLICT-01</code>
                <span className="badge">Inconsistent information</span>
              </div>
              <h3>Compensation terms differ across supplied documents</h3>
              <p>
                The recruiter offers a $2,400 monthly stipend. The brief describes an unpaid six-week
                trial before a stipend review.
              </p>
            </div>
            <div className="question row">
              <CircleHelp />
              <code>Q-02</code>
              {sample.questions[1].text}
            </div>
          </>
        ) : tab === 1 ? (
          sample.sources.slice(0, 2).map((s) => (
            <div key={s.id}>
              <code>{s.filename}</code>
              <blockquote>{s.excerpt}</blockquote>
            </div>
          ))
        ) : (
          sample.questions.map((q, i) => (
            <div className="question row" key={i}>
              <code>Q-0{i + 1}</code>
              {q.text}
            </div>
          ))
        )}
        <Link className="btn secondary mobile" href="/demo#overview">
          <FileSearch />
          Inspect full evidence lens
        </Link>
      </div>
    </article>
  );
}
