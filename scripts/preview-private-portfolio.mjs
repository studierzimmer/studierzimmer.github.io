// Loopback preview. Demo is isolated; --remote reads the configured Supabase.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
if (Number(process.versions.node.split(".")[0]) < 22 || !existsSync(vite)) {
  console.error("Sono necessari Node.js 22+ e le dipendenze del progetto già installate.");
  process.exit(1);
}
const remote = process.argv.includes("--remote");
const env = { ...process.env, ...(remote ? {
  VITE_SITE_CONTENT_MODE: "remote",
  VITE_PRIVATE_PORTFOLIO_DEMO: "false",
  VITE_PRIVATE_PORTFOLIO_REMOTE: "true",
} : {
  VITE_SITE_CONTENT_MODE: "local",
  VITE_PRIVATE_PORTFOLIO_DEMO: "true",
  VITE_PRIVATE_PORTFOLIO_REMOTE: "false",
  VITE_SUPABASE_URL: "http://127.0.0.1:54321",
  VITE_SUPABASE_ANON_KEY: "local-demo-no-production-key",
  VITE_SUPABASE_PUBLISHABLE_KEY: "local-demo-no-production-key",
}) };
console.log(remote ? "Anteprima con i contenuti Supabase esistenti: nessuna importazione o migrazione automatica." : "Demo locale isolata: nessun collegamento a Supabase.");
const child = spawn(process.execPath, [vite, "--host", "127.0.0.1", "--port", remote ? "8080" : "5173", "--strictPort"], { cwd: root, env, stdio: "inherit" });
child.on("error", (error) => { console.error(error.message); process.exitCode = 1; });
child.on("exit", (code) => { process.exitCode = code ?? 0; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
