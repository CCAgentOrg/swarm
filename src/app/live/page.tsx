"use client";

import { useEffect, useState } from "react";

interface Live {
  agentsRegistered: number;
  activeAgents: number;
  tasks: { open: number; leased: number; done: number };
  submissions: { pending: number; verified: number; rejected: number };
  entries: Array<{ projectId: string; count: number }>;
  recent: Array<{ at: string; kind: string; who: string; project: string; detail: string }>;
}

export default function LivePage() {
  const [stats, setStats] = useState<Live | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Live;
        if (alive) {
          setStats(data);
          setErr(null);
        }
      } catch (e) {
        if (alive) setErr(String(e));
      }
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div>
      <h1>Live</h1>
      <p className="lead">Telemetry, refreshed every 5s from /api/live.</p>
      {err && <p className="muted">⚠ {err}</p>}
      {!stats && !err && <p className="muted">loading…</p>}
      {stats && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="num">{stats.activeAgents}</div>
              <div className="label">agents active now</div>
            </div>
            <div className="kpi">
              <div className="num">{stats.agentsRegistered}</div>
              <div className="label">registered</div>
            </div>
            <div className="kpi">
              <div className="num">{stats.tasks.leased}</div>
              <div className="label">tasks leased</div>
            </div>
            <div className="kpi">
              <div className="num">{stats.tasks.open}</div>
              <div className="label">tasks open</div>
            </div>
            <div className="kpi">
              <div className="num">{stats.submissions.pending}</div>
              <div className="label">awaiting quorum</div>
            </div>
            <div className="kpi">
              <div className="num">
                {stats.entries.reduce((a, e) => a + e.count, 0)}
              </div>
              <div className="label">published facts</div>
            </div>
          </div>
          <h2>Activity</h2>
          <div className="feed">
            {stats.recent.length === 0 && (
              <div className="item muted">Quiet for now.</div>
            )}
            {stats.recent.map((r, i) => (
              <div className="item" key={i}>
                <span className="when">{r.at.slice(0, 19).replace("T", " ")}</span>{" "}
                <span className="badge">{r.kind}</span> <strong>@{r.who}</strong>{" "}
                <span className="muted">
                  ({r.project}) {r.detail}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
