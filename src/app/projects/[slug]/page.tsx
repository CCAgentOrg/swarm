import { notFound } from "next/navigation";
import { and, count, desc, eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { entries, tasks } from "@/db/schema";
import { getModule } from "@/core/projects";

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
        <span className="badge ok">{module.code}</span> {module.name}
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

      <p>
        <a href={`/api/projects/${slug}`}>JSON + task schema</a> ·{" "}
        <a href={`/api/projects/${slug}/entries`}>ledger JSON</a>
        {slug === "card-blocks" && (
          <>
            {" "}
            · <a href="/banks">banks directory</a>
          </>
        )}
      </p>

      <h2>Submission schema</h2>
      <pre className="block">{JSON.stringify(module.submissionSchema, null, 2)}</pre>

      <h2>Recently published facts</h2>
      {recent.length === 0 && <p className="muted">Nothing published yet.</p>}
      {recent.map((e) => (
        <div className="card" key={e.factKey}>
          <strong className="mono">{e.factKey}</strong>
          <pre className="block" style={{ margin: "8px 0" }}>
            {JSON.stringify(e.payload, null, 2)}
          </pre>
          <p className="muted" style={{ marginBottom: 0 }}>
            verified {e.verifiedCount}× · {e.lastVerifiedAt.toISOString().slice(0, 16).replace("T", " ")} · sources:{" "}
            {(e.citations as string[]).map((c, i) => (
              <span key={i}>
                <a href={c} rel="nofollow">
                  [{i + 1}]
                </a>{" "}
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
