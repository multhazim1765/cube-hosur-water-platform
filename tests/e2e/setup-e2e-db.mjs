import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { createConnection } from "mysql2/promise";
import { up as up005 } from "../../db/migrations/005_plan_idempotency.mjs";

const adminIni = await readFile(new URL("../../.mysql/admin.ini", import.meta.url), "utf8");
const user = adminIni.match(/^user=(.+)$/m)?.[1]?.trim() || "root";
const password = adminIni.match(/^password=(.+)$/m)?.[1]?.trim() || "";
const port = Number(adminIni.match(/^port=(\d+)$/m)?.[1] || 3307);
const dbName = "cube_pw_e2e";
const testPass = "QaTestPass!2026";

const admin = await createConnection({
  host: "127.0.0.1",
  port,
  user,
  password,
  multipleStatements: true,
  allowPublicKeyRetrieval: true,
});

try {
  await admin.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
  await admin.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const conn = await createConnection({
    host: "127.0.0.1",
    port,
    user,
    password,
    database: dbName,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
  });

  const baseSql = await readFile(new URL("../../db/mysql.sql", import.meta.url), "utf8");
  await conn.query(baseSql);
  for (const f of ["001_auth.sql", "002_invitations_attendance.sql", "004_water_testing.sql"]) {
    const sql = await readFile(new URL(`../../db/migrations/${f}`, import.meta.url), "utf8");
    await conn.query(sql);
  }
  await up005(conn);

  const hashed = await hashPassword(testPass);
  const now = new Date();
  const accounts = [
    { id: "owner", uid: "uid-qa-manager", name: "QA Manager", email: "qa-manager@cube.test", role: "Project manager" },
    { id: "t1", uid: "uid-qa-tech", name: "QA Technician", email: "qa-tech@cube.test", role: "Technician" },
    { id: "c1", uid: "uid-qa-client", name: "QA Client", email: "qa-client@cube.test", role: "Client" },
  ];

  for (const a of accounts) {
    await conn.execute(
      `INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`,
      [a.uid, a.name, a.email, now, now],
    );
    await conn.execute(
      `INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
      [randomUUID(), a.uid, a.uid, hashed, now, now],
    );
  }

  const project = {
    start: "2026-12-01",
    end: "2027-05-30",
    reference: "QA-PW-E2E",
    people: accounts.map((a) => ({
      id: a.id,
      uid: a.uid,
      name: a.name,
      role: a.role,
      email: a.email,
      active: true,
    })),
    records: [],
    events: [],
    read: {},
    clientView: { Report: true, Test: true, Alert: true, Attendance: true, Team: true, Document: true, Log: true },
  };
  await conn.execute("INSERT INTO projects (name, version, data) VALUES ('project', 1, ?)", [JSON.stringify(project)]);
  await conn.end();
  console.log(`Isolated Playwright DB '${dbName}' initialized with 3 synthetic accounts.`);
} finally {
  await admin.end();
}
