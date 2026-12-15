// Explicit operator-only runner. The random transfer capability lives only in
// this process and is never printed, written to disk or placed in arguments.
import { randomBytes, createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { loadEnv } from "vite";

if (!process.argv.includes("--execute-approved-transfer")) {
  console.log("Requires explicit approval and --execute-approved-transfer. No network request made.");
  process.exit(0);
}
const env = loadEnv("production", process.cwd(), "VITE_");
if (env.VITE_SUPABASE_URL !== "https://pmpspnvfgkzprgntihtx.supabase.co") throw Error("Unexpected project; stop.");
const key = process.env.SZ_TRANSFER_PUBLIC_JWT || env.VITE_SUPABASE_ANON_KEY;
if (!key || !key.startsWith("eyJ")) throw Error("Existing public JWT required by verified gateway.");
const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
if (claims.role !== "anon" || claims.ref !== "pmpspnvfgkzprgntihtx") throw Error("Only this project's PUBLIC anon key is accepted.");
const capability = randomBytes(32).toString("hex");
const expiresAt = Date.now() + 2 * 3600000;
console.log(JSON.stringify({ ready: true, capabilityHash: createHash("sha256").update(capability).digest("hex"), expiresAt }));
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  const command = line.trim();
  if (command === "quit") break;
  if (!/^(copy|retire) (all|0|8|16|24|32|40|48|56|64)$/.test(command)) {
    console.log(JSON.stringify({ error: "Use copy/retire all or a fixed batch offset; quit closes the runner." }));
    continue;
  }
  const [action, range] = command.split(" ");
  const offsets = range === "all" ? [0,8,16,24,32,40,48,56,64] : [Number(range)];
  try {
    for (const offset of offsets) {
      const response = await fetch(env.VITE_SUPABASE_URL + "/functions/v1/sz-jewelry-private-transfer-20261215", {
        method: "POST", signal: AbortSignal.timeout(90000),
        headers: { authorization: "Bearer " + key, apikey: key, "content-type": "application/json", "x-transfer-capability": capability },
        body: JSON.stringify({ action, offset }),
      });
      const report = await response.json();
      if (!response.ok) throw Error(`Transfer ${response.status}: ${report.error ?? "request_failed"}`);
      console.log(JSON.stringify(report));
    }
    console.log(JSON.stringify({ completed: action, batches: offsets.length }));
  } catch (error) {
    console.log(JSON.stringify({ error: error instanceof Error ? error.message : "Transfer failed" }));
  }
}
input.close();
