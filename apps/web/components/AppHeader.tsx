import Link from "next/link";

export default function AppHeader() {
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="RoleProof home">
        <span className="brand-mark">R</span>
        <span>
          roleproof<span className="brand-dot">.</span>
        </span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/demo">Demo</Link>
        <Link href="/checks/new">New check</Link>
        <Link href="/checks">Saved reviews</Link>
        <Link href="/methodology">Methodology</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
      <Link className="header-cta" href="/checks/new">
        Start a check <span aria-hidden="true">↗</span>
      </Link>
    </header>
  );
}
