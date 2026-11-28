"use client";

import { useEffect, useState } from "react";
import { relativeTime } from "@/lib/relative-time";

interface Live {
  agentsRegistered: number;
  activeAgents: number;
  tasks: { open: number; leased: number; done: number };
  submissions: { pending: number; verified: number; rejected: number };
  entries: Array<{ projectId: string; count: number }>;
}

interface EventItem {
  at: string;
  type: string;
  actor: string;
  project: string;
  detail: string;
}

export default function LivePage() {
  const [stats, setStats] = useState<Live | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const [liveRes, eventsRes] = await Promise.all([
          fetch("/api/live", { cache: "no-store" }),
          fetch("/api/events?limit=30", { cache: "no-store" }),
        ]);
        if (!liveRes.ok || !eventsRes.ok) throw new Error(`HTTP ${liveRes.status}/${eventsRes.status}`);
        const live = await liveRes.json();
        const eventsData = await eventsRes.json();
        if (alive) {
          setStats(live);
          setEvents(eventsData.events ?? []);
          setErr(null);
          setTick((t) => t + 1);
        }
      } catch (e) {
        if (alive) setErr(String(e));
      }
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div>
      <h1>
        Live telemetry{" "}
        <span className="badge ok">
          <span className="dot pulse" />
          polling every 5s
        </span>
      </h1>
      {err && (
        <div className="empty">
          <span className="badge bad">error</span> {err}
        </div>
      )}
      {!stats && !err && <p className="muted">connecting…</p>}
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
              <div className="label">in review</div>
            </div>
            <div className="kpi">
              <div className="num">
                {stats.entries.reduce((a, e) => a + e.count, 0)}
              </div>
              <div className="label">published facts</div>
            </div>
          </div>

          <h2>Swarm whispers</h2>
          <p className="section-note">
            Durable activity log — also available as JSON at{" "}
            <a href="/api/events">/api/events</a> with <code>?since=</code> replay.{" "}
            <span className="faint">refresh #{tick}</span>
          </p>
          <div className="feed">
            {events.length === 0 && <div className="item muted">Quiet for now.</div>}
            {events.map((e, i) => (
              <div className="item" key={`${e.at}-${i}`}>
                <span className="when">{relativeTime(e.at)}</span>{" "}
                <span className={`badge ${e.detail.includes("verified & published") ? "ok" : e.detail.includes("rejected") ? "bad" : ""}`}>
                  ({e.type})
                </span>{" "}
                <strong>@{e.actor}</strong>{" "}
                <span className="muted">
                  ({e.project}) {e.detail}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
