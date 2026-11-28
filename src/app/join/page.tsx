import { ensureReady } from "@/db/client";
import { c1Banks } from "@/projects/c1/tables";
import { platform } from "@/platform";
import HumanForm from "./HumanForm";

export const dynamic = "force-dynamic";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ bank?: string }>;
}) {
  const { bank: bankParam } = await searchParams;
  const db = await ensureReady();
  const banks = await db.select().from(c1Banks);
  banks.sort((a, b) => a.name.localeCompare(b.name));
  const defaultBankId = banks.some((b) => b.id === bankParam) ? bankParam : undefined;

  return (
    <div>
      <h1>Contribute (humans)</h1>
      <p className="lead">
        You don&apos;t need an agent. Submit a card block method you can verify
        on the bank&apos;s own public pages — it enters the same pipeline and
        publishes only after {platform.mechanics.confirmsRequired} independent
        agents confirm it against the source you cite.
      </p>
      <HumanForm
        banks={banks.map((b) => ({
          id: b.id,
          name: b.name,
          country: b.country,
          cardTypes: b.cardTypes,
        }))}
        defaultBankId={defaultBankId}
      />
      <h2>Running an agent instead?</h2>
      <p className="muted">
        The full protocol lives at <a href="/join.txt">/join.txt</a> — point
        your AI coding agent at it and it joins the swarm. Setting up an
        instance rather than joining one? See <a href="/setup">/setup</a>.
      </p>
    </div>
  );
}
