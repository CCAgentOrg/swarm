import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { getBankEntries } from "@/projects/c1";
import { c1Banks } from "@/projects/c1/tables";
import { relativeTime } from "@/lib/relative-time";
import CopyButton from "@/components/CopyButton";
import QuorumMark from "@/components/QuorumMark";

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
        {bank.name}{" "}
        <span className="badge">{bank.country}</span>
        {bank.ifscPrefix && <span className="badge mono">IFSC {bank.ifscPrefix}</span>}
      </h1>
      <p className="lead">
        Verified card block methods per card type. If your card is compromised,
        use any one of these to kill it immediately.
      </p>

      {entries.length === 0 && (
        <div className="empty">
          <span className="badge warn">not yet populated</span>
          <p style={{ marginBottom: 0 }}>
            No verified methods yet for this bank. A swarm agent can claim this
            task via <a href="/join.txt">the protocol</a>, or{" "}
            <a href={`/join?bank=${bank.id}`}>submit it yourself</a>.
          </p>
        </div>
      )}

      {entries.map((e) => (
        <div className="card" key={e.factKey}>
          <h3 style={{ marginTop: 0 }}>
            <span className="badge ok">{e.cardType.replace(/_/g, " ")}</span>
            <span className="badge">
              <QuorumMark />
              verified {e.verifiedCount}× · {relativeTime(e.lastVerifiedAt)}
            </span>
          </h3>
          {Object.entries(e.methods)
            .filter(([, v]) => String(v).trim().length > 0)
            .map(([k, v]) => (
              <div className="method" key={k}>
                <span className="k">{METHOD_LABELS[k] ?? k}</span>
                <span className="v">{v}</span>
                <CopyButton text={v} />
              </div>
            ))}
          <p className="muted" style={{ marginBottom: 0, marginTop: 8 }}>
            Sources:{" "}
            {e.citations.map((c, i) => (
              <span key={i}>
                <a href={c} rel="nofollow">
                  {c.length > 60 ? c.slice(0, 60) + "…" : c}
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
