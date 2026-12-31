'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, X, Moon, Sun, ArrowLeft } from 'lucide-react';
export function Navigation({ full = false }: { full?: boolean }) {
  const path = usePathname();
  return (
    <nav>
      {full && <Link href="/#how">How it works</Link>}
      {[
        ['/demo', 'Public demo'],
        ['/methodology', 'Methodology'],
        ['/privacy', 'Privacy & trust'],
        ['/checks', 'Review history'],
      ].map(([href, text]) => (
        <Link href={href} key={href} aria-current={path === href ? 'page' : undefined}>
          {text}
        </Link>
      ))}
    </nav>
  );
}
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="RoleProof home">
      <svg viewBox="0 0 32 32" fill="none" width="28" height="28" aria-hidden="true">
        <rect x="2" y="2" width="28" height="28" rx="3" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9 24 16 9l7 15" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="16" cy="9" r="2.6" fill="currentColor" />
        <path d="M6 18h20" stroke="#db6716" strokeWidth="2" />
      </svg>
      <span>
        RoleProof<small>THE EVIDENCE DESK</small>
      </span>
    </Link>
  );
}
export default function AppHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false),
    [dark, setDark] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [path]);
  useEffect(() => {
    try {
      setDark(localStorage.getItem('roleproof-theme') === 'dark');
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  if (path.startsWith('/checks/') && path != '/checks/new') return null;
  const intake = path === '/checks/new';
  return (
    <header
      className={'header ' + (intake ? 'intake-header' : path === '/checks' ? 'history-header' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <div className="wrap between">
        <div className="row">
          {intake && (
            <Link className="row" href="/checks">
              <ArrowLeft />
              Review history
            </Link>
          )}
          <Brand />
          {path === '/checks' && (
            <Link href="/" className="short history-home">
              Review History
            </Link>
          )}
        </div>
        <div className={'mainnav ' + (open ? 'shown' : '')} onClick={() => setOpen(false)} id="links">
          <Navigation full />
          <Link className="btn mobile" href="/checks/new">
            Review an opportunity
          </Link>
        </div>
        <div className="row">
          <button
            aria-label={'Switch to ' + (dark ? 'light' : 'dark') + ' theme'}
            className="icon"
            onClick={() => {
              setDark(!dark);
              try {
                localStorage.setItem('roleproof-theme', dark ? 'light' : 'dark');
              } catch {}
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {path === '/checks' && (
            <Link href="/checks/new" className="short btn small">
              New review
            </Link>
          )}
          {intake ? (
            <Link href="/privacy">Privacy &amp; storage notice</Link>
          ) : (
            <Link className="btn small desktop" href="/checks/new">
              Review an opportunity
            </Link>
          )}
          {!intake && (
            <button
              className="mobile icon"
              aria-label="Menu"
              aria-controls="links"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
