// End-to-end check against a throwaway MySQL database and the production build.
//   npm run build && npm run test:integration
// Needs a MySQL admin account to create the temporary database: MYSQL_ADMIN_USER and
// MYSQL_ADMIN_PASSWORD, or the standalone server's .mysql/admin.ini. The database is dropped afterwards.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { createConnection } from "mysql2/promise";
import { mysqlConfig } from "../db/config.mjs";
import { seed, demoSite } from "../app/model.ts";
import sharp from "sharp";

const port = 3010, base = `http://127.0.0.1:${port}`;
const database = `cube_hosur_itest_${Date.now().toString(36)}`;
const adminPassword = process.env.MYSQL_ADMIN_PASSWORD ?? (await readFile(".mysql/admin.ini", "utf8").catch(() => "")).match(/^password=(.+)$/m)?.[1];
if (!adminPassword) throw new Error("Set MYSQL_ADMIN_USER/MYSQL_ADMIN_PASSWORD to create the temporary test database.");
const appUser = process.env.MYSQL_USER;
const env = {
  ...process.env, MYSQL_DATABASE: database, BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: "itest-" + "x".repeat(40),
  CUBE_LOCAL_ACCESS: "1", CUBE_DEPLOYMENT: "local", SMTP_URL: "", SMTP_HOST: "", MAIL_FROM: "", NODE_ENV: "production",
};
const site = { lat: 12.75, lng: 77.83 };
const at = (metres, bearing = 0) => ({ lat: site.lat + (metres * Math.cos(bearing)) / 111195, lng: site.lng + (metres * Math.sin(bearing)) / (111195 * Math.cos(site.lat * Math.PI / 180)) });

/** Minimal cookie-jar client. */
function client(label) {
  const jar = new Map();
  async function call(path, { method = "GET", json, form, headers = {}, redirect = "manual" } = {}) {
    const h = { Origin: base, ...headers };
    if (jar.size) h.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    let body;
    if (json !== undefined) { h["Content-Type"] = "application/json"; body = JSON.stringify(json); }
    if (form) { h["X-Cube"] = "1"; body = new FormData(); for (const [k, v] of Object.entries(form)) { if (v instanceof Blob) body.set(k, v, "selfie.jpg"); else body.set(k, String(v)); } }
    const res = await fetch(base + path, { method, headers: h, body, redirect });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";"), i = pair.indexOf("="), k = pair.slice(0, i), v = pair.slice(i + 1);
      if (!v || /max-age=0/i.test(c)) jar.delete(k); else jar.set(k, v);
    }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }
  return {
    label, jar, call,
    api: (query = "", init) => call("/api" + query, init),
    post: (form, query = "") => call("/api" + query, { method: "POST", form }),
    signIn: (email, password) => call("/api/auth/sign-in/email", { method: "POST", json: { email, password } }),
  };
}
async function state(c, query = "") { const r = await c.api(query); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; }
async function op(c, fields, query = "") {
  const current = await state(c, query);
  return c.post({ version: current.version, ...fields }, query);
}
// Synthetic image: API tests validate evidence storage/access, not the browser's ML detector.
const photoBytes = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#d3e4f5" } }).jpeg().toBuffer();
const selfieFields = () => ({ selfie: new Blob([photoBytes], { type: "image/jpeg" }), photoTakenAt: Date.now(), faceCount: "1" });
function punch(c, action, point, { accuracy = 8, age = 3, requestId = crypto.randomUUID(), evidence = selfieFields(), query = "" } = {}) {
  return c.post({ op: "Attendance punch", action, requestId, lat: point.lat, lng: point.lng, accuracy, fixedAt: Date.now() - age * 1000, ...evidence }, query);
}

let admin, server, logs = "";
test.before(async () => {
  admin = await createConnection({ ...mysqlConfig(), user: process.env.MYSQL_ADMIN_USER || "root", password: adminPassword, database: undefined });
  await admin.query(`CREATE DATABASE ${database} CHARACTER SET utf8mb4`);
  await admin.query(`GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON ${database}.* TO ?@?`, [appUser, env.MYSQL_HOST || "127.0.0.1"]);
  execFileSync(process.execPath, ["scripts/setup-mysql.mjs"], { env, stdio: "pipe" });
  // Legacy data from before sign-in and GPS existed: it must survive migrations and bootstrap.
  const legacy = seed("local", "local@example.test", false, Date.now());
  legacy.people.push({ id: "legacy-tech", name: "Legacy Tech", role: "Technician", email: "legacy@example.test", active: true });
  legacy.records.push({ id: "ATT-LEGACY1", kind: "Attendance", created: "2026-11-02T02:30:00.000Z", by: "legacy-tech", date: "2026-11-02", status: "Completed", out: "2026-11-02T11:30:00.000Z" });
  legacy.records.push({ id: "DOC-LEGACY1", kind: "Document", created: "2026-11-03T05:00:00.000Z", by: "owner", date: "2026-11-03", status: "Filed", title: "Work order", ref: "WO-1", category: "Work order", key: "project/legacy-file", filename: "wo.pdf" });
  await admin.query(`INSERT INTO ${database}.projects (name, version, data) VALUES ('project', 7, ?)`, [JSON.stringify(legacy)]);
  await admin.query(`INSERT INTO ${database}.attachments (storage_key, project_name, content) VALUES ('project/legacy-file', 'project', ?)`, [Buffer.from("%PDF-1.4 legacy")]);
  execFileSync(process.execPath, ["scripts/migrate-mysql.mjs"], { env, stdio: "pipe" });
  const second = execFileSync(process.execPath, ["scripts/migrate-mysql.mjs"], { env }).toString();
  assert.match(second, /up to date/);
  const boot = execFileSync(process.execPath, ["scripts/bootstrap-manager.mjs", "--email", "Lead@Example.test", "--name", "Lead Manager"], { env: { ...env, CUBE_BOOTSTRAP_PASSWORD: "manager-pass-123" } }).toString();
  assert.match(boot, /2 records and 1 other member/);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { env, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", (b) => { logs += b; });
  server.stderr.on("data", (b) => { logs += b; });
  for (let i = 0; i < 60; i++) {
    if ((await fetch(base + "/sign-in").catch(() => undefined))?.ok) return;
    await delay(500);
  }
  throw new Error("Server did not start:\n" + logs);
});
test.after(async () => {
  server?.kill();
  await admin?.query(`DROP DATABASE IF EXISTS ${database}`).catch(() => {});
  await admin?.end();
});

const manager = client("manager"), tech = client("tech"), viewer = client("client"), anon = client("anon");
let techInvite, clientInvite, firstShift;

test("signed-out requests are refused everywhere, including downloads and live updates", async () => {
  const page = await anon.call("/");
  assert.equal(page.status, 307);
  assert.match(page.headers.get("location"), /\/sign-in$/);
  assert.equal((await anon.api()).status, 401);
  assert.equal((await anon.api("?stream=1")).status, 401);
  assert.equal((await anon.api("?file=DOC-LEGACY1")).status, 401);
  assert.equal((await anon.post({ op: "Raise alert", version: 1 })).status, 401);
  const signup = await anon.call("/api/auth/sign-up/email", { method: "POST", json: { email: "x@example.test", password: "password-123", name: "X" } });
  assert.equal(signup.status, 404, "public sign-up must be blocked");
  assert.equal((await anon.call("/api/auth/list-sessions")).status, 404);
  const login = await anon.call("/sign-in");
  assert.equal(login.headers.get("permissions-policy").includes("geolocation=(self)"), true);
  assert.equal(login.headers.get("permissions-policy").includes("camera=(self)"), true);
  assert.equal(login.headers.get("referrer-policy"), "no-referrer");
});

test("bootstrapped manager signs in and keeps every legacy record", async () => {
  assert.equal((await manager.signIn("lead@example.test", "wrong-password")).status, 401);
  const r = await manager.signIn("lead@example.test", "manager-pass-123");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const cookie = r.headers.getSetCookie().find((c) => c.startsWith("cube.session_token="));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const d = await state(manager);
  assert.equal(d.demo, false);
  assert.equal(d.people.find((p) => p.id === d.me).role, "Project manager");
  assert.ok(d.records.some((x) => x.id === "ATT-LEGACY1") && d.records.some((x) => x.id === "DOC-LEGACY1"));
  assert.equal(d.site, null);
  const file = await manager.api("?file=DOC-LEGACY1");
  assert.equal(file.status, 200);
  assert.equal(file.data, "%PDF-1.4 legacy");
  // The legacy technician has an email but no account: no automatic access.
  assert.equal(d.people.find((p) => p.id === "legacy-tech").linked, false);
});

test("manager invites a technician and a client; invitations are single-use and expire", async () => {
  let r = await op(manager, { op: "Add member", name: "Tara Tech", email: "tara@example.test", role: "Technician" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.invitation.sent, false);
  techInvite = new URL(r.data.invitation.link).searchParams.get("token");
  r = await op(manager, { op: "Add member", name: "Hosur Client", email: "client@example.test", role: "Client" });
  clientInvite = new URL(r.data.invitation.link).searchParams.get("token");
  assert.ok(r.data.invites[r.data.people.at(-1).id], "pending invitation is listed for the manager");

  const info = await anon.call("/api/invitations?token=" + techInvite);
  assert.deepEqual([info.data.email, info.data.role, info.data.existing], ["tara@example.test", "Technician", false]);
  assert.equal((await anon.call("/invite?token=" + techInvite)).status, 200);
  const weak = await tech.call("/api/invitations", { method: "POST", headers: { "X-Cube": "1" }, json: { token: techInvite, password: "short" } });
  assert.equal(weak.status, 400);
  const ok = await tech.call("/api/invitations", { method: "POST", headers: { "X-Cube": "1" }, json: { token: techInvite, password: "tech-pass-1234", name: "Tara T." } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const again = await anon.call("/api/invitations", { method: "POST", headers: { "X-Cube": "1" }, json: { token: techInvite, password: "tech-pass-1234" } });
  assert.equal(again.status, 410, "an invitation works once");

  await admin.query(`UPDATE ${database}.invitations SET expires_at = ? WHERE email = 'client@example.test'`, [new Date(Date.now() - 1000)]);
  const expired = await viewer.call("/api/invitations", { method: "POST", headers: { "X-Cube": "1" }, json: { token: clientInvite, password: "client-pass-123" } });
  assert.equal(expired.status, 410, "expired invitations are refused");
  const d = await state(manager);
  const clientId = d.people.find((p) => p.email === "client@example.test").id;
  r = await manager.post({ op: "Send invitation", id: clientId, version: d.version });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const fresh = new URL(r.data.invitation.link).searchParams.get("token");
  const accepted = await viewer.call("/api/invitations", { method: "POST", headers: { "X-Cube": "1" }, json: { token: fresh, password: "client-pass-123" } });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.data));
  assert.ok(viewer.jar.has("cube.session_token"));
});

test("technician cannot punch until the manager configures the real site", async () => {
  const me = await state(tech);
  assert.equal(me.people.find((p) => p.id === me.me).role, "Technician");
  assert.equal(me.demo, false);
  const r = await punch(tech, "Check in", at(10));
  assert.equal(r.data.result.outcome, "not_configured");
  assert.equal((await op(tech, { op: "Attendance site", siteLat: site.lat, siteLng: site.lng, radius: 150, siteAccuracy: 50, enabled: "1" })).status, 400, "technicians cannot change the site");
  const set = await op(manager, { op: "Attendance site", siteLat: site.lat, siteLng: site.lng, radius: 150, siteAccuracy: 50, enabled: "1" });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.deepEqual([set.data.site.radius, set.data.site.enabled, set.data.site.demo], [150, true, false]);
  const seen = await state(tech);
  assert.deepEqual([seen.site.lat, seen.site.lng, seen.site.radius], [0, 0, 150], "technicians do not receive the site coordinates");
});

test("outside, low-accuracy and stale readings do not record attendance", async () => {
  let r = await punch(tech, "Check in", at(400, 1));
  assert.equal(r.data.result.outcome, "outside");
  assert.ok(r.data.result.distance > 390 && r.data.result.distance < 410);
  r = await punch(tech, "Check in", at(20), { accuracy: 120 });
  assert.equal(r.data.result.outcome, "low_accuracy");
  r = await punch(tech, "Check in", at(20), { age: 600 });
  assert.equal(r.data.result.outcome, "stale");
  r = await tech.post({ op: "Attendance punch", action: "Check in", requestId: crypto.randomUUID(), lat: "abc", lng: 77, accuracy: 5, fixedAt: Date.now() });
  assert.equal(r.status, 400);
  const d = await state(tech);
  assert.ok(!d.records.some((x) => x.kind === "Attendance"), "no shift was recorded");
});

test("attendance refuses missing, expired, malformed and invalid selfie evidence", async () => {
  const invalid = [
    [{}, /Capture a selfie/],
    [{ ...selfieFields(), faceCount: "0" }, /exactly one/],
    [{ ...selfieFields(), faceCount: "2" }, /exactly one/],
    [{ ...selfieFields(), photoTakenAt: Date.now() - 6 * 60e3 }, /expired/],
    [{ ...selfieFields(), photoTakenAt: Date.now() + 60e3 }, /expired/],
    [{ ...selfieFields(), selfie: new Blob(["not a jpeg"], { type: "image/jpeg" }) }, /could not be read/],
    [{ ...selfieFields(), selfie: new Blob([photoBytes], { type: "application/pdf" }) }, /JPG or PNG/],
    [{ ...selfieFields(), selfie: new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: "image/jpeg" }) }, /up to 2 MB/],
  ];
  for (const [evidence, error] of invalid) {
    const response = await punch(tech, "Check in", at(10), { evidence });
    assert.equal(response.status, 400, JSON.stringify(response.data));
    assert.match(response.data.error, error);
  }
  assert.ok(!(await state(tech)).records.some(r => r.kind === "Attendance"));
});

test("normal check in is idempotent across repeated taps and network retries", async () => {
  const requestId = crypto.randomUUID();
  const before = Date.now();
  const results = await Promise.all(Array.from({ length: 5 }, () => punch(tech, "Check in", at(30, 2), { requestId })));
  for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.data));
  const ids = new Set(results.map((r) => r.data.result.recordId));
  assert.equal(ids.size, 1, "every retry returns the same punch");
  assert.equal(results.filter((r) => !r.data.result.duplicate).length, 1);
  firstShift = [...ids][0];
  const d = await state(tech);
  const shifts = d.records.filter((x) => x.kind === "Attendance");
  assert.equal(shifts.length, 1);
  assert.equal(shifts[0].status, "On site");
  assert.ok(Date.parse(shifts[0].created) >= before - 1000 && Date.parse(shifts[0].created) <= Date.now() + 1000, "server time is used");
  const [[{ n }]] = await admin.query(`SELECT COUNT(*) n FROM ${database}.attendance_requests WHERE request_id = ?`, [requestId]);
  assert.equal(n, 1);
  assert.ok(shifts[0].inPhoto && shifts[0].inPhotoAt);
  const [[{ photos }]] = await admin.query(`SELECT COUNT(*) photos FROM ${database}.attachments WHERE storage_key = ?`, [shifts[0].inPhoto]);
  assert.equal(photos, 1, "concurrent retries save only one photo");
  // A retry of an accepted request returns the saved result even without resending the photo.
  const retry = await punch(tech, "Check in", at(30), { requestId, evidence: {} });
  assert.equal(retry.data.result.duplicate, true);
  const second = await punch(tech, "Check in", at(30));
  assert.equal(second.data.result.outcome, "rejected", "a new tap after check-in cannot punch again");
  const replay = await punch(tech, "Check out", at(30), { requestId });
  assert.equal(replay.status, 400, "a request id cannot be reused for another action");
});

test("an out-of-site check out goes to manager review without changing the shift", async () => {
  const miss = await punch(tech, "Check out", at(600, 3));
  assert.equal(miss.data.result.outcome, "outside");
  const withoutPhoto = await tech.post({ op: "Attendance review", action: "Check out", requestId: miss.data.result.requestId, note: "Missing evidence" });
  assert.equal(withoutPhoto.status, 400, "review requests require photo evidence too");
  const ask = await tech.post({ op: "Attendance review", action: "Check out", requestId: miss.data.result.requestId, note: "Called to the pump house outside the gate", ...selfieFields() });
  assert.equal(ask.status, 200, JSON.stringify(ask.data));
  assert.equal(ask.data.result.outcome, "review");
  const dup = await tech.post({ op: "Attendance review", action: "Check out", requestId: miss.data.result.requestId, note: "again", ...selfieFields() });
  assert.equal(dup.status, 400);
  const d = await state(tech);
  assert.equal(d.records.find((x) => x.id === firstShift).status, "On site", "pending exception leaves the shift open");
  const mine = d.records.find((x) => x.kind === "Exception");
  assert.equal(mine.lat, undefined, "technician view omits coordinates");
  const staleReview = await tech.post({ op: "Attendance review", action: "Check in", reason: "stale", note: "x" });
  assert.equal(staleReview.status, 400);
});

test("manager reviews the exception with a recorded reason; technicians cannot", async () => {
  const d = await state(manager);
  const ex = d.records.find((x) => x.kind === "Exception" && x.status === "Pending");
  assert.ok(ex.lat && ex.lng && ex.distance, "manager sees the location evidence");
  assert.ok(ex.photo && ex.photoAt, "manager sees selfie evidence for the review");
  assert.equal((await op(tech, { op: "Approve exception", id: ex.id, note: "self" })).status, 400);
  assert.equal((await op(manager, { op: "Approve exception", id: ex.id })).status, 400, "a reason is required");
  const r = await op(manager, { op: "Approve exception", id: ex.id, note: "Confirmed with the site supervisor" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const decided = r.data.records.find((x) => x.id === ex.id);
  assert.deepEqual([decided.status, decided.reviewer, decided.response], ["Approved", r.data.me, "Confirmed with the site supervisor"]);
  assert.ok(decided.reviewed);
  const shift = r.data.records.find((x) => x.id === firstShift);
  assert.deepEqual([shift.status, shift.out, shift.outVia], ["Completed", ex.attempted, "Manager approved"]);
  assert.equal(shift.outPhoto, ex.photo, "approved checkout retains the review selfie");
  assert.equal((await op(manager, { op: "Decline exception", id: ex.id, note: "late" })).status, 400, "decisions are final");
});

test("client sees confirmed attendance times only", async () => {
  const d = await state(viewer);
  assert.equal(d.people.find((p) => p.id === d.me).role, "Client");
  assert.equal(d.site, null);
  assert.ok(!d.records.some((x) => x.kind === "Exception" || x.kind === "Leave"));
  const shift = d.records.find((x) => x.id === firstShift);
  assert.deepEqual(Object.keys(shift).sort(), ["by", "created", "date", "id", "kind", "out", "status"]);
  const text = JSON.stringify(d);
  for (const leak of ['"lat"', '"lng"', "outDist", "inAcc", "pump house", "supervisor"]) assert.ok(!text.includes(leak), leak);
  assert.equal((await op(viewer, { op: "Raise alert", title: "x", point: "y", note: "z" })).status, 400, "clients are read-only");
  assert.equal((await state(viewer, "?mode=demo")).demo, false, "only the owner can open the demo");
  assert.equal((await viewer.api("?file=DOC-LEGACY1")).status, 200);
  assert.equal((await tech.api("?file=DOC-LEGACY1")).status, 404, "technicians cannot download documents they cannot see");
  for (const side of ["in", "out"]) {
    const query = `?photo=${firstShift}&side=${side}`;
    const own = await tech.api(query);
    assert.equal(own.status, 200);
    assert.equal(own.headers.get("content-type"), "image/jpeg");
    assert.match(own.headers.get("cache-control"), /no-store/);
    assert.equal((await manager.api(query)).status, 200);
    assert.equal((await viewer.api(query)).status, 404, "clients cannot fetch selfies even with a known record id");
    assert.equal((await anon.api(query)).status, 401);
  }
});

test("manager can open the demo workspace with its 100 m sample site and role preview", async () => {
  const demo = await state(manager, "?mode=demo");
  assert.equal(demo.demo, true);
  assert.ok(demo.records.length > 50);
  assert.equal(demo.site.radius, demoSite.radius);
  const preview = await state(manager, "?mode=demo&role=p4");
  assert.equal(preview.people.find((p) => p.id === preview.me).role, "Technician");
  assert.equal((await state(tech, "?mode=demo")).demo, false);
  const project = await state(manager, "?mode=project");
  assert.equal(project.site.radius, 150, "demo settings never leak into the project");
});

test("GPS checkout saves its own selfie and other technicians cannot retrieve it", async () => {
  const query = "?mode=demo&role=p1";
  const before = await state(manager, query);
  const shift = before.records.find(r => r.kind === "Attendance" && r.by === "p1" && !r.out);
  assert.ok(shift, "demo technician has an open shift");
  const png = await sharp(photoBytes).png().withMetadata().toBuffer();
  const response = await punch(manager, "Check out", demoSite, { query, evidence: { ...selfieFields(), selfie: new Blob([png], { type: "image/png" }) } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.equal(response.data.result.outcome, "accepted");
  const saved = response.data.records.find(r => r.id === shift.id);
  assert.ok(saved.outPhoto && saved.outPhotoAt);
  const [[row]] = await admin.query(`SELECT content FROM ${database}.attachments WHERE storage_key = ?`, [saved.outPhoto]);
  const metadata = await sharp(row.content).metadata();
  assert.equal(metadata.format, "jpeg", "uploaded images are re-encoded");
  assert.equal(metadata.exif, undefined, "camera metadata is stripped");
  assert.equal((await manager.api(`${query}&photo=${shift.id}&side=out`)).status, 200);
  assert.equal((await manager.api(`?mode=demo&role=p2&photo=${shift.id}&side=out`)).status, 404);
  assert.equal((await manager.api(`?mode=demo&role=p1&photo=${shift.id}&side=invalid`)).status, 404);
});

test("live updates re-check the session and stop when access is revoked", async () => {
  const res = await fetch(base + "/api?stream=1&version=0", { headers: { Cookie: [...tech.jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
  assert.equal(res.status, 200);
  const reader = res.body.getReader(), dec = new TextDecoder();
  let text = "";
  while (!text.includes("event: update")) text += dec.decode((await reader.read()).value);
  const out = await punch(tech, "Check in", at(10));
  assert.equal(out.data.result.outcome, "rejected", "today's shift is already complete");
  // Revoke the technician's session server-side while the stream is open.
  await admin.query(`DELETE FROM ${database}.auth_session WHERE userId = (SELECT id FROM ${database}.auth_user WHERE email = 'tara@example.test')`);
  const deadline = Date.now() + 12000;
  let done = false;
  while (Date.now() < deadline && !done) {
    const chunk = await Promise.race([reader.read(), delay(12000).then(() => ({ done: true }))]);
    if (chunk.value) text += dec.decode(chunk.value);
    done = chunk.done || text.includes("event: denied");
  }
  assert.ok(text.includes("event: denied"), "stream reports the revoked session");
  assert.equal((await tech.api()).status, 401);
});

test("deactivation and sign-out end access immediately", async () => {
  assert.equal((await viewer.call("/api/auth/sign-out", { method: "POST", json: {} })).status, 200);
  assert.equal((await viewer.api()).status, 401);
  assert.equal((await viewer.signIn("client@example.test", "client-pass-123")).status, 200);
  const d = await state(manager);
  const clientId = d.people.find((p) => p.email === "client@example.test").id;
  assert.equal((await manager.post({ op: "Deactivate", id: clientId, version: d.version })).status, 200);
  assert.equal((await viewer.api()).status, 401, "sessions of a deactivated member are revoked");
  assert.equal((await viewer.signIn("client@example.test", "client-pass-123")).status, 200);
  assert.equal((await viewer.api()).status, 403, "a valid account without an active membership is refused");
});

test("password reset by emailed link signs out other sessions", async () => {
  const other = client("manager-2");
  assert.equal((await other.signIn("lead@example.test", "manager-pass-123")).status, 200);
  const r = await anon.call("/api/auth/request-password-reset", { method: "POST", json: { email: "lead@example.test", redirectTo: base + "/reset-password" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let link;
  for (let i = 0; i < 20 && !link; i++) { link = logs.match(/reset-password\?token=([\w-]+)/)?.[1]; if (!link) await delay(200); }
  assert.ok(link, "reset link is printed when email is not configured on a local install");
  assert.equal((await anon.call("/reset-password?token=" + link)).status, 200);
  const reset = await anon.call("/api/auth/reset-password", { method: "POST", json: { token: link, newPassword: "manager-new-pass-1" } });
  assert.equal(reset.status, 200, JSON.stringify(reset.data));
  assert.equal((await other.api()).status, 401);
  assert.equal((await manager.signIn("lead@example.test", "manager-pass-123")).status, 401);
  assert.equal((await manager.signIn("lead@example.test", "manager-new-pass-1")).status, 200);
  assert.equal((await anon.call("/api/auth/reset-password", { method: "POST", json: { token: link, newPassword: "another-pass-12" } })).status, 400, "reset tokens are single-use");
});

test("local identity shortcut works only on a direct loopback request", async () => {
  const local = client("local");
  assert.equal((await local.call("/api/local", { method: "POST", headers: { "X-Cube": "1", "X-Forwarded-For": "203.0.113.9" } })).status, 403);
  assert.equal((await local.call("/api/local", { method: "POST", headers: { "X-Cube": "1" } })).status, 204);
  const d = await state(local);
  assert.equal(d.demo, true, "local shortcut opens the demo");
  assert.equal((await local.api("", { headers: { "X-Forwarded-For": "203.0.113.9" } })).status, 401, "proxied requests cannot use it");
});
