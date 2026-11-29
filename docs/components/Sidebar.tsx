"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { SECTIONS, type NavEntry } from "@/lib/types";

/** Static hosts may serve "/page/" or "/page"; compare both the same way. */
const normalize = (p: string) => p.replace(/\/+$/, "") || "/";

/** Section navigation with title search. Collapses behind a toggle on small screens. */
export default function Sidebar({ nav }: { nav: NavEntry[] }) {
  const pathname = normalize(usePathname());
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = needle
      ? nav.filter((e) => `${e.title} — ${e.description}`.toLowerCase().includes(needle))
      : nav;
    return SECTIONS.map((section) => ({
      section,
      entries: visible.filter((e) => e.section === section),
    })).filter((g) => g.entries.length > 0);
  }, [nav, query]);

  return (
    <aside className={open ? "sidebar open" : "sidebar"}>
      <button
        type="button"
        className="sidebar-toggle"
        aria-expanded={open}
        aria-controls="sidebar-panel"
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide navigation" : "Browse documentation"}
      </button>
      <div className="sidebar-panel" id="sidebar-panel">
        <input
          type="search"
          className="sidebar-search"
          placeholder="Search pages…"
          aria-label="Search documentation pages"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <nav aria-label="Documentation">
          {groups.map((g) => (
            <div className="nav-group" key={g.section}>
              <p className="nav-heading">{g.section}</p>
              <ul>
                {g.entries.map((e) => {
                  const active = normalize(e.path) === pathname;
                  return (
                    <li key={e.path}>
                      <Link
                        href={e.path}
                        className={active ? "active" : undefined}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpen(false)}
                      >
                        {e.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {groups.length === 0 && (
            <p className="nav-empty">No page matches &ldquo;{query.trim()}&rdquo;.</p>
          )}
        </nav>
      </div>
    </aside>
  );
}
