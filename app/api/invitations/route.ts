import { getAuth, invitationScope } from "../../../lib/auth";
import { claimInvitation, completeInvitation, findAuthUserByEmail, findInvitation, readProject, releaseInvitation, saveProject } from "../../../db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) => Response.json({ error }, { status, headers });
const gone = () => fail("This invitation link is invalid, expired or already used. Ask your project manager for a new invitation.", 410);

/** Finds the invited member in the workspace and checks that the invitation still matches them. */
async function invitedMember(project: string, personId: string, email: string) {
  const current = await readProject(project);
  const person = current?.p.people.find((x) => x.id === personId);
  if (!current || !person || !person.active || person.email.toLowerCase() !== email.toLowerCase()) return undefined;
  return { current, person };
}

/** GET ?token=… — describes a pending invitation for the acceptance page. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const invitation = token && await findInvitation(token);
  if (!invitation) return gone();
  const member = await invitedMember(invitation.project_name, invitation.person_id, invitation.email);
  if (!member) return gone();
  const existing = await findAuthUserByEmail(invitation.email);
  return Response.json({
    email: invitation.email, name: member.person.name, role: member.person.role,
    expires: invitation.expires_at.toISOString(), existing: Boolean(existing),
  }, { headers });
}

/** POST { token, password, name? } — accepts the invitation once and signs the person in. */
export async function POST(req: Request) {
  if (req.headers.get("X-Cube") !== "1") return fail("Unsupported request.");
  const body = await req.json().catch(() => ({})) as { token?: string; password?: string; name?: string };
  const token = String(body.token || ""), password = String(body.password || "");
  if (!token) return gone();
  if (password.length < 10 || password.length > 128) return fail("Use a password of 10 to 128 characters.");

  const pending = await findInvitation(token);
  if (!pending || !(await invitedMember(pending.project_name, pending.person_id, pending.email))) return gone();
  // Claim first: a conditional UPDATE guarantees the token is used at most once.
  const invitation = await claimInvitation(token);
  if (!invitation) return gone();

  const email = invitation.email.toLowerCase();
  let authResponse: Response;
  try {
    const existing = await findAuthUserByEmail(email);
    if (existing) {
      // The address already has an account (e.g. re-invited after a role change): confirm its password.
      authResponse = await getAuth().api.signInEmail({ body: { email, password }, headers: req.headers, asResponse: true });
      if (!authResponse.ok) {
        await releaseInvitation(invitation.id);
        return fail("An account already exists for this email. Enter its current password, or use Forgot password on the sign-in page.", 401);
      }
    } else {
      const name = String(body.name || "").trim().slice(0, 120) || (await invitedMember(invitation.project_name, invitation.person_id, email))!.person.name;
      authResponse = await invitationScope.run({ email }, () =>
        getAuth().api.signUpEmail({ body: { email, password, name }, headers: req.headers, asResponse: true }));
      if (!authResponse.ok) {
        await releaseInvitation(invitation.id);
        const detail = await authResponse.clone().json().catch(() => ({})) as { message?: string };
        return fail(detail.message || "The account could not be created.", 400);
      }
    }
    const user = await findAuthUserByEmail(email);
    if (!user) throw new Error("Account missing after creation.");

    // Link the membership to the account (optimistic retry on concurrent workspace edits).
    for (let attempt = 0; ; attempt++) {
      const member = await invitedMember(invitation.project_name, invitation.person_id, email);
      if (!member) { await releaseInvitation(invitation.id); return gone(); }
      const { current, person } = member;
      const clash = current.p.people.find((x) => x.uid === user.id && x.id !== person.id);
      if (clash) { await releaseInvitation(invitation.id); return fail("This account is already linked to another member of the project. Ask your project manager to check the team list.", 409); }
      person.uid = user.id;
      if (await saveProject(invitation.project_name, current.v, current.p)) break;
      if (attempt >= 4) throw new Error("Workspace busy.");
    }
    await completeInvitation(invitation.id, user.id);
  } catch (error) {
    await releaseInvitation(invitation.id).catch(() => {});
    console.error("Invitation acceptance failed", error instanceof Error ? error.message : error);
    return fail("The invitation could not be completed. Please try again.", 503);
  }

  const response = new Response(JSON.stringify({ ok: true }), { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
  for (const cookie of authResponse.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
}
