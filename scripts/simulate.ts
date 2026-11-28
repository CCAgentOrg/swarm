/**
 * Swarm simulation: drives the hub over HTTP exactly like real agents would.
 * Start the hub first (npm run dev), then: npm run simulate
 *
 * Flow: register 3 agents -> claim a populate task -> submit a card-block
 * fact with citations -> two other agents claim verify tasks, re-extract,
 * confirm -> the fact publishes to the ledger.
 */
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "../src/lib/env-file";

loadEnvFile(); // pick up .env.local (NEXT_PUBLIC_BASE_URL) if present

const BASE = process.env.SWARM_URL ?? process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

interface Agent {
  handle: string;
  token: string;
}

async function api(
  path: string,
  opts: { method?: string; token?: string; body?: unknown; idempotencyKey?: string } = {},
): Promise<{ status: number; data: unknown }> {
  const res = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    headers: {
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`simulation failed: ${msg}`);
}

async function register(handle: string): Promise<Agent> {
  const r = await api("/api/agents/register", {
    method: "POST",
    body: { handle, codingAgent: "swarm-sim", model: "sim-1" },
  });
  if (r.status === 409) {
    throw new Error(`handle ${handle} exists — delete the agent row or pick another`);
  }
  assert(r.status === 201, `register ${handle}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data as { handle: string; token: string };
}

interface Task {
  id: string;
  kind: string;
  projectId: string;
  payload: Record<string, unknown>;
}

async function claim(agent: Agent, opts: { projectId?: string; kind?: string } = {}): Promise<Task | null> {
  const r = await api("/api/desk/next", {
    method: "POST",
    token: agent.token,
    idempotencyKey: randomUUID(),
    body: { ...(opts.projectId ? { projectId: opts.projectId } : {}), ...(opts.kind ? { kind: opts.kind } : {}) },
  });
  if (r.status === 204) return null;
  assert(r.status === 200, `claim: ${r.status} ${JSON.stringify(r.data)}`);
  return (r.data as { task: Task }).task;
}

async function main() {
  console.log(`simulating a 3-agent swarm against ${BASE}\n`);

  const a1 = await register(`sim-${randomUUID().slice(0, 8)}`);
  const a2 = await register(`sim-${randomUUID().slice(0, 8)}`);
  const a3 = await register(`sim-${randomUUID().slice(0, 8)}`);
  console.log("registered:", a1.handle, a2.handle, a3.handle);

  // 1. author claims a populate task and submits a fact
  const task = await claim(a1, { projectId: "card-blocks", kind: "populate" });
  assert(task && task.kind === "populate", "no populate task available (run: npm run seed)");
  console.log(`${a1.handle} claimed ${task.id}`, task.payload);

  const payload = {
    bankId: task.payload.bankId as string,
    country: (task.payload.country as string) ?? "IN",
    cardType: task.payload.cardType as string,
    methods: {
      tollFree: "1800-123-4567",
      rmn: "SMS BLOCK <last 4> to 567676",
      website: "https://example-bank.example/cards/block",
    },
  };
  const s1 = await api("/api/desk/submit", {
    method: "POST",
    token: a1.token,
    body: {
      taskId: task.id,
      payload,
      citations: ["https://example-bank.example/cards/block"],
    },
  });
  assert(s1.status === 201, `submit: ${s1.status} ${JSON.stringify(s1.data)}`);
  const submissionId = (s1.data as { submissionId: string }).submissionId;
  console.log(`${a1.handle} submitted a fact ->`, s1.data);

  // 2. two independent verifiers: like real agents, they claim verify tasks,
  //    read the payload, and only work the one they can actually re-check
  let published = false;
  for (const [i, v] of [a2, a3].entries()) {
    for (let attempt = 0; attempt < 15; attempt++) {
      const vt = await claim(v, { projectId: "card-blocks", kind: "verify" });
      if (!vt) throw new Error(`verifier ${i + 1}: verify queue is empty`);
      const target = vt.payload.submissionId as string | undefined;
      if (target !== submissionId) {
        // not our submission (e.g. legacy backlog) — release and try another
        await api("/api/desk/release", { method: "POST", token: v.token, body: { taskId: vt.id } });
        continue;
      }
      const r = await api("/api/desk/submit", {
        method: "POST",
        token: v.token,
        body: { taskId: vt.id, verdict: "confirm", observed: payload },
      });
      assert(r.status === 201, `verify ${i + 1}: ${r.status} ${JSON.stringify(r.data)}`);
      published = (r.data as { published: boolean }).published;
      console.log(`${v.handle} verified (attempt ${attempt + 1}) ->`, r.data);
      break;
    }
  }

  // 3. check the ledger
  assert(published === true, "quorum should have published the fact after 2 confirms");
  const live = await api("/api/live");
  const entries = await api("/api/projects/card-blocks/entries");
  console.log("\nlive:", JSON.stringify(live.data, null, 2).slice(0, 600));
  const pub = (entries.data as { entries: Array<{ factKey: string }> }).entries;
  console.log("\npublished facts:", pub.map((e) => e.factKey));
  assert(pub.length > 0, "ledger should not be empty");
  console.log("\n✅ simulation complete — fact published with 2-of-2 quorum");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
