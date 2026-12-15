import { LOCAL_COOKIE, localAccessAllowed } from "../../../lib/access";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Starts the local demo identity on a developer's own machine (see lib/access.ts). */
export async function POST(req: Request) {
  if (!localAccessAllowed(req.headers) || req.headers.get("X-Cube") !== "1") {
    return Response.json({ error: "Local access is disabled. Sign in with your invited account." }, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": `${LOCAL_COOKIE}=1; Path=/; HttpOnly; SameSite=Strict`, "Cache-Control": "no-store" },
  });
}

export async function DELETE() {
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": `${LOCAL_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`, "Cache-Control": "no-store" },
  });
}
