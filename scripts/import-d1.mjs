import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createConnection } from "mysql2/promise";
import { mysqlConfig } from "../db/config.mjs";

const [source, attachmentDirectory] = process.argv.slice(2);
if (!source) throw new Error("Usage: npm run db:import-d1 -- <D1 database.sqlite> [exported-attachments]");

const { DatabaseSync } = await import("node:sqlite");
const sqlite = new DatabaseSync(source, { readOnly: true });
let projects;
try {
  projects = sqlite.prepare("SELECT name, version, data FROM projects").all();
} finally {
  sqlite.close();
}
if (!projects.length) throw new Error("The source contains no workspaces.");

const connection = await createConnection(mysqlConfig());
let records = 0;
let attachments = 0;
try {
  await connection.beginTransaction();
  for (const { name, version, data } of projects) {
    if (name !== "demo" && name !== "project") throw new Error("Unknown workspace in the import.");
    const project = JSON.parse(data);
    if (!Array.isArray(project.people) || !Array.isArray(project.records)) {
      throw new Error(`Invalid workspace data in ${name}.`);
    }
    await connection.execute("INSERT INTO projects (name, version, data) VALUES (?, ?, ?)", [name, version, data]);
    records += project.records.length;

    for (const key of new Set(project.records.map(record => record.key).filter(Boolean))) {
      if (!attachmentDirectory || !key.startsWith(name + "/") || !/^(project|demo)\/[a-f0-9-]{36}$/i.test(key)) {
        throw new Error(`Provide the exported attachment directory for workspace ${name}.`);
      }
      const content = await readFile(join(attachmentDirectory, key));
      await connection.execute(
        "INSERT INTO attachments (storage_key, project_name, content) VALUES (?, ?, ?)",
        [key, name, content],
      );
      attachments++;
    }
  }
  await connection.commit();
  console.log(`Imported ${projects.length} workspaces, ${records} records and ${attachments} attachments.`);
} catch (error) {
  await connection.rollback();
  if (error.code === "ER_DUP_ENTRY") {
    throw new Error("A workspace already exists in MySQL. Use an empty database for the import.");
  }
  throw error;
} finally {
  await connection.end();
}
