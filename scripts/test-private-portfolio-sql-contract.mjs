// Static source-contract/scope checks only. This never loads credentials,
// connects to Postgres/Supabase, or executes any SQL statement.
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const source = read("supabase/sql/repair_private_portfolio.sql");
const sql = source.replace(/--[^\n]*/g, "");
assert.equal((sql.match(/^BEGIN;$/gm) ?? []).length, 1);
assert.equal((sql.match(/^COMMIT;$/gm) ?? []).length, 1);
assert.ok(sql.indexOf("NOTIFY pgrst,'reload schema'") < sql.indexOf("COMMIT;"));
assert.ok(sql.indexOf("COMMIT;") < sql.indexOf("SELECT 'PORTFOLIO_V1_READY'"));
assert.doesNotMatch(sql, /\b(?:DROP\s+(?:TABLE|SCHEMA|FUNCTION)|TRUNCATE|ALTER\s+(?:USER|ROLE)|REASSIGN\s+OWNED)\b/i, "repair cannot reset data, owner accounts or existing function identities");
assert.doesNotMatch(sql, /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.is_admin\s*\(/i);
assert.match(sql, /to_regclass\('storage\.buckets'\).*to_regclass\('storage\.objects'\)/s);
for (const prerequisite of ["public.is_admin()", "auth.uid()", "extensions.crypt(text,text)", "extensions.gen_salt(text,integer)", "extensions.digest(text,text)", "extensions.gen_random_bytes(integer)", "storage.allow_only_operation(text)"]) assert.ok(sql.includes(`to_regprocedure('${prerequisite}')`), prerequisite);
assert.match(sql, /id='sz-private-portfolio-v1' AND public IS DISTINCT FROM false\) THEN\s+RAISE EXCEPTION/);
assert.match(sql, /Incompatible private Portfolio column/);
assert.match(sql, /Incompatible existing Portfolio RPC/);

const expected = new Map([
  ["sz_portfolio_private.is_admin", { args: "", returns: "boolean" }],
  ["sz_portfolio_private.valid_token", { args: "p_token text", returns: "boolean" }],
  ["public.sz_portfolio_unlock", { args: "p_password text", returns: "jsonb" }],
  ["public.sz_portfolio_read", { args: "p_token text DEFAULT NULL", returns: "jsonb" }],
  ["public.sz_portfolio_save", { args: "p_manifest jsonb", returns: "void" }],
  ["public.sz_portfolio_set_password", { args: "p_password text", returns: "void" }],
  ["public.sz_portfolio_storage_admin", { args: "", returns: "boolean" }],
  ["public.sz_portfolio_guest_asset", { args: "p_name text", returns: "boolean" }],
]);
const expression = /CREATE OR REPLACE FUNCTION\s+([a-z_][\w.]*)\(([^)]*)\)\s+RETURNS\s+(\w+)\s+[\s\S]*?\bAS\s+(\$[a-z_]*\$)([\s\S]*?)\4\s*;/gi;
const functions = new Map();
let installation = sql;
for (const match of sql.matchAll(expression)) {
  const [whole, name, args, returns, , body] = match;
  assert.ok(expected.has(name), `unexpected function ${name}`);
  assert.equal(args, expected.get(name).args); assert.equal(returns, expected.get(name).returns);
  assert.match(whole, /SECURITY DEFINER SET search_path\s*=\s*pg_catalog\s+AS/i);
  functions.set(name, body); installation = installation.replace(whole, "");
}
assert.deepEqual([...functions.keys()].sort(), [...expected.keys()].sort());
assert.doesNotMatch(installation, /\b(?:UPDATE|DELETE\s+FROM)\s+\w+\.\w+/i, "applying/rerunning does not rotate passwords, rewrite manifests, revoke sessions or clear attempts");
assert.match(installation, /INSERT INTO sz_portfolio_private\.config\(singleton\) VALUES\(true\) ON CONFLICT DO NOTHING;/);
assert.match(installation, /INSERT INTO storage\.buckets\(id,name,public,file_size_limit,allowed_mime_types\)\s+VALUES\('sz-private-portfolio-v1','sz-private-portfolio-v1',false,8388608,ARRAY\['image\/jpeg','image\/png','image\/webp'\]\) ON CONFLICT\(id\) DO NOTHING;/);
const targets = [...sql.matchAll(/\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(\w+\.\w+)/gi)].map((match) => match[1]);
assert.ok(targets.every((name) => ["sz_portfolio_private.config", "sz_portfolio_private.sessions", "sz_portfolio_private.attempts", "storage.buckets"].includes(name)), `out-of-scope DML: ${targets}`);
const deletes = [...sql.matchAll(/\bDELETE\s+FROM\s+(\w+\.\w+)\b([^;]*);/gi)];
assert.equal(deletes.length, 4, "inspect both expiry cleanup and password-rotation DELETE statements");
for (const [, target, predicate] of deletes) {
  assert.match(predicate, /\bWHERE\s+\S/i, `${target}: DELETE requires an explicit predicate, including full password-rotation revocation`);
}
assert.doesNotMatch(sql, /\bSET\s+(?:LOCAL\s+|SESSION\s+)?(?:"?safeupdate"?\.)?"?(?:safeupdate|enabled)"?\s*(?:=|TO)\s*(?:off|false|0)/i, "repair must not disable safeupdate");
const tableNames = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+\.\w+)/gi)].map((match) => match[1]);
assert.deepEqual(tableNames.sort(), ["sz_portfolio_private.attempts", "sz_portfolio_private.config", "sz_portfolio_private.sessions"]);
assert.doesNotMatch(sql, /(?:GRANT|REVOKE)[^;]+ON\s+(?:TABLE\s+)?storage\.objects/i, "shared Storage table privileges are never replaced");
assert.doesNotMatch(sql, /ALTER TABLE storage\.objects|ALTER\s+.*OWNER\s+TO/i);
assert.doesNotMatch(sql, /(?:ALTER|INSERT INTO|UPDATE|DELETE FROM)\s+auth\./i);

const admin = functions.get("sz_portfolio_private.is_admin");
assert.match(admin, /CASE WHEN auth\.uid\(\) IS NULL THEN false ELSE coalesce\(public\.is_admin\(\),false\) END/);
const validToken = functions.get("sz_portfolio_private.valid_token");
assert.ok(validToken.includes("'^[a-f0-9]{64}$'")); assert.match(validToken, /token_hash=extensions\.digest\(p_token,'sha256'\) AND s\.expires_at>now\(\)/);
const unlock = functions.get("public.sz_portfolio_unlock"), password = functions.get("public.sz_portfolio_set_password");
for (const body of [unlock, password]) assert.match(body, /pg_advisory_xact_lock\(761127,20261215\)/, "unlock/rotation serialize together");
assert.match(unlock, /count\(\*\)[\s\S]*>=8[\s\S]*count\(\*\)[\s\S]*>=100/);
assert.match(unlock, /extensions\.gen_random_bytes\(32\)/); assert.match(unlock, /interval '8 hours'/);
assert.match(unlock, /sessions\(token_hash,expires_at\) VALUES\(extensions\.digest\(v_token,'sha256'\),v_expires\)/);
assert.match(password, /IF NOT sz_portfolio_private\.is_admin\(\) THEN RAISE EXCEPTION/);
assert.match(password, /octet_length\(p_password\)<12 OR octet_length\(p_password\)>72/);
assert.match(password, /password_hash=extensions\.crypt\(p_password,extensions\.gen_salt\('bf',10\)\)/);
assert.match(sql, /token_hash bytea PRIMARY KEY/);
assert.match(sql, /ip_hash bytea NOT NULL/);
assert.match(password, /DELETE FROM sz_portfolio_private\.sessions\s+WHERE token_hash IS NOT NULL;/, "all mandatory session keys match: unexpired sessions must also be revoked");
assert.match(password, /DELETE FROM sz_portfolio_private\.attempts\s+WHERE ip_hash IS NOT NULL;/, "all mandatory attempt keys match: recent attempts must also be reset");
const passwordFix = read("supabase/migrations/20261215192807_repair_portfolio_password_safeupdate.sql").replace(/--[^\n]*/g, "");
const fixFunctions = [...passwordFix.matchAll(expression)];
assert.equal(fixFunctions.length, 1, "minimal compatibility migration replaces only one existing RPC");
assert.equal(fixFunctions[0][1], "public.sz_portfolio_set_password");
const normalize = (value) => value.replace(/\s+/g, " ").trim();
assert.equal(normalize(fixFunctions[0][5]), normalize(password), "minimal migration and full repair must have the same guarded rotation body");
assert.equal(fixFunctions[0][2], expected.get("public.sz_portfolio_set_password").args);
assert.equal(fixFunctions[0][3], "void");
assert.match(fixFunctions[0][0], /SECURITY DEFINER SET search_path\s*=\s*pg_catalog\s+AS/i);
const fixInstallation = passwordFix.replace(fixFunctions[0][0], "");
assert.doesNotMatch(fixInstallation, /\b(?:INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER|GRANT|REVOKE|CREATE)\b/i, "minimal migration only replaces the function; no content, policy, privilege or schema mutations");
assert.doesNotMatch(fixInstallation, /\b(?:SELECT|PERFORM)\s+public\.sz_portfolio_set_password\s*\(/i, "applying the fix never invokes password rotation");
assert.equal((passwordFix.match(/^BEGIN;$/gm) ?? []).length, 1);
assert.equal((passwordFix.match(/^COMMIT;$/gm) ?? []).length, 1);
assert.ok(passwordFix.indexOf("NOTIFY pgrst,'reload schema'") < passwordFix.indexOf("COMMIT;"));
for (const table of ["sessions", "attempts"]) assert.match(passwordFix, new RegExp(`table_name='${table}'[\\s\\S]*?is_nullable='NO'`), "required-key compatibility is checked before replacement");
const readFunction = functions.get("public.sz_portfolio_read");
assert.match(readFunction, /IF NOT sz_portfolio_private\.is_admin\(\) AND NOT sz_portfolio_private\.valid_token\(p_token\) THEN RETURN NULL/);
const save = functions.get("public.sz_portfolio_save");
assert.match(save, /IF NOT sz_portfolio_private\.is_admin\(\) THEN RAISE EXCEPTION/);
for (const guard of ["1000000", "300", "40", "Duplicate project ID", "Invalid private asset path", "Private asset missing", "o.bucket_id='sz-private-portfolio-v1'"]) assert.ok(save.includes(guard), guard);
const guest = functions.get("public.sz_portfolio_guest_asset");
assert.match(guest, /IF NOT coalesce\(storage\.allow_only_operation\('storage\.object\.get_authenticated'\),false\) THEN RETURN false/);
assert.ok(guest.indexOf("storage.allow_only_operation") < guest.indexOf("valid_token"));
assert.match(guest, /p_name IS NULL OR p_name !~ '\^media\//);
assert.match(guest, /'x-portfolio-token'/); assert.match(guest, /valid_token\(v_token\)/);
assert.match(guest, /v_manifest->'book'->'pages'/); assert.match(guest, /p\.value->'images'/);
assert.doesNotMatch(guest, /createSigned|storage\.object\.sign|storage\.object\.list/i);
for (const guard of ["Invalid private notebook list", "Too many private notebooks", "Invalid private notebook", "Too many private notebook pages", "Duplicate private notebook ID"]) assert.ok(save.includes(guard), guard);
assert.match(save, /jsonb_array_length\(v_notebooks\)>50/);
assert.match(save, /p_manifest \? 'notebooks'/, "legacy single-book manifests remain supported");
assert.match(guest, /v_manifest->'notebooks'/, "guest downloads include private notebook pages, not public books");
const notebooksUpgrade = read("supabase/migrations/20261215195927_extend_private_portfolio_notebooks.sql").replace(/--[^\n]*/g, "");
const notebookFunctions = [...notebooksUpgrade.matchAll(expression)];
assert.deepEqual(notebookFunctions.map(match => match[1]).sort(), ["public.sz_portfolio_guest_asset", "public.sz_portfolio_save"]);
let notebookInstallation = notebooksUpgrade;
for (const match of notebookFunctions) {
  assert.equal(normalize(match[5]), normalize(functions.get(match[1])), "upgrade and complete repair keep the same notebook validation/access implementation");
  assert.equal(match[2], expected.get(match[1]).args);
  assert.equal(match[3], expected.get(match[1]).returns);
  assert.match(match[0], /SECURITY DEFINER SET search_path\s*=\s*pg_catalog\s+AS/i);
  notebookInstallation = notebookInstallation.replace(match[0], "");
}
assert.doesNotMatch(notebookInstallation, /\b(?:INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER|GRANT|REVOKE|CREATE)\b/i, "notebook upgrade replaces existing RPCs only; no data, policies or privileges change");
assert.doesNotMatch(notebookInstallation, /\b(?:SELECT|PERFORM)\s+public\.sz_portfolio_(?:save|set_password|unlock)\s*\(/i, "installing notebook support never writes a manifest or credential");

const policies = new Map([...sql.matchAll(/CREATE POLICY\s+(\w+)\s+ON storage\.objects\s+([\s\S]*?);/gi)].map((match) => [match[1], match[2]]));
const dropped = [...sql.matchAll(/DROP POLICY IF EXISTS\s+(\w+)\s+ON storage\.objects;/gi)].map((match) => match[1]);
assert.equal(policies.size, 9); assert.deepEqual([...policies.keys()].sort(), dropped.sort());
for (const [name, definition] of policies) {
  assert.ok(name.startsWith("sz_private_portfolio_v1_"));
  assert.match(definition, /CASE WHEN bucket_id='sz-private-portfolio-v1' THEN/);
  if (name.endsWith("_guard")) { assert.match(definition, /AS RESTRICTIVE/); assert.match(definition, /ELSE true END/); }
  else assert.match(definition, /ELSE false END/);
}
for (const action of ["insert", "update", "delete"]) {
  const anon = policies.get(`sz_private_portfolio_v1_anon_${action}_guard`);
  assert.match(anon, new RegExp(`FOR ${action} TO anon`, "i")); assert.match(anon, /THEN false ELSE true END/);
  const auth = policies.get(`sz_private_portfolio_v1_${action}_guard`);
  assert.match(auth, /TO authenticated/); assert.match(auth, /public\.sz_portfolio_storage_admin\(\)/);
}
assert.match(policies.get("sz_private_portfolio_v1_admin_write"), /FOR ALL TO authenticated/);
assert.match(policies.get("sz_private_portfolio_v1_read_guard"), /public\.sz_portfolio_storage_admin\(\) OR public\.sz_portfolio_guest_asset\(name\)/);
assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sz_portfolio_set_password\(text\),public\.sz_portfolio_save\(jsonb\) TO authenticated;/);
assert.doesNotMatch(sql, /GRANT[^;]+sz_portfolio_private\./i, "no browser role gets private schema/table/helper access");
for (const [name, parameter] of [["unlock", "p_password"], ["read", "p_token"], ["save", "p_manifest"], ["set_password", "p_password"]]) {
  assert.match(read("src/services/privatePortfolioRepository.ts"), new RegExp(`rpc\\("sz_portfolio_${name}", \\{ ${parameter}:`));
}
console.log("PASS: private Portfolio repair transaction/idempotence/scope, exact frontend RPC signatures, existing-data preservation, admin checks, all DELETE predicates/full password revocation, minimal-fix parity/no invocation, hashed guest sessions and download-only private Storage guards (static; no SQL executed).");
