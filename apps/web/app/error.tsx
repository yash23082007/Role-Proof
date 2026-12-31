'use client';
import Link from 'next/link';

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="wrap content stack">
      <h1>This page couldn’t load</h1>
      <p role="alert">Try again or check review history for a saved copy.</p>
      <div className="row">
        <button className="btn" onClick={reset}>Try again</button>
        <Link href="/checks">Review history</Link>
        <Link href="/">Return home</Link>
      </div>
    </main>
  );
}
