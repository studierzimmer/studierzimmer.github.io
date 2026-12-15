// Optional real, in-memory PostgreSQL tests: no production connections/data.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const arg=process.argv.find(v=>v.startsWith("--pglite="));
if(!arg){console.log("SKIP isolated Portfolio PostgreSQL execution: pass --pglite=/absolute/path/to/pglite/dist/index.js (no production connection).");process.exit(0);}
const modulePath=arg.slice(9);
const {PGlite}=await import(pathToFileURL(modulePath));
const {pgcrypto}=await import(pathToFileURL(path.join(path.dirname(modulePath),"contrib/pgcrypto.js")));
const sql=fs.readFileSync(new URL("../supabase/sql/repair_private_portfolio.sql",import.meta.url),"utf8");
const passwordFix=fs.readFileSync(new URL("../supabase/migrations/20261215192807_repair_portfolio_password_safeupdate.sql",import.meta.url),"utf8");
const notebooksUpgrade=fs.readFileSync(new URL("../supabase/migrations/20261215195927_extend_private_portfolio_notebooks.sql",import.meta.url),"utf8");
const sectionsUpgrade=fs.readFileSync(new URL("../supabase/migrations/20261215220010_portfolio_sections_private_jewelry.sql",import.meta.url),"utf8");
const db=new PGlite({extensions:{pgcrypto}});
const owner="00000000-0000-4000-8000-000000000001",member="00000000-0000-4000-8000-000000000002";
const image="media/00000000-0000-4000-8000-000000000003.jpg",orphan="media/00000000-0000-4000-8000-000000000004.jpg";
async function as(role,uid,statement,parameters=[],headers={},operation=""){
  await db.exec(`BEGIN; SET LOCAL ROLE ${role};`);
  try{
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,true),set_config('request.headers',$2,true),set_config('storage.operation',$3,true)",[uid??"",JSON.stringify(headers),operation]);
    const r=await db.query(statement,parameters);await db.exec("COMMIT;");return r;
  }catch(e){await db.exec("ROLLBACK;");throw e;}
}
const scalar=async(q,p=[])=>Object.values((await db.query(q,p)).rows[0])[0];
const snapshot=async()=>({
  data:(await db.query("SELECT * FROM public.existing_site_content ORDER BY id")).rows,
  bucket:(await db.query("SELECT * FROM storage.buckets WHERE id='unchanged-public'")).rows,
  object:(await db.query("SELECT * FROM storage.objects WHERE bucket_id='unchanged-public'")).rows,
  policy:(await db.query("SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='storage' AND policyname='fixture_legacy_open'")).rows,
  admin:await scalar("SELECT pg_get_functiondef('public.is_admin()'::regprocedure)")
});
const portfolioSnapshot=async()=>({
  config:(await db.query("SELECT * FROM sz_portfolio_private.config ORDER BY singleton")).rows,
  sessions:(await db.query("SELECT encode(token_hash,'hex') AS token_hash,expires_at FROM sz_portfolio_private.sessions ORDER BY token_hash")).rows,
  attempts:(await db.query("SELECT encode(ip_hash,'hex') AS ip_hash,attempted_at FROM sz_portfolio_private.attempts ORDER BY ip_hash,attempted_at")).rows,
  rpc:(await db.query("SELECT oid::text,proowner::regrole::text,proacl::text,prosecdef,proconfig FROM pg_proc WHERE oid='public.sz_portfolio_set_password(text)'::regprocedure")).rows
});
try{
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce(auth.uid()='${owner}'::uuid,false) $$;
    CREATE FUNCTION storage.allow_only_operation(p_operation text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('storage.operation',true),'')=p_operation $$;
    GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean NOT NULL DEFAULT false,file_size_limit bigint,allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text NOT NULL REFERENCES storage.buckets(id),name text NOT NULL,metadata jsonb DEFAULT '{}',UNIQUE(bucket_id,name));
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT ALL ON storage.objects TO anon,authenticated;
    CREATE POLICY fixture_legacy_open ON storage.objects FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
    INSERT INTO storage.buckets VALUES('unchanged-public','Original public media',true,123456,ARRAY['image/png']);
    INSERT INTO storage.objects(bucket_id,name,metadata) VALUES('unchanged-public','original.png','{"original":true}');
    CREATE TABLE public.existing_site_content(id text PRIMARY KEY,data jsonb NOT NULL);
    INSERT INTO public.existing_site_content VALUES('menu','{"title":"Original menu","order":[4,2,1]}'),('artworks','{"originals":["large-original.jpg"]}');
  `);
  const before=await snapshot();await db.exec(sql);assert.deepEqual(await snapshot(),before);
  assert.equal(await scalar("SELECT public FROM storage.buckets WHERE id='sz-private-portfolio-v1'"),false);
  assert.equal(await scalar("SELECT password_hash IS NULL FROM sz_portfolio_private.config WHERE singleton"),true,"no default password");
  assert.equal((await as("anon",null,"SELECT public.sz_portfolio_read(NULL) AS value")).rows[0].value,null);
  await assert.rejects(as("anon",null,"SELECT * FROM sz_portfolio_private.config"));
  await assert.rejects(as("authenticated",member,"SELECT public.sz_portfolio_set_password($1)",["not-authorized-password"]));
  await as("authenticated",owner,"SELECT public.sz_portfolio_set_password($1)",["test-password-not-production"]);
  await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('sz-private-portfolio-v1',$1),('sz-private-portfolio-v1',$2)",[image,orphan]);
  const manifest={book:{title:"Preserved private book",format:"square",pages:[image]},projects:[{id:"original-project",title:"Preserved project",description:"Original description",images:[image]}]};
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(manifest)]);
  const unlocked=(await as("anon",null,"SELECT public.sz_portfolio_unlock($1) AS value",["test-password-not-production"])).rows[0].value;
  assert.equal(unlocked.status,"ok");assert.match(unlocked.token,/^[a-f0-9]{64}$/);const token=unlocked.token;
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[token])).rows[0].value,manifest);
  const preserved=(await db.query("SELECT password_hash,manifest,updated_at FROM sz_portfolio_private.config WHERE singleton")).rows;
  await db.exec(sql);assert.deepEqual((await db.query("SELECT password_hash,manifest,updated_at FROM sz_portfolio_private.config WHERE singleton")).rows,preserved,"rerun preserves password/manifest/timestamp");
  assert.deepEqual(await snapshot(),before);
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[token])).rows[0].value,manifest,"rerun preserves sessions");
  // Recreate the prior buggy function in this isolated database only. Installing
  // the fix must not rotate a password or remove any live/expired fixture rows.
  const legacyPassword=sql.match(/CREATE OR REPLACE FUNCTION public\.sz_portfolio_set_password\(p_password text\)[\s\S]*?END \$\$;/)?.[0];
  assert.ok(legacyPassword,"fixture locates the existing password RPC");
  await db.exec(legacyPassword.replace(/ WHERE token_hash IS NOT NULL;/,";").replace(/ WHERE ip_hash IS NOT NULL;/,";"));
  const futureToken="a".repeat(64),expiredToken="b".repeat(64);
  await db.query("INSERT INTO sz_portfolio_private.sessions(token_hash,expires_at) VALUES(extensions.digest($1,'sha256'),now()+interval '1 day'),(extensions.digest($2,'sha256'),now()-interval '1 day')",[futureToken,expiredToken]);
  await db.exec("INSERT INTO sz_portfolio_private.attempts(ip_hash,attempted_at) VALUES(extensions.digest('recent-fixture','sha256'),now()),(extensions.digest('old-fixture','sha256'),now()-interval '1 day')");
  const beforeFix=await portfolioSnapshot();
  assert.ok(beforeFix.sessions.length>=3,"rotation fixture has existing, future-valid and expired sessions");
  assert.ok(beforeFix.attempts.length>=3,"rotation fixture has current and expired attempts");
  for(let pass=0;pass<2;pass++){
    await db.exec(passwordFix);
    assert.deepEqual(await portfolioSnapshot(),beforeFix,`fix application ${pass+1} preserves password/manifest/timestamps, tokens/attempts and RPC OID/owner/ACL/security settings`);
    assert.deepEqual(await snapshot(),before,`fix application ${pass+1} cannot alter other site data or Storage policies`);
  }
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[futureToken])).rows[0].value,manifest,"installing fix preserves unexpired sessions");
  const headers={"x-portfolio-token":token};
  for(const [operation,count]of[["storage.object.get_authenticated",1],["storage.object.list",0],["storage.object.sign",0],["",0]]){
    const r=await as("anon",null,"SELECT name FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1' ORDER BY name",[],headers,operation);
    assert.equal(r.rows.length,count,`guest operation ${operation}`);if(count)assert.equal(r.rows[0].name,image,"only referenced assets");
  }
  assert.equal((await as("anon",null,"SELECT name FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1'",[],{},"storage.object.get_authenticated")).rows.length,0);
  assert.equal((await as("authenticated",member,"SELECT name FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1'")).rows.length,0);
  assert.equal((await as("anon",null,"SELECT name FROM storage.objects WHERE bucket_id='unchanged-public'")).rows.length,1);
  await assert.rejects(as("anon",null,"INSERT INTO storage.objects(bucket_id,name) VALUES('sz-private-portfolio-v1',$1)",["media/guest.jpg"],headers));
  await assert.rejects(as("authenticated",member,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(manifest)]));
  assert.equal((await as("anon",null,"UPDATE storage.objects SET name='changed.jpg' WHERE bucket_id='sz-private-portfolio-v1' RETURNING id",[],headers,"storage.object.get_authenticated")).rows.length,0);
  assert.equal((await as("anon",null,"DELETE FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1' RETURNING id",[],headers,"storage.object.get_authenticated")).rows.length,0);
  const beforeRotation=await portfolioSnapshot();
  await assert.rejects(as("authenticated",member,"SELECT public.sz_portfolio_set_password($1)",["unauthorized-rotation-password"]));
  assert.deepEqual(await portfolioSnapshot(),beforeRotation,"non-admin rotation cannot change data or revoke tokens");
  await assert.rejects(as("authenticated",owner,"SELECT public.sz_portfolio_set_password($1)",["too-short"]));
  assert.deepEqual(await portfolioSnapshot(),beforeRotation,"invalid password cannot change data or revoke tokens");
  await as("authenticated",owner,"SELECT public.sz_portfolio_set_password($1)",["rotated-test-password"]);
  const afterRotation=await portfolioSnapshot();
  assert.deepEqual(afterRotation.sessions,[],"explicit predicate revokes ALL sessions, not only expired tokens");
  assert.deepEqual(afterRotation.attempts,[],"explicit predicate clears ALL attempts, not only old attempts");
  assert.deepEqual(afterRotation.config[0].manifest,manifest,"password rotation preserves private contents");
  assert.notEqual(afterRotation.config[0].password_hash,beforeRotation.config[0].password_hash,"password hash is actually replaced");
  assert.deepEqual(afterRotation.rpc,beforeRotation.rpc,"invoking rotation preserves RPC identity/owner/ACL/security settings");
  assert.equal((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[token])).rows[0].value,null);
  assert.equal((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[futureToken])).rows[0].value,null,"previously future-valid session is revoked");
  assert.equal((await as("anon",null,"SELECT name FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1'",[],headers,"storage.object.get_authenticated")).rows.length,0,"revoked token cannot download private assets");
  assert.equal((await as("anon",null,"SELECT public.sz_portfolio_unlock($1) AS value",["test-password-not-production"])).rows[0].value.status,"invalid","old password no longer unlocks");
  const freshUnlock=(await as("anon",null,"SELECT public.sz_portfolio_unlock($1) AS value",["rotated-test-password"])).rows[0].value;
  assert.equal(freshUnlock.status,"ok","new password still unlocks after reset");
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,manifest);
  const beforeNotebooks=await portfolioSnapshot();
  const notebookRPCs=()=>db.query("SELECT oid::text,proowner::regrole::text,proacl::text,prosecdef,proconfig FROM pg_proc WHERE oid IN ('public.sz_portfolio_save(jsonb)'::regprocedure,'public.sz_portfolio_guest_asset(text)'::regprocedure) ORDER BY oid");
  const preservedRPCs=(await notebookRPCs()).rows;
  for(let pass=0;pass<2;pass++){
    await db.exec(notebooksUpgrade);
    assert.deepEqual(await portfolioSnapshot(),beforeNotebooks,"notebook upgrade never rewrites existing private contents/password/sessions/attempts");
    assert.deepEqual((await notebookRPCs()).rows,preservedRPCs,"notebook upgrade preserves RPC identity, owner, ACL and security settings");
    assert.deepEqual(await snapshot(),before,"notebook upgrade cannot change public content or unrelated buckets");
  }
  const secondImage="media/00000000-0000-4000-8000-000000000005.jpg";
  await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('sz-private-portfolio-v1',$1)",[secondImage]);
  const guestHeaders={"x-portfolio-token":freshUnlock.token};
  const downloadable=async(name,operation="storage.object.get_authenticated",headers=guestHeaders)=>(await as("anon",null,"SELECT name FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1' AND name=$1",[name],headers,operation)).rows.length;
  assert.equal(await downloadable(secondImage),0,"an uploaded but unreferenced private notebook page is inaccessible");
  const notebooks=[{id:"first-private",...manifest.book},{id:"second-private",title:"Second private notebook",format:"a4_short_edge",pages:[secondImage]}];
  const multi={...manifest,notebooks};
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(multi)]);
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,multi);
  assert.equal(await downloadable(image),1);assert.equal(await downloadable(secondImage),1);
  assert.equal(await downloadable(orphan),0,"extra notebooks never expose orphan files");
  assert.equal(await downloadable(secondImage,"storage.object.list"),0);
  assert.equal(await downloadable(secondImage,"storage.object.sign"),0);
  assert.equal(await downloadable(secondImage,"storage.object.get_authenticated",{}),0);
  const savedMulti=(await db.query("SELECT * FROM sz_portfolio_private.config WHERE singleton")).rows;
  const invalidNotebooks=[null,{},[{...notebooks[0],pages:["https://example.com/public.jpg"]}],[notebooks[0],notebooks[0]],[{...notebooks[0],format:"unknown"}],[{...notebooks[0],pages:Array(301).fill(image)}],Array.from({length:51},(_,i)=>({...notebooks[0],id:`book-${i}`})),[{...notebooks[0],pages:["media/00000000-0000-4000-8000-000000000006.jpg"]}]];
  for(const invalid of invalidNotebooks){
    await assert.rejects(as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify({...multi,notebooks:invalid})]));
    assert.deepEqual((await db.query("SELECT * FROM sz_portfolio_private.config WHERE singleton")).rows,savedMulti,"invalid notebook edits are atomic and preserve the previous manifest");
  }
  await assert.rejects(as("authenticated",member,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(multi)]));
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify({...manifest,book:{title:"Portfolio",format:"a4_long_edge",pages:[]},notebooks:[]})]);
  assert.equal(await downloadable(secondImage),0,"removing a notebook revokes its guest page access without deleting the original object");
  assert.equal(await scalar("SELECT count(*)::integer FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1' AND name=$1",[secondImage]),1);
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(manifest)]);
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,manifest,"legacy single-book payloads remain valid after the upgrade");
  assert.deepEqual(await snapshot(),before);
  // The new section/legacy-privacy upgrade runs against intentionally permissive
  // old artwork policies: restrictive guards must close only migrated records.
  await db.exec(`CREATE TABLE public.artworks(id text PRIMARY KEY,is_published boolean NOT NULL,label text NOT NULL,is_jewelry boolean NOT NULL DEFAULT false);
    ALTER TABLE public.artworks ENABLE ROW LEVEL SECURITY; GRANT ALL ON public.artworks TO anon,authenticated;
    CREATE POLICY fixture_artworks_open ON public.artworks FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
    INSERT INTO public.artworks(id,is_published,label) VALUES('public-original',true,'Original public work'),('private-original',true,'Original private recovery record');`);
  const beforeSections=await portfolioSnapshot(),sectionRPCs=(await notebookRPCs()).rows;
  const originalArtworks=(await db.query("SELECT id,is_published,label FROM public.artworks ORDER BY id")).rows;
  for(let pass=0;pass<2;pass++){
    await db.exec(sectionsUpgrade);
    assert.deepEqual(await portfolioSnapshot(),beforeSections,"section upgrade is additive: no password/session/attempt/manifest/timestamp changes");
    assert.deepEqual((await notebookRPCs()).rows,sectionRPCs,"section upgrade preserves existing RPC OID/owner/ACL/search_path/security");
    assert.deepEqual(await snapshot(),before,"section upgrade leaves unrelated public content/buckets/policies intact");
    assert.deepEqual((await db.query("SELECT id,is_published,label FROM public.artworks ORDER BY id")).rows,originalArtworks,"section upgrade preserves existing artwork rows and metadata");
  }
  const projectImage="media/00000000-0000-4000-8000-000000000006.png",jewelryImage="media/00000000-0000-4000-8000-000000000007.jpg",jewelryExtra="media/00000000-0000-4000-8000-000000000008.webp";
  for(const name of [projectImage,jewelryImage,jewelryExtra])await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('sz-private-portfolio-v1',$1)",[name]);
  const sectionBook={id:"section-notebook",title:"Original notebook title",format:"square",pages:[secondImage]};
  const sectionProject={id:"section-project",title:"Original project title",description:"Original project description\nOriginal line.",images:[projectImage]};
  const sectionJewel={id:"original-jewelry-id",title:"Original Jewelry title",description:"Original Jewelry description",year:2026,images:[jewelryImage,jewelryExtra]};
  const sections=[{id:"notebooks",title:"Notebooks",kind:"notebook",notebooks:[sectionBook]},{id:"projects",title:"Progetti",kind:"grid",projects:[sectionProject]},{id:"jewelry",title:"Jewelry",kind:"grid",projects:[sectionJewel]}];
  const full={book:{title:sectionBook.title,format:sectionBook.format,pages:[...sectionBook.pages]},notebooks:[sectionBook],projects:[sectionProject],sections};
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(full)]);
  assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,full,"three section payloads/year/original metadata roundtrip exactly");
  for(const name of [secondImage,projectImage,jewelryImage,jewelryExtra])assert.equal(await downloadable(name),1,"guest may download every referenced section original");
  for(const name of [image,orphan])assert.equal(await downloadable(name),0,"removed legacy and orphan originals remain stored but not guest-downloadable");
  for(const operation of ["storage.object.list","storage.object.sign",""])assert.equal(await downloadable(jewelryExtra,operation),0);
  assert.equal(await downloadable(jewelryImage,"storage.object.get_authenticated",{}),0);
  assert.equal(await downloadable(jewelryImage,"storage.object.get_authenticated",{"x-portfolio-token":"c".repeat(64)}),0);
  await assert.rejects(as("authenticated",member,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(full)]));
  const accepted=(await db.query("SELECT * FROM sz_portfolio_private.config WHERE singleton")).rows;
  const invalidSections=[null,{},[null],[{}],[...sections,sections[0]],
    [{...sections[0],id:""}],[{...sections[0],id:"x".repeat(101)}],[{...sections[0],title:null}],[{...sections[0],title:""}],[{...sections[0],title:"x".repeat(201)}],
    [{...sections[0],kind:"unknown"}],[{...sections[0],kind:null}],[{...sections[0],notebooks:null}],[{...sections[0],projects:[]}],
    [{...sections[1],projects:null}],[{...sections[1],notebooks:[]}],
    [{...sections[0],notebooks:[sectionBook,sectionBook]}],[sections[0],{...sections[0],id:"other-notebook-section"}],
    [{...sections[0],notebooks:[{...sectionBook,pages:null}]}],[{...sections[0],notebooks:[{...sectionBook,format:"unknown"}]}],
    [{...sections[0],notebooks:[{...sectionBook,pages:["https://example.invalid/public.jpg"]}]}],[{...sections[0],notebooks:[{...sectionBook,pages:Array(301).fill(secondImage)}]}],
    [{...sections[1],projects:[sectionProject,sectionProject]}],[{...sections[1],projects:[{...sectionProject,images:null}]}],[{...sections[1],projects:[{...sectionProject,images:[]}]}],[{...sections[1],projects:[{...sectionProject,images:Array(41).fill(projectImage)}]}],
    [{...sections[1],projects:[{...sectionProject,images:["media/00000000-0000-4000-8000-000000000099.jpg"]}]}],
    ...[null,"2026",-1,10000,2026.5,true].map(year=>[{...sections[2],projects:[{...sectionJewel,year}]}]),
    Array.from({length:51},(_,index)=>({...sections[1],id:`section-${index}`}))];
  for(const invalid of invalidSections){
    await assert.rejects(as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify({...full,sections:invalid})]));
    assert.deepEqual((await db.query("SELECT * FROM sz_portfolio_private.config WHERE singleton")).rows,accepted,"malformed sections/IDs/kinds/media/year/null/limits reject atomically");
  }
  for(const year of [0,9999]){
    const boundary={...full,sections:[{...sections[2],projects:[{...sectionJewel,year}]}]};
    await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(boundary)]);
    assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,boundary,"integer year bounds are preserved, not clamped or removed");
  }
  const maximumBooks={...full,sections:[{...sections[0],notebooks:Array.from({length:50},(_,index)=>({...sectionBook,id:`book-${index}`,pages:[]}))}]};
  const maximumPages={...full,sections:[{...sections[0],notebooks:[{...sectionBook,pages:Array(300).fill(secondImage)}]}]};
  const maximumProjects={...full,sections:[{...sections[1],projects:Array.from({length:300},(_,index)=>({...sectionProject,id:`project-${index}`}))}]};
  const maximumImages={...full,sections:[{...sections[2],projects:[{...sectionJewel,images:Array(40).fill(jewelryImage)}]}]};
  for(const boundary of [maximumBooks,maximumPages,maximumProjects,maximumImages,{...full,sections:Array.from({length:50},(_,index)=>({...sections[1],id:`section-${index}`,projects:[]}))}]){
    await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(boundary)]);
    assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,boundary);
  }
  for(const legacy of [manifest,multi,{...manifest,notebooks:[],sections:[]}]){
    await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(legacy)]);
    assert.deepEqual((await as("anon",null,"SELECT public.sz_portfolio_read($1) AS value",[freshUnlock.token])).rows[0].value,legacy,"legacy single/multiple notebooks and explicit empty sections remain valid");
  }
  await as("authenticated",owner,"SELECT public.sz_portfolio_save($1::jsonb)",[JSON.stringify(full)]);
  await db.exec("UPDATE public.artworks SET portfolio_section_id='jewelry' WHERE id='private-original'; REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;");
  for(const [role,uid]of[["anon",null],["authenticated",member]]){
    const visible=(await as(role,uid,"SELECT id FROM public.artworks ORDER BY id")).rows;
    assert.deepEqual(visible,[{id:"public-original"}],"permissive old policies cannot reveal a migrated recovery row; anon needs no is_admin EXECUTE");
    assert.equal((await as(role,uid,"UPDATE public.artworks SET label='forbidden' WHERE id='private-original' RETURNING id")).rows.length,0);
    assert.equal((await as(role,uid,"DELETE FROM public.artworks WHERE id='private-original' RETURNING id")).rows.length,0);
  }
  assert.deepEqual((await as("authenticated",owner,"SELECT id FROM public.artworks ORDER BY id")).rows,[{id:"private-original"},{id:"public-original"}],"owner can inspect preserved originals");
  for(const change of ["label='forbidden'","portfolio_section_id=NULL"]){
    assert.equal((await as("authenticated",owner,`UPDATE public.artworks SET ${change} WHERE id='private-original' RETURNING id`)).rows.length,0,"even owner cannot edit/unmark migrated originals via public CRUD");
  }
  assert.equal((await as("authenticated",owner,"DELETE FROM public.artworks WHERE id='private-original' RETURNING id")).rows.length,0,"even owner cannot delete migrated originals via public CRUD");
  await assert.rejects(as("authenticated",owner,"UPDATE public.artworks SET portfolio_section_id='jewelry' WHERE id='public-original'"),"public clients cannot silently migrate/mark another artwork");
  await assert.rejects(as("authenticated",owner,"INSERT INTO public.artworks(id,is_published,label,is_jewelry) VALUES('forbidden-new-jewelry',true,'Must use private manager',true)"));
  await assert.rejects(as("authenticated",owner,"INSERT INTO public.artworks(id,is_published,label,portfolio_section_id) VALUES('forbidden-new-marker',true,'Must use private manager','jewelry')"));
  await assert.rejects(as("authenticated",owner,"UPDATE public.artworks SET is_jewelry=true WHERE id='public-original'"),"stale public editors cannot create/publish new Jewelry items");
  assert.deepEqual((await db.query("SELECT id,is_published,label FROM public.artworks ORDER BY id")).rows,originalArtworks,"privacy guards preserve all original rows/assets metadata");
  assert.deepEqual(await snapshot(),before);
  console.log("PASS PostgreSQL: repeatable repair/password/notebook/section upgrades preserve data/OID/owner/ACL; actual password rotation, validation and download-only RLS. Isolated PGlite, no production connection.");
}finally{await db.close();}
