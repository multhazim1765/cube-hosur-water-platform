// Applies db/migrations in order and records each one in schema_migrations.
// Migrations are additive (CREATE TABLE IF NOT EXISTS / guarded data steps), so
// existing workspaces, attendance history and attachments are preserved.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createConnection } from "mysql2/promise";
import { mysqlConfig } from "../db/config.mjs";

const dir = new URL("../db/migrations/", import.meta.url);
const files = (await readdir(dir)).filter((f) => /^\d{3}_.+\.(sql|mjs)$/.test(f)).sort();
const connection = await createConnection({ ...mysqlConfig(), multipleStatements: true });
try {
  await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    checksum CHAR(64) NOT NULL,
    applied_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const [rows] = await connection.query("SELECT id, checksum FROM schema_migrations");
  const applied = new Map(rows.map((r) => [r.id, r.checksum]));
  let count = 0;
  for (const file of files) {
    const source = await readFile(new URL(file, dir), "utf8");
    const checksum = createHash("sha256").update(source).digest("hex");
    if (applied.has(file)) {
      if (applied.get(file) !== checksum) console.warn(`Warning: ${file} changed after it was applied. It will not be re-run.`);
      continue;
    }
    if (file.endsWith(".sql")) {
      await connection.query(source);
    } else {
      const step = await import(new URL(file, dir).href);
      await connection.beginTransaction();
      try {
        await step.up(connection);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    }
    await connection.query("INSERT INTO schema_migrations (id, checksum, applied_at) VALUES (?, ?, ?)", [file, checksum, new Date()]);
    console.log(`Applied ${file}`);
    count++;
  }
  console.log(count ? `${count} migration(s) applied.` : "Database schema is up to date.");
} finally {
  await connection.end();
}
