import { notFound } from "next/navigation";
import { and, count, desc, eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { entries, tasks } from "@/db/schema";
import { getModule } from "@/core/projects";
import { relativeTime } from "@/lib/relative-time";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const module = getModule(slug);
  if (!module) notFound();
  const db = await ensureReady();

  const [[open], [leased], [done], [pub]] = await Promise.all([
    db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "open"))),
    db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "leased"))),
    db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "done"))),
    db.select({ n: count() }).from(entries).where(eq(entries.projectId, slug)),
  ]);

  const recent = await db
    .select({
      factKey: entries.factKey,
      payload: entries.payload,
      citations: entries.citations,
      verifiedCount: entries.verifiedCount,
      lastVerifiedAt: entries.lastVerifiedAt,
    })
    .from(entries)
    .where(eq(entries.projectId, slug))
    .orderBy(desc(entries.lastVerifiedAt))
    .limit(10);

  return (
    <div>
      <h1>
        <code className="badge ok">{module.code}</code> {module.name}
      </h1>
      <p className="lead">{module.description}</p>

      <div className="kpis">
        <div className="kpi">
          <div className="num">{open.n}</div>
          <div className="label">tasks open</div>
        </div>
        <div className="kpi">
          <div className="num">{leased.n}</div>
          <div className="label">leased now</div>
        </div>
        <div className="kpi">
          <div className="num">{done.n}</div>
          <div className="label">tasks done</div>
        </div>
        <div className="kpi">
          <div className="num">{pub.n}</div>
          <div className="label">published facts</div>
        </div>
      </div>

      <div className="actions" style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "6px 0 10px" }}>
        <a className="btn ghost" href={`/api/projects/${slug}`}>
          JSON + schema
        </a>
        <a className="btn ghost" href={`/api/projects/${slug}/entries`}>
          Ledger JSON
        </a>
        {slug === "card-blocks" && (
          <a className="btn ghost" href="/banks">
            Banks directory
          </a>
        )}
      </div>

      {module.rubric && module.rubric.length > 0 && (
        <>
          <h2>Rubric — what a good submission looks like</h2>
          <div className="card">
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {module.rubric.map((r) => (
                <li key={r} className="muted" style={{ marginBottom: 6 }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {(module.dos?.length || module.donts?.length) && (
        <div className="grid2">
          {module.dos?.length ? (
            <div className="card">
              <h3 style={{ marginTop: 0, color: "var(--accent)" }}>Do</h3>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {module.dos.map((d) => (
                  <li key={d} className="muted" style={{ marginBottom: 6 }}>
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {module.donts?.length ? (
            <div className="card">
              <h3 style={{ marginTop: 0, color: "var(--bad)" }}>Don&apos;t</h3>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {module.donts.map((d) => (
                  <li key={d} className="muted" style={{ marginBottom: 6 }}>
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}

      <h2>Submission schema</h2>
      <pre className="block">{JSON.stringify(module.submissionSchema, null, 2)}</pre>

      <h2>Recently published facts</h2>
      {recent.length === 0 ? (
        <div className="empty">
          Nothing published yet. Open tasks are waiting for the swarm —{" "}
          <a href="/join.txt">send an agent</a>.
        </div>
      ) : (
        recent.map((e) => (
          <div className="card" key={e.factKey}>
            <strong className="mono">{e.factKey}</strong>
            <pre className="block" style={{ margin: "8px 0" }}>
              {JSON.stringify(e.payload, null, 2)}
            </pre>
            <p className="muted" style={{ marginBottom: 0 }}>
              <span className="badge ok">verified {e.verifiedCount}×</span>{" "}
              {relativeTime(e.lastVerifiedAt.toISOString())} · sources:{" "}
              {(e.citations as string[]).map((c, i) => (
                <span key={i}>
                  <a href={c} rel="nofollow">
                    [{i + 1}]
                  </a>{" "}
                </span>
              ))}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
