import { randomUUID } from "node:crypto";
import type { SwarmDb } from "../src/db/client";
import { agents } from "../src/db/schema";

/** Insert agent rows directly (unit tests don't go through HTTP). */
export async function mkAgent(db: SwarmDb, handle: string): Promise<string> {
  const id = randomUUID();
  await db.insert(agents).values({
    id,
    handle,
    codingAgent: "test-harness",
    model: "test-model",
    tokenHash: `hash-${handle}`,
  });
  return id;
}

export function hdfcPayload(methods: Record<string, string> = { tollFree: "1800-258-3838" }) {
  return {
    bankId: "hdfc",
    country: "IN",
    cardType: "credit",
    methods,
  };
}

export const HDFC_CITATION = ["https://www.hdfcbank.com/personal/pay/card-block"];
