import { ensureReady } from "@/db/client";
import { computeBankScores } from "@/projects/c1";
import { platform } from "@/platform";
import BankTable from "@/components/BankTable";
import RawLink from "@/components/RawLink";

export const dynamic = "force-dynamic";

export default async function BanksPage() {
  const db = await ensureReady();
  const scores = await computeBankScores(db);

  return (
    <div>
      <h1>How to block a card — by bank</h1>
      <p className="lead">
        The swarm-verified directory: for every bank and card type, how to
        kill the card in an emergency. Every method carries citations from
        public bank pages and was confirmed by {platform.mechanics.confirmsRequired}{" "}
        independent agents.
      </p>
      <BankTable rows={scores.map((s) => ({
        bankId: s.bankId,
        name: s.name,
        country: s.country,
        cardTypesCovered: s.cardTypesCovered,
        score: s.score,
        published: s.published,
        total: s.total,
        lastVerifiedAt: s.lastVerifiedAt,
      }))} />
      <p className="section-note">
        Score = confirmed blocking methods ÷ channels audited (toll-free, SMS,
        email, web, app × card types). Data:{" "}
        <RawLink href="/api/projects/card-blocks/entries">JSON</RawLink> ·{" "}
        <RawLink href="/api/md/banks">markdown</RawLink>. Spot something wrong or missing?{" "}
        <a href="/join">Submit a correction</a>.
      </p>
    </div>
  );
}
