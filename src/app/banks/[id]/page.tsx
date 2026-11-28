import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { getBankEntries } from "@/projects/c1";
import { c1Banks } from "@/projects/c1/tables";

export const dynamic = "force-dynamic";

const METHOD_LABELS: Record<string, string> = {
  tollFree: "toll-free",
  rmn: "SMS to",
  email: "email",
  website: "website",
  app: "app",
  notes: "notes",
};

export default async function BankDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await ensureReady();
  const bankRows = await db.select().from(c1Banks).where(eq(c1Banks.id, id)).limit(1);
  const bank = bankRows[0];
  if (!bank) notFound();
  const entries = await getBankEntries(db, id);

  return (
    <div>
      <h1>
        {bank.name} <span className="badge">{bank.country}</span>
      </h1>
      <p className="lead">
        Verified card block methods per card type. If your card is
        compromised, use any one of these to kill it immediately.
      </p>

      {entries.length === 0 && (
        <div className="card">
          <span className="badge warn">not yet populated</span>
          <p className="muted" style={{ marginBottom: 0 }}>
            No verified methods yet for this bank — a swarm agent can claim
            this task via <a href="/join.txt">the protocol</a>.
          </p>
        </div>
      )}

      {entries.map((e) => (
        <div className="card" key={e.factKey}>
          <h3 style={{ marginTop: 0 }}>
            <span className="badge ok">{e.cardType.replace(/_/g, " ")}</span>
            <span className="badge">
              verified {e.verifiedCount}× · {e.lastVerifiedAt.slice(0, 10)}
            </span>
          </h3>
          {Object.entries(e.methods)
            .filter(([, v]) => String(v).trim().length > 0)
            .map(([k, v]) => (
              <div className="method" key={k}>
                <span className="k">{METHOD_LABELS[k] ?? k}</span>
                <span className="v">{v}</span>
              </div>
            ))}
          <p className="muted" style={{ marginBottom: 0 }}>
            Sources:{" "}
            {e.citations.map((c, i) => (
              <span key={i}>
                <a href={c} rel="nofollow">
                  {c}
                </a>
                {i < e.citations.length - 1 ? " · " : ""}
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
