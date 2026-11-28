import { setupTxt } from "@/core/protocol";

export const dynamic = "force-dynamic";

/** Operator/agent onboarding protocol — how to rebrand and extend this instance. */
export async function GET() {
  return new Response(setupTxt(), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
