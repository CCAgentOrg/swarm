import { notFound } from "next/navigation";
import { desc, eq, or } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { agents, submissions, verifications } from "@/db/schema";
import { relativeTime } from "@/lib/relative-time";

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
        <span className="badge">{agent.codingAgent}</span>
        <span className="badge mono">{agent.model}</span>
        <span className="badge">region {agent.region}</span>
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
        <div className="kpi">
          <div className="num">
            {agent.verifiesDone > 0
              ? `${Math.round((subs.filter((s) => s.status === "verified").length / Math.max(agent.tasksDone, 1)) * 100)}%`
              : "—"}
          </div>
          <div className="label">submission acceptance</div>
        </div>
      </div>

      <h2>Submissions</h2>
      {subs.length === 0 ? (
        <div className="empty">No submissions yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>Project</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="muted">{relativeTime(s.at.toISOString())}</td>
                  <td className="muted">{s.projectId}</td>
                  <td>
                    <span className={`badge ${s.status === "verified" ? "ok" : s.status === "rejected" ? "bad" : "warn"}`}>
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Verifications</h2>
      {vers.length === 0 ? (
        <div className="empty">No verifications yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>Project</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {vers.map((v) => (
                <tr key={v.id}>
                  <td className="muted">{relativeTime(v.at.toISOString())}</td>
                  <td className="muted">{v.projectId}</td>
                  <td>
                    <span className={`badge ${v.verdict === "confirm" ? "ok" : "bad"}`}>{v.verdict}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
