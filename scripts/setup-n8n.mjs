// Creates the two signing secrets, saves them for Docker in .env.n8n and sets them in Convex.
// Usage: npm run setup:n8n [-- <Convex site URL as seen from Docker>]
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const read = (file) =>
  existsSync(file)
    ? Object.fromEntries([...readFileSync(file, "utf8").matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map(([, key, value]) => [key, value.trim()]))
    : {};

const app = read(".env.local");
const saved = read(".env.n8n");
const site = process.argv[2] ?? saved.CONVEX_SITE_URL ?? app.NEXT_PUBLIC_CONVEX_SITE_URL?.replace(/127\.0\.0\.1|localhost/, "host.docker.internal");
if (!site) throw new Error("NEXT_PUBLIC_CONVEX_SITE_URL is missing. Run npx convex dev first.");

const secret = () => randomBytes(32).toString("hex");
const settings = {
  CONVEX_SITE_URL: site,
  CONVEX_TO_N8N_SECRET: saved.CONVEX_TO_N8N_SECRET ?? secret(),
  N8N_TO_CONVEX_SECRET: saved.N8N_TO_CONVEX_SECRET ?? secret(),
};
writeFileSync(".env.n8n", Object.entries(settings).map(([key, value]) => `${key}=${value}\n`).join(""), { mode: 0o600 });

const convex = {
  N8N_WEBHOOK_URL: process.env.N8N_WEBHOOK_URL ?? "http://127.0.0.1:5678/webhook/lendloop-events",
  CONVEX_TO_N8N_SECRET: settings.CONVEX_TO_N8N_SECRET,
  N8N_TO_CONVEX_SECRET: settings.N8N_TO_CONVEX_SECRET,
};
for (const [key, value] of Object.entries(convex)) {
  const result = spawnSync(process.execPath, ["node_modules/convex/bin/main.js", "env", "set", key, value], { stdio: ["ignore", "ignore", "inherit"] });
  if (result.status !== 0) throw new Error(`Could not set ${key} in Convex.`);
}
console.log(`Ready. n8n will call ${site}. Next: docker compose up -d`);
