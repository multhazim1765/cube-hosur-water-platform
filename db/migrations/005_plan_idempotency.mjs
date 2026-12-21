// Additive, backward-compatible migration for plan activation idempotency (BUG-006).
// Preserves all existing testing_plans, schedule items, and records.
export async function up(connection) {
  const [cols] = await connection.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'testing_plans'`,
  );
  const existing = new Set(cols.map((c) => c.COLUMN_NAME));
  if (!existing.has("client_request_id")) {
    await connection.query(
      "ALTER TABLE testing_plans ADD COLUMN client_request_id VARCHAR(64) COLLATE utf8mb4_bin NULL",
    );
  }
  if (!existing.has("request_hash")) {
    await connection.query(
      "ALTER TABLE testing_plans ADD COLUMN request_hash CHAR(64) NULL",
    );
  }
  const [indexes] = await connection.query(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'testing_plans' AND INDEX_NAME = 'uq_plan_request'`,
  );
  if (!indexes.length) {
    await connection.query(
      "ALTER TABLE testing_plans ADD UNIQUE KEY uq_plan_request (project_name, client_request_id)",
    );
  }
}
