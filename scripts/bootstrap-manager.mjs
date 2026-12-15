// Links the first project manager's sign-in account to the existing project owner.
//
//   npm run auth:bootstrap -- --email lead@example.org [--name "A. Multhazim"] [--reset-password] [--force]
//
// The password is read from CUBE_BOOTSTRAP_PASSWORD or prompted for (hidden).
// Only the owner's sign-in link (uid), email and optionally name change: every record,
// attendance entry, attachment and other member in the workspace is preserved.
// If the project workspace does not exist yet, an empty one is created.
import { createInterface } from "node:readline";
import { hashPassword } from "better-auth/crypto";
import { createConnection } from "mysql2/promise";
import { mysqlConfig } from "../db/config.mjs";
import { seed, manager } from "../app/model.ts";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const fail = (message) => {
  console.error(`Bootstrap stopped: ${message}`);
  process.exit(1);
};

const email = (option("email") || "").trim().toLowerCase();
const name = option("name")?.trim();
if (!/^\S+@\S+\.\S+$/.test(email)) fail('pass the manager email, e.g. npm run auth:bootstrap -- --email lead@example.org');

async function askHidden(question) {
  if (!process.stdin.isTTY) fail("set CUBE_BOOTSTRAP_PASSWORD when not running in an interactive terminal.");
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
  const answer = await new Promise((resolve) => rl.question(question, resolve));
  rl.close();
  process.stdout.write("\n");
  return answer;
}

const connection = await createConnection(mysqlConfig());
try {
  const [tables] = await connection.query("SHOW TABLES LIKE 'auth_user'");
  if (!tables.length) fail("auth tables are missing. Run npm run setup (or npm run db:migrate) first.");

  const [[existing]] = await connection.execute("SELECT id, name FROM auth_user WHERE email = ?", [email]);
  let password;
  if (!existing || flag("reset-password")) {
    password = process.env.CUBE_BOOTSTRAP_PASSWORD || await askHidden("Password for the manager account (10+ characters): ");
    if (password.length < 10 || password.length > 128) fail("use a password of 10 to 128 characters.");
    if (!process.env.CUBE_BOOTSTRAP_PASSWORD && password !== await askHidden("Repeat the password: ")) fail("the passwords do not match.");
  }

  await connection.beginTransaction();
  const [[row]] = await connection.query("SELECT version, data FROM projects WHERE name = 'project' FOR UPDATE");
  let project = row ? JSON.parse(row.data) : seed(undefined, email, false);
  const owner = project.people[0];
  if (!owner || owner.role !== manager) fail("the project workspace has no project owner to link.");
  const now = new Date();

  let userId = existing?.id;
  if (owner.uid && owner.uid !== "local" && owner.uid !== userId && !flag("force")) {
    fail("the project owner is already linked to another account. Re-run with --force to relink it.");
  }
  const other = project.people.find((p) => p !== owner && (p.email || "").toLowerCase() === email);
  if (other) fail(`${email} already belongs to another member (${other.name}). Use a different email or remove that member first.`);
  if (userId && project.people.some((p) => p !== owner && p.uid === userId)) fail("that account is linked to another member.");

  if (!userId) {
    userId = crypto.randomUUID();
    await connection.execute(
      "INSERT INTO auth_user (id, name, email, emailVerified, image, createdAt, updatedAt) VALUES (?, ?, ?, TRUE, NULL, ?, ?)",
      [userId, name || owner.name, email, now, now],
    );
    await connection.execute(
      "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)",
      [crypto.randomUUID(), userId, userId, await hashPassword(password), now, now],
    );
  } else if (password) {
    const [result] = await connection.execute(
      "UPDATE auth_account SET password = ?, updatedAt = ? WHERE userId = ? AND providerId = 'credential'",
      [await hashPassword(password), now, userId],
    );
    if (!result.affectedRows) {
      await connection.execute(
        "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)",
        [crypto.randomUUID(), userId, userId, await hashPassword(password), now, now],
      );
    }
    await connection.execute("DELETE FROM auth_session WHERE userId = ?", [userId]);
  }

  owner.uid = userId;
  owner.email = email;
  if (name) owner.name = name;
  owner.active = true;
  if (row) {
    await connection.execute("UPDATE projects SET version = version + 1, data = ? WHERE name = 'project'", [JSON.stringify(project)]);
  } else {
    await connection.execute("INSERT INTO projects (name, version, data) VALUES ('project', 1, ?)", [JSON.stringify(project)]);
  }
  await connection.commit();
  console.log(`Linked ${email} to the project owner (${owner.name}). ${project.records.length} records and ${project.people.length - 1} other member(s) were kept.`);
  console.log("Sign in at your app URL with this email. The demo workspace is available from Settings or the profile menu.");
} catch (error) {
  await connection.rollback().catch(() => {});
  throw error;
} finally {
  await connection.end();
}
