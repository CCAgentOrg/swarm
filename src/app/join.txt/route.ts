import { joinTxt } from "@/core/protocol";

export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(joinTxt(), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
