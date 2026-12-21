import { randomBytes } from "node:crypto";
import { readFile, cp } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const run = (cmd, args, env = process.env) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit", env, shell: false });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(" ")} exited with ${code}`))));
  });

const adminIni = await readFile(new URL("../../.mysql/admin.ini", import.meta.url), "utf8");
const dbUser = adminIni.match(/^user=(.+)$/m)?.[1]?.trim() || "root";
const dbPass = adminIni.match(/^password=(.+)$/m)?.[1]?.trim() || "";
const dbPort = adminIni.match(/^port=(\d+)$/m)?.[1] || "3307";

// 1. Reset & seed isolated E2E MySQL database
await run(process.execPath, ["tests/e2e/setup-e2e-db.mjs"]);

// 2. Start isolated Next.js server against cube_pw_e2e ONLY
const serverEnv = {
  ...process.env,
  MYSQL_HOST: "127.0.0.1",
  MYSQL_PORT: dbPort,
  MYSQL_DATABASE: "cube_pw_e2e",
  MYSQL_USER: dbUser,
  MYSQL_PASSWORD: dbPass,
  MYSQL_TLS: "0",
  BETTER_AUTH_URL: "http://127.0.0.1:3099",
  BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
  CUBE_LOCAL_ACCESS: "0",
  CUBE_DEPLOYMENT: "local",
  NODE_ENV: "production",
};

const nextBin = path.resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "--hostname", "127.0.0.1", "--port", "3099"], {
  env: serverEnv,
  stdio: "inherit",
});

try {
  // Wait for server ready
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch("http://127.0.0.1:3099/sign-in");
      if (r.status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) throw new Error("Isolated E2E Next.js server did not become ready on port 3099.");

  // 3. Run Playwright Chromium E2E tests
  const pwBin = path.resolve("node_modules/@playwright/test/cli.js");
  await run(process.execPath, [pwBin, "test"], { ...process.env, BASE_URL: "http://127.0.0.1:3099" });
  await cp("playwright-report/index.html", "CUBE_Playwright_E2E_Report.html", { force: true }).catch(() => {});
  console.log("Playwright E2E finished cleanly. HTML report saved to CUBE_Playwright_E2E_Report.html.");
} finally {
  server.kill("SIGTERM");
}
