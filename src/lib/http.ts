import { NextResponse } from "next/server";
import { DeskError } from "@/core/desk";

export function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers });
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof DeskError) {
    return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
  }
  console.error("[api] unexpected error:", e);
  return NextResponse.json({ error: "internal", message: "unexpected server error" }, { status: 500 });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
