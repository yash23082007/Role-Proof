import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="wrap content stack">
      <small>404</small>
      <h1>Page not found</h1>
      <p>Check the address or find your saved report in review history.</p>
      <div className="row">
        <Link className="btn" href="/checks">Review history</Link>
        <Link href="/">Return home</Link>
      </div>
    </main>
  );
}
