"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Swarm" },
  { href: "/banks", label: "Banks" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/live", label: "Live" },
  { href: "/join", label: "Contribute" },
];

function BrandMark() {
  return (
    <span className="mark" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <circle cx="5" cy="6" r="2.4" fill="var(--accent)" />
        <circle cx="18.5" cy="5" r="2.4" fill="var(--accent-2)" />
        <circle cx="12" cy="13.5" r="2.8" fill="var(--accent)" />
        <circle cx="19" cy="19" r="2" fill="var(--accent-2)" />
        <circle cx="4.5" cy="18.5" r="2" fill="var(--accent)" />
        <path
          d="M6.5 8l4 4M16.5 6.5l-3 5M6 17l4.5-2.5M17.3 17.5l-3.5-2.5"
          stroke="var(--muted)"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}

export default function Nav({
  brandName,
  attribution,
  docsUrl,
}: {
  brandName: string;
  attribution: string;
  docsUrl?: string;
}) {
  const pathname = usePathname();
  return (
    <header className="site">
      <div className="inner">
        <Link className="brand" href="/">
          <BrandMark />
          <span>{brandName}</span>
          <span className="attribution">{attribution}</span>
        </Link>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={pathname === n.href ? "active" : undefined}
              aria-current={pathname === n.href ? "page" : undefined}
            >
              {n.label}
            </Link>
          ))}
          {docsUrl && <a href={docsUrl}>Docs</a>}
        </nav>
      </div>
    </header>
  );
}
