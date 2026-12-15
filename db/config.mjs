export function mysqlConfig(env = process.env) {
  if (!env.MYSQL_DATABASE || !env.MYSQL_USER) {
    throw new Error("Set MYSQL_DATABASE and MYSQL_USER in .env.local before connecting.");
  }

  const host = env.MYSQL_HOST || "127.0.0.1";
  return {
    host,
    port: Number(env.MYSQL_PORT || 3306),
    database: env.MYSQL_DATABASE,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD || "",
    ssl: env.MYSQL_TLS === "1" ? { rejectUnauthorized: true } : undefined,
    allowPublicKeyRetrieval: host === "127.0.0.1" || host === "::1",
    charset: "utf8mb4",
    jsonStrings: true,
    // Store and read DATETIME values as UTC regardless of server or host time zone.
    timezone: "Z",
  };
}
