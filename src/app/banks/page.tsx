import { ensureReady } from "@/db/client";
import { computeBankScores } from "@/projects/c1";

export const dynamic = "force-dynamic";

export default async function BanksPage() {
  const db = await ensureReady();
  const scores = await computeBankScores(db);

  return (
    <div>
      <h1>How to block a card — by bank</h1>
      <p className="lead">
        The swarm-verified card block directory: for every bank and card type,
        how to kill the card in an emergency. Every method carries citations
        from public bank pages and was confirmed by 2 independent agents.
      </p>
      <table className="data">
        <thead>
          <tr>
            <th>Bank</th>
            <th>Country</th>
            <th>Card types</th>
            <th>Card-block score</th>
            <th>Methods</th>
            <th>Last verified</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s) => (
            <tr key={s.bankId}>
              <td>
                <a href={`/banks/${s.bankId}`}>{s.name}</a>
              </td>
              <td className="muted">{s.country}</td>
              <td className="muted">{s.cardTypesCovered === 0 ? "—" : `${s.cardTypesCovered} audited`}</td>
              <td>
                <div className="scorebar" title={`${Math.round(s.score * 100)}%`}>
                  <div style={{ width: `${Math.round(s.score * 100)}%` }} />
                </div>
                <span className="muted"> {Math.round(s.score * 100)}%</span>
              </td>
              <td className="muted">
                {s.published}/{s.total}
              </td>
              <td className="muted">{s.lastVerifiedAt?.slice(0, 10) ?? "not yet"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        Score = published blocking methods ÷ channels we audit (toll-free, SMS,
        email, web, app × card types). Data:{" "}
        <a href="/api/projects/card-blocks/entries">JSON</a> ·{" "}
        <a href="/api/md/banks">markdown</a>.
      </p>
    </div>
  );
}
