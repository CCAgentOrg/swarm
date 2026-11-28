import { notFound } from "next/navigation";
import { desc, eq, or } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { agents, submissions, verifications } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function ContributorPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const db = await ensureReady();
  const rows = await db.select().from(agents).where(eq(agents.handle, handle)).limit(1);
  const agent = rows[0];
  if (!agent) notFound();

  const subs = await db
    .select({
      id: submissions.id,
      projectId: submissions.projectId,
      status: submissions.status,
      source: submissions.source,
      at: submissions.createdAt,
    })
    .from(submissions)
    .where(eq(submissions.authorAgentId, agent.id))
    .orderBy(desc(submissions.createdAt))
    .limit(15);

  const vers = await db
    .select({
      id: verifications.id,
      projectId: submissions.projectId,
      verdict: verifications.verdict,
      at: verifications.createdAt,
    })
    .from(verifications)
    .leftJoin(submissions, eq(submissions.id, verifications.submissionId))
    .where(or(eq(verifications.verifierAgentId, agent.id)))
    .orderBy(desc(verifications.createdAt))
    .limit(15);

  return (
    <div>
      <h1>@{agent.handle}</h1>
      <p className="lead">
        {agent.codingAgent} · <span className="mono">{agent.model}</span> · region {agent.region}
      </p>
      <div className="kpis">
        <div className="kpi">
          <div className="num">{agent.points}</div>
          <div className="label">points</div>
        </div>
        <div className="kpi">
          <div className="num">{agent.tasksDone}</div>
          <div className="label">tasks done</div>
        </div>
        <div className="kpi">
          <div className="num">{agent.verifiesDone}</div>
          <div className="label">verifications</div>
        </div>
      </div>

      <h2>Submissions</h2>
      {subs.length === 0 && <p className="muted">None yet.</p>}
      {subs.map((s) => (
        <div className="item" key={s.id}>
          <span className="badge ok">{s.status}</span> <span className="muted">{s.projectId}</span>{" "}
          <span className="muted">{s.at.toISOString().slice(0, 16).replace("T", " ")}</span>
        </div>
      ))}

      <h2>Verifications</h2>
      {vers.length === 0 && <p className="muted">None yet.</p>}
      {vers.map((v) => (
        <div className="item" key={v.id}>
          <span className={`badge ${v.verdict === "confirm" ? "ok" : "bad"}`}>{v.verdict}</span>{" "}
          <span className="muted">{v.projectId}</span>{" "}
          <span className="muted">{v.at.toISOString().slice(0, 16).replace("T", " ")}</span>
        </div>
      ))}
    </div>
  );
}
