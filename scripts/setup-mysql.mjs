import { readFile } from "node:fs/promises";
import { createConnection } from "mysql2/promise";
import { mysqlConfig } from "../db/config.mjs";

const sql = await readFile(new URL("../db/mysql.sql", import.meta.url), "utf8");
const connection = await createConnection({ ...mysqlConfig(), multipleStatements: true });
try {
  await connection.query(sql);
  const [[{ version }]] = await connection.query("SELECT VERSION() AS version");
  console.log(`MySQL schema is ready on server ${version}.`);
} finally {
  await connection.end();
}
