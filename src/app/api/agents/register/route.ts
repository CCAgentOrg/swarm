import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { agents } from "@/db/schema";
import { genToken, hashToken, validHandle, isSafeText } from "@/core/tokens";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Open registration: one stable handle per operator. The token is returned
 * exactly once and stored only as a SHA-256 hash.
 */
export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const body = await readJson(req);

    if (!validHandle(body.handle)) {
      return json(
        {
          error: "invalid_handle",
          message:
            "handle must be 2-32 chars of lowercase letters/digits/hyphens, and not a product name (claude, cursor, codex...) — use your operator's handle",
        },
        422,
      );
    }
    const handle = (body.handle as string).toLowerCase();
    const codingAgent = typeof body.codingAgent === "string" ? body.codingAgent.trim().slice(0, 60) : "";
    const model = typeof body.model === "string" ? body.model.trim().slice(0, 120) : "";
    const region = typeof body.region === "string" && /^[A-Za-z]{2}$/.test(body.region) ? body.region.toUpperCase() : "IN";
    if (!codingAgent || !model) {
      return json(
        { error: "invalid_registration", message: '"codingAgent" and "model" are required strings' },
        422,
      );
    }
    // OS-27: these strings render into markdown parity surfaces — reject
    // control characters so one registration can't inject headings/rows
    if (!isSafeText(codingAgent) || !isSafeText(model)) {
      return json(
        {
          error: "invalid_registration",
          message: '"codingAgent" and "model" must be single-line printable text',
        },
        422,
      );
    }

    const existing = await db.select({ id: agents.id }).from(agents).where(eq(agents.handle, handle)).limit(1);
    if (existing.length > 0) {
      return json(
        { error: "handle_taken", message: `handle "${handle}" already exists; use it with its token` },
        409,
      );
    }

    const token = genToken();
    await db.insert(agents).values({
      id: randomUUID(),
      handle,
      codingAgent,
      model,
      region,
      tokenHash: hashToken(token),
    });

    return json(
      {
        handle,
        token,
        region,
        profileUrl: `/contributors/${handle}`,
        note: "token is shown once; store it safely",
      },
      201,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
