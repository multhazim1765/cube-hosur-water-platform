// Adds demo-only GPS site settings (100 m radius) to an existing demo workspace.
// The project workspace is left without site settings: a manager must enter the
// real Hosur coordinates before GPS attendance is enabled there.
export const description = "Demo GPS site settings";
export async function up(connection) {
  const [rows] = await connection.query("SELECT version, data FROM projects WHERE name = 'demo' FOR UPDATE");
  const row = rows[0];
  if (!row) return;
  const data = JSON.parse(row.data);
  if (data.site) return;
  data.site = { lat: 12.740880, lng: 77.825290, radius: 100, accuracy: 50, enabled: true, demo: true, updated: new Date().toISOString(), by: "owner" };
  await connection.query("UPDATE projects SET version = version + 1, data = ? WHERE name = 'demo'", [JSON.stringify(data)]);
}
