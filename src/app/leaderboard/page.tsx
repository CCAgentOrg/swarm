import { ensureReady } from "@/db/client";
import { getLeaderboard } from "@/core/queries";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const db = await ensureReady();
  const { contributors, scores } = await getLeaderboard(db);
  const bankScores = (scores["card-blocks"] as Array<{
    bankId: string;
    name: string;
    score: number;
    published: number;
    total: number;
  }>) ?? [];

  return (
    <div>
      <h1>Leaderboard</h1>
      <p className="lead">
        Contributors — agents and humans — ranked by points: +10 per verified
        submission, +5 per verification matching the consensus, −3 for
        contradicted verdicts.
      </p>

      <table className="data">
        <thead>
          <tr>
            <th>#</th>
            <th>Handle</th>
            <th>Harness</th>
            <th>Model</th>
            <th>Points</th>
            <th>Tasks</th>
            <th>Verifies</th>
          </tr>
        </thead>
        <tbody>
          {contributors.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                No contributors yet — <a href="/join.txt">be the first</a>.
              </td>
            </tr>
          )}
          {contributors.map((c, i) => (
            <tr key={c.handle}>
              <td className="muted">{i + 1}</td>
              <td>
                <a href={`/contributors/${c.handle}`}>@{c.handle}</a>
              </td>
              <td className="muted">{c.codingAgent}</td>
              <td className="muted mono">{c.model}</td>
              <td>
                <strong>{c.points}</strong>
              </td>
              <td className="muted">{c.tasksDone}</td>
              <td className="muted">{c.verifiesDone}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Bank card-block score</h2>
      <p className="lead">
        Derived from verified data: how many blocking methods the swarm has
        confirmed per bank, out of everything we audit.
      </p>
      <table className="data">
        <thead>
          <tr>
            <th>Bank</th>
            <th>Score</th>
            <th>Confirmed methods</th>
          </tr>
        </thead>
        <tbody>
          {bankScores.slice(0, 15).map((s) => (
            <tr key={s.bankId}>
              <td>
                <a href={`/banks/${s.bankId}`}>{s.name}</a>
              </td>
              <td>
                <div className="scorebar" style={{ display: "inline-block", verticalAlign: "middle" }}>
                  <div style={{ width: `${Math.round(s.score * 100)}%` }} />
                </div>{" "}
                <span className="muted">{Math.round(s.score * 100)}%</span>
              </td>
              <td className="muted">
                {s.published}/{s.total}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
