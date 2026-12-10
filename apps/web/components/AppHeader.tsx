'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/demo", label: "Demo" },
  { href: "/checks/new", label: "New check" },
  { href: "/checks", label: "Saved reviews" },
  { href: "/methodology", label: "Methodology" },
  { href: "/privacy", label: "Privacy" },
];

export default function AppHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="RoleProof home">
        <span className="brand-mark">R</span>
        <span>
          roleproof<span className="brand-dot">.</span>
        </span>
      </Link>
      <nav aria-label="Main navigation">
        {navItems.map((item) => {
          const isActive =
            item.href === "/checks"
              ? pathname === "/checks" || (pathname.startsWith("/checks/") && pathname !== "/checks/new")
              : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={isActive ? "active" : undefined}
              aria-current={isActive ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Link className="header-cta" href="/checks/new">
        Start a check <span aria-hidden="true">↗</span>
      </Link>
    </header>
  );
}
