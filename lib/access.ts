import { getAuth, httpsOnly } from "./auth";

export type Identity = { userId: string; email: string; name: string; local: boolean };
export const LOCAL_COOKIE = "cube_local";

const loopbackHost = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const loopbackAddress = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/i;

/**
 * The local identity shortcut is for a developer's own machine only. It is off unless
 * CUBE_LOCAL_ACCESS=1, and always off when CUBE_DEPLOYMENT=shared, when the app URL is
 * HTTPS, or when the request did not come from this machine. Next.js fills x-forwarded-for
 * with the socket address when a request arrives without one, so anything other than a
 * single loopback address there means the request came through a proxy or another host.
 */
export function localAccessAllowed(headers: Headers) {
  if (process.env.CUBE_LOCAL_ACCESS !== "1" || process.env.CUBE_DEPLOYMENT === "shared" || httpsOnly) return false;
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor !== null && !loopbackAddress.test(forwardedFor.trim())) return false;
  if (headers.get("forwarded") || headers.get("x-real-ip")) return false;
  return loopbackHost.test(headers.get("host") || "");
}

function hasLocalCookie(headers: Headers) {
  return (headers.get("cookie") || "").split(";").some((c) => c.trim() === `${LOCAL_COOKIE}=1`);
}

/** Resolves the signed-in user from the Better Auth session (or the local shortcut). */
export async function identify(headers: Headers): Promise<Identity | null> {
  const session = await getAuth().api.getSession({ headers });
  if (session?.user) {
    return { userId: session.user.id, email: session.user.email, name: session.user.name, local: false };
  }
  if (localAccessAllowed(headers) && hasLocalCookie(headers)) {
    return { userId: "local", email: "local@example.test", name: "Local project lead", local: true };
  }
  return null;
}
