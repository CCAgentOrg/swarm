"use client";

import { useMemo, useState } from "react";
import { relativeTime } from "../lib/relative-time";

export interface BankRow {
  bankId: string;
  name: string;
  country: string;
  cardTypesCovered: number;
  score: number;
  published: number;
  total: number;
  lastVerifiedAt: string | null;
}

/** Client-side filter over the swarm-verified bank directory. */
export default function BankTable({ rows }: { rows: BankRow[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(needle) || r.bankId.includes(needle),
    );
  }, [q, rows]);

  return (
    <>
      <div className="filterbar">
        <input
          type="search"
          placeholder="Filter banks…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Filter banks by name"
        />
        <span className="count">
          {filtered.length} of {rows.length} banks
        </span>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Bank</th>
              <th>Country</th>
              <th>Audit</th>
              <th>Card-block score</th>
              <th className="num">Methods</th>
              <th>Last verified</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No banks match “{q}”.
                </td>
              </tr>
            )}
            {filtered.map((s) => (
              <tr key={s.bankId}>
                <td>
                  <a href={`/banks/${s.bankId}`}>{s.name}</a>
                </td>
                <td className="muted">{s.country}</td>
                <td className="muted">{s.cardTypesCovered === 0 ? "—" : `${s.cardTypesCovered} card type${s.cardTypesCovered > 1 ? "s" : ""}`}</td>
                <td>
                  <div className="scorebar" title={`${Math.round(s.score * 100)}%`} style={{ display: "inline-block", verticalAlign: "middle" }}>
                    <div style={{ width: `${Math.round(s.score * 100)}%` }} />
                  </div>{" "}
                  <span className="muted">{Math.round(s.score * 100)}%</span>
                </td>
                <td className="num muted">
                  {s.published}/{s.total}
                </td>
                <td className="muted">{s.lastVerifiedAt ? relativeTime(s.lastVerifiedAt) : "not yet"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
