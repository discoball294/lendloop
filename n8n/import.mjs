// Runs once inside the n8n image before n8n starts. Secrets go into encrypted n8n credentials,
// never into the workflow files.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { CONVEX_SITE_URL, CONVEX_TO_N8N_SECRET, N8N_TO_CONVEX_SECRET } = process.env;
if (!CONVEX_SITE_URL || !CONVEX_TO_N8N_SECRET || !N8N_TO_CONVEX_SECRET) {
  throw new Error("Missing settings. Run: npm run setup:n8n");
}

const n8n = (...args) => execFileSync("n8n", args, { stdio: "inherit" });
const dir = mkdtempSync(join(tmpdir(), "lendloop-"));
try {
  const credentials = join(dir, "credentials.json");
  writeFileSync(
    credentials,
    JSON.stringify([
      { id: "lendloopHmacIn01", name: "Convex to n8n secret", type: "crypto", data: { hmacSecret: CONVEX_TO_N8N_SECRET } },
      { id: "lendloopHmacOut1", name: "n8n to Convex secret", type: "crypto", data: { hmacSecret: N8N_TO_CONVEX_SECRET } },
      { id: "lendloopSmtp0001", name: "LendLoop email", type: "smtp", data: { host: "mailpit", port: 1025, secure: false, disableStartTls: true, user: "", password: "" } },
    ]),
    { mode: 0o600 },
  );
  n8n("import:credentials", `--input=${credentials}`);

  const source = "/lendloop/workflows";
  // "errors" sorts first, so the other two can point at it.
  for (const file of readdirSync(source).sort()) {
    const text = readFileSync(join(source, file), "utf8").replaceAll("__CONVEX_SITE_URL__", CONVEX_SITE_URL);
    const target = join(dir, file);
    writeFileSync(target, text);
    n8n("import:workflow", `--input=${target}`);
    n8n("publish:workflow", `--id=${JSON.parse(text).id}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
