import { getAuth } from "../../../../lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Only the endpoints this app uses are exposed. Public sign-up is deliberately
// absent: accounts are created by /api/invitations or the bootstrap command.
const allowed: Record<string, RegExp> = {
  GET: /^\/api\/auth\/(get-session|reset-password\/[^/]+)$/,
  POST: /^\/api\/auth\/(sign-in\/email|sign-out|request-password-reset|reset-password|change-password)$/,
};

async function handler(req: Request) {
  const path = new URL(req.url).pathname;
  if (!allowed[req.method]?.test(path)) {
    return Response.json({ message: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return getAuth().handler(req);
}

export { handler as GET, handler as POST };
