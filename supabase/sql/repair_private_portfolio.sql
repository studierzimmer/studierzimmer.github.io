-- STUDIERZIMMER | Complete conservative PRIVATE PORTFOLIO repair.
-- Review/test before manual application in the Supabase SQL editor.
-- Scope: sz_portfolio_private, sz_portfolio_* RPCs and the one private bucket.
-- No existing public CMS/book/artwork/model/character/settings rows, Auth users
-- or admin memberships are changed. Installation/reruns preserve all existing
-- passwords, manifests, sessions, attempts and files. No default password.
-- Unknown restrictive policies remain intact and can still deny access; verify
-- the x-portfolio-token gateway/header before enabling the remote frontend.
BEGIN;
SET LOCAL lock_timeout = '8s';
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='anon')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='authenticated')
     OR to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE EXCEPTION 'Missing Supabase roles/Storage tables; nothing applied.';
  END IF;
  IF to_regprocedure('public.is_admin()') IS NULL
     OR (SELECT prorettype FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.is_admin()')) <> 'boolean'::regtype
     OR to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Missing existing public.is_admin(); nothing applied.';
  END IF;
  IF to_regprocedure('extensions.crypt(text,text)') IS NULL
     OR to_regprocedure('extensions.gen_salt(text,integer)') IS NULL
     OR to_regprocedure('extensions.digest(text,text)') IS NULL
     OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL THEN
    RAISE EXCEPTION 'pgcrypto must be available in extensions; nothing applied.';
  END IF;
  IF to_regprocedure('storage.allow_only_operation(text)') IS NULL
     OR (SELECT prorettype FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('storage.allow_only_operation(text)')) <> 'boolean'::regtype THEN
    RAISE EXCEPTION 'Storage operation-aware RLS helper unavailable; nothing applied.';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='sz-private-portfolio-v1' AND public IS DISTINCT FROM false) THEN
    RAISE EXCEPTION 'Portfolio bucket exists and is public; review manually before proceeding.';
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS sz_portfolio_private;
REVOKE ALL ON SCHEMA sz_portfolio_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS sz_portfolio_private.config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  password_hash text,
  manifest jsonb NOT NULL DEFAULT '{"book":{"title":"Portfolio","format":"a4_long_edge","pages":[]},"projects":[]}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sz_portfolio_private.config(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sz_portfolio_private.sessions (
  token_hash bytea PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sz_portfolio_session_expiry ON sz_portfolio_private.sessions(expires_at);
CREATE TABLE IF NOT EXISTS sz_portfolio_private.attempts (
  ip_hash bytea NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS sz_portfolio_attempt_time ON sz_portfolio_private.attempts(attempted_at);
CREATE INDEX IF NOT EXISTS sz_portfolio_attempt_ip_time ON sz_portfolio_private.attempts(ip_hash, attempted_at);
ALTER TABLE sz_portfolio_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE sz_portfolio_private.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sz_portfolio_private.attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE sz_portfolio_private.config, sz_portfolio_private.sessions, sz_portfolio_private.attempts FROM PUBLIC, anon, authenticated;

-- Abort unfamiliar V4 layouts/argument names instead of dropping functions,
-- resetting data, or guessing how another private schema should be converted.
DO $compatibility$
DECLARE item record; actual_type oid; actual_names text[]; actual_return oid;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('config','singleton','boolean'), ('config','password_hash','text'),
    ('config','manifest','jsonb'), ('config','updated_at','timestamptz'),
    ('sessions','token_hash','bytea'), ('sessions','expires_at','timestamptz'),
    ('attempts','ip_hash','bytea'), ('attempts','attempted_at','timestamptz')
  ) AS fields(table_name,column_name,type_name) LOOP
    SELECT attribute.atttypid INTO actual_type FROM pg_catalog.pg_attribute attribute
    WHERE attribute.attrelid=to_regclass('sz_portfolio_private.'||item.table_name)
      AND attribute.attname=item.column_name AND attribute.attnum>0 AND NOT attribute.attisdropped;
    IF actual_type IS DISTINCT FROM to_regtype(item.type_name)::oid THEN
      RAISE EXCEPTION 'Incompatible private Portfolio column %.%; nothing reset.',item.table_name,item.column_name;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM sz_portfolio_private.config WHERE singleton IS DISTINCT FROM true)
     OR (SELECT count(*) FROM sz_portfolio_private.config)>1 THEN
    RAISE EXCEPTION 'Unexpected private Portfolio config rows; nothing reset.';
  END IF;
  FOR item IN SELECT * FROM (VALUES
    ('sz_portfolio_private.is_admin()',ARRAY[]::text[],'boolean'),
    ('sz_portfolio_private.valid_token(text)',ARRAY['p_token'],'boolean'),
    ('public.sz_portfolio_unlock(text)',ARRAY['p_password'],'jsonb'),
    ('public.sz_portfolio_read(text)',ARRAY['p_token'],'jsonb'),
    ('public.sz_portfolio_save(jsonb)',ARRAY['p_manifest'],'void'),
    ('public.sz_portfolio_set_password(text)',ARRAY['p_password'],'void'),
    ('public.sz_portfolio_storage_admin()',ARRAY[]::text[],'boolean'),
    ('public.sz_portfolio_guest_asset(text)',ARRAY['p_name'],'boolean')
  ) AS functions(signature,argument_names,return_type) LOOP
    IF to_regprocedure(item.signature) IS NOT NULL THEN
      SELECT coalesce(proargnames,ARRAY[]::text[]),prorettype INTO actual_names,actual_return
      FROM pg_catalog.pg_proc WHERE oid=to_regprocedure(item.signature) AND prokind='f';
      IF actual_names IS DISTINCT FROM item.argument_names OR actual_return IS DISTINCT FROM to_regtype(item.return_type)::oid THEN
        RAISE EXCEPTION 'Incompatible existing Portfolio RPC %; inspect the full V4 definition.',item.signature;
      END IF;
    END IF;
  END LOOP;
END;
$compatibility$;

CREATE OR REPLACE FUNCTION sz_portfolio_private.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN false ELSE coalesce(public.is_admin(),false) END;
$$;
CREATE OR REPLACE FUNCTION sz_portfolio_private.valid_token(p_token text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT CASE WHEN p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN false ELSE EXISTS (
    SELECT 1 FROM sz_portfolio_private.sessions s
    WHERE s.token_hash=extensions.digest(p_token,'sha256') AND s.expires_at>now()
  ) END;
$$;
CREATE OR REPLACE FUNCTION public.sz_portfolio_unlock(p_password text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  v_ip bytea; v_hash text; v_token text; v_expires timestamptz;
BEGIN
  -- A global throttle also covers missing/spoofed proxy headers. Serialize the
  -- counter check so concurrent requests cannot bypass it. Scope: portfolio only.
  PERFORM pg_advisory_xact_lock(761127,20261215);
  v_ip := extensions.digest(left(coalesce(v_headers->>'cf-connecting-ip',v_headers->>'x-real-ip',split_part(v_headers->>'x-forwarded-for',',',1),'unknown'),128),'sha256');
  DELETE FROM sz_portfolio_private.attempts WHERE attempted_at < clock_timestamp()-interval '10 minutes';
  DELETE FROM sz_portfolio_private.sessions WHERE expires_at<=now();
  IF (SELECT count(*) FROM sz_portfolio_private.attempts WHERE ip_hash=v_ip)>=8
     OR (SELECT count(*) FROM sz_portfolio_private.attempts)>=100 THEN
    RETURN jsonb_build_object('status','limited');
  END IF;
  INSERT INTO sz_portfolio_private.attempts(ip_hash) VALUES(v_ip);
  IF p_password IS NULL OR octet_length(p_password)>72 THEN RETURN jsonb_build_object('status','invalid'); END IF;
  SELECT password_hash INTO v_hash FROM sz_portfolio_private.config WHERE singleton;
  IF v_hash IS NULL OR extensions.crypt(p_password,v_hash) IS DISTINCT FROM v_hash THEN
    RETURN jsonb_build_object('status','invalid');
  END IF;
  v_token := encode(extensions.gen_random_bytes(32),'hex');
  v_expires := clock_timestamp()+interval '8 hours';
  INSERT INTO sz_portfolio_private.sessions(token_hash,expires_at) VALUES(extensions.digest(v_token,'sha256'),v_expires);
  RETURN jsonb_build_object('status','ok','token',v_token,'expires_at',v_expires);
END $$;
CREATE OR REPLACE FUNCTION public.sz_portfolio_set_password(p_password text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NOT sz_portfolio_private.is_admin() THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
  IF p_password IS NULL OR octet_length(p_password)<12 OR octet_length(p_password)>72 THEN
    RAISE EXCEPTION 'Password must be 12-72 bytes' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(761127,20261215);
  UPDATE sz_portfolio_private.config SET password_hash=extensions.crypt(p_password,extensions.gen_salt('bf',10)), updated_at=now() WHERE singleton;
  -- PostgREST preloads safeupdate: keep explicit filters on required keys.
  DELETE FROM sz_portfolio_private.sessions WHERE token_hash IS NOT NULL;
  DELETE FROM sz_portfolio_private.attempts WHERE ip_hash IS NOT NULL;
END $$;
CREATE OR REPLACE FUNCTION public.sz_portfolio_read(p_token text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NOT sz_portfolio_private.is_admin() AND NOT sz_portfolio_private.valid_token(p_token) THEN RETURN NULL; END IF;
  RETURN (SELECT manifest FROM sz_portfolio_private.config WHERE singleton);
END $$;
CREATE OR REPLACE FUNCTION public.sz_portfolio_save(p_manifest jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_book jsonb; v_notebooks jsonb; v_notebook jsonb; v_projects jsonb; v_project jsonb; v_asset jsonb;
BEGIN
  IF NOT sz_portfolio_private.is_admin() THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
  IF p_manifest IS NULL OR jsonb_typeof(p_manifest) IS DISTINCT FROM 'object' OR octet_length(p_manifest::text)>1000000 THEN RAISE EXCEPTION 'Invalid manifest'; END IF;
  v_book := p_manifest->'book'; v_projects := p_manifest->'projects';
  v_notebooks := CASE WHEN p_manifest ? 'notebooks' THEN p_manifest->'notebooks' ELSE '[]'::jsonb END;
  IF jsonb_typeof(v_book) IS DISTINCT FROM 'object' OR jsonb_typeof(v_projects) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid manifest structure'; END IF;
  IF jsonb_typeof(v_book->'title') IS DISTINCT FROM 'string' OR length(v_book->>'title') NOT BETWEEN 1 AND 200 OR coalesce(v_book->>'format','') NOT IN ('a4_long_edge','a4_short_edge','square') OR jsonb_typeof(v_book->'pages') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid notebook'; END IF;
  IF jsonb_array_length(v_book->'pages')>300 OR jsonb_array_length(v_projects)>300 THEN RAISE EXCEPTION 'Too many portfolio entries'; END IF;
  IF jsonb_typeof(v_notebooks) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid private notebook list'; END IF;
  IF jsonb_array_length(v_notebooks)>50 THEN RAISE EXCEPTION 'Too many private notebooks'; END IF;
  FOR v_notebook IN SELECT value FROM jsonb_array_elements(v_notebooks) LOOP
    IF jsonb_typeof(v_notebook) IS DISTINCT FROM 'object' OR jsonb_typeof(v_notebook->'id') IS DISTINCT FROM 'string' OR length(v_notebook->>'id') NOT BETWEEN 1 AND 100 OR jsonb_typeof(v_notebook->'title') IS DISTINCT FROM 'string' OR length(v_notebook->>'title') NOT BETWEEN 1 AND 200 OR coalesce(v_notebook->>'format','') NOT IN ('a4_long_edge','a4_short_edge','square') OR jsonb_typeof(v_notebook->'pages') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid private notebook'; END IF;
    IF jsonb_array_length(v_notebook->'pages')>300 THEN RAISE EXCEPTION 'Too many private notebook pages'; END IF;
  END LOOP;
  IF (SELECT count(*) FROM jsonb_array_elements(v_notebooks)) <> (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(v_notebooks)) THEN RAISE EXCEPTION 'Duplicate private notebook ID'; END IF;
  FOR v_project IN SELECT value FROM jsonb_array_elements(v_projects) LOOP
    IF jsonb_typeof(v_project) IS DISTINCT FROM 'object' OR jsonb_typeof(v_project->'id') IS DISTINCT FROM 'string' OR length(v_project->>'id') NOT BETWEEN 1 AND 100 OR jsonb_typeof(v_project->'title') IS DISTINCT FROM 'string' OR length(v_project->>'title') NOT BETWEEN 1 AND 200 OR jsonb_typeof(v_project->'description') IS DISTINCT FROM 'string' OR length(v_project->>'description')>15000 OR jsonb_typeof(v_project->'images') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid project'; END IF;
    IF jsonb_array_length(v_project->'images') NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Project needs 1-40 images'; END IF;
  END LOOP;
  IF (SELECT count(*) FROM jsonb_array_elements(v_projects)) <> (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(v_projects)) THEN RAISE EXCEPTION 'Duplicate project ID'; END IF;
  FOR v_asset IN SELECT value FROM jsonb_array_elements(v_book->'pages') UNION ALL SELECT img.value FROM jsonb_array_elements(v_projects) p CROSS JOIN LATERAL jsonb_array_elements(p.value->'images') img UNION ALL SELECT leaf.value FROM jsonb_array_elements(v_notebooks) b CROSS JOIN LATERAL jsonb_array_elements(b.value->'pages') leaf LOOP
    IF jsonb_typeof(v_asset) IS DISTINCT FROM 'string' OR (v_asset#>>'{}') !~ '^media/[a-f0-9-]{36}\.(jpg|png|webp)$' THEN RAISE EXCEPTION 'Invalid private asset path'; END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='sz-private-portfolio-v1' AND o.name=(v_asset#>>'{}')) THEN RAISE EXCEPTION 'Private asset missing'; END IF;
  END LOOP;
  UPDATE sz_portfolio_private.config SET manifest=p_manifest,updated_at=now() WHERE singleton;
END $$;

-- Exposed only for the storage RLS expression; never returns any private data.
CREATE OR REPLACE FUNCTION public.sz_portfolio_storage_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT sz_portfolio_private.is_admin(); $$;
CREATE OR REPLACE FUNCTION public.sz_portfolio_guest_asset(p_name text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_token text; v_manifest jsonb;
BEGIN
  -- Explicitly deny LIST and SIGN operations. The browser requests private
  -- downloads, not signed URLs, and receives only in-memory blob URLs.
  IF NOT coalesce(storage.allow_only_operation('storage.object.get_authenticated'),false) THEN RETURN false; END IF;
  IF p_name IS NULL OR p_name !~ '^media/[a-f0-9-]{36}\.(jpg|png|webp)$' THEN RETURN false; END IF;
  v_token := (coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb)->>'x-portfolio-token';
  IF NOT sz_portfolio_private.valid_token(v_token) THEN RETURN false; END IF;
  SELECT manifest INTO v_manifest FROM sz_portfolio_private.config WHERE singleton;
  RETURN coalesce((v_manifest->'book'->'pages') ? p_name,false) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_manifest->'projects') p WHERE (p.value->'images') ? p_name
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_manifest->'notebooks')='array' THEN v_manifest->'notebooks' ELSE '[]'::jsonb END) b
    WHERE jsonb_typeof(b.value->'pages')='array' AND (b.value->'pages') ? p_name
  );
END $$;
REVOKE ALL ON FUNCTION sz_portfolio_private.is_admin(),sz_portfolio_private.valid_token(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sz_portfolio_unlock(text),public.sz_portfolio_read(text),public.sz_portfolio_set_password(text),public.sz_portfolio_save(jsonb),public.sz_portfolio_storage_admin(),public.sz_portfolio_guest_asset(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sz_portfolio_unlock(text),public.sz_portfolio_read(text),public.sz_portfolio_storage_admin(),public.sz_portfolio_guest_asset(text) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sz_portfolio_set_password(text),public.sz_portfolio_save(jsonb) TO authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('sz-private-portfolio-v1','sz-private-portfolio-v1',false,8388608,ARRAY['image/jpeg','image/png','image/webp']) ON CONFLICT(id) DO NOTHING;

-- Restrictive guards prevent unrelated older permissive policies from opening
-- the new bucket. For every other bucket they evaluate to TRUE. No existing
-- policy is dropped/changed; only these nine uniquely named policies are owned.
DROP POLICY IF EXISTS sz_private_portfolio_v1_read ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_read ON storage.objects FOR SELECT TO anon,authenticated USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() OR public.sz_portfolio_guest_asset(name) ELSE false END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_read_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() OR public.sz_portfolio_guest_asset(name) ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_admin_write ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_admin_write ON storage.objects FOR ALL TO authenticated USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE false END
) WITH CHECK (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE false END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_insert_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_update_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE true END
) WITH CHECK (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_delete_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN public.sz_portfolio_storage_admin() ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_anon_insert_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_anon_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO anon WITH CHECK (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN false ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_anon_update_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_anon_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN false ELSE true END
) WITH CHECK (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN false ELSE true END
);
DROP POLICY IF EXISTS sz_private_portfolio_v1_anon_delete_guard ON storage.objects;
CREATE POLICY sz_private_portfolio_v1_anon_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO anon USING (
 CASE WHEN bucket_id='sz-private-portfolio-v1' THEN false ELSE true END
);
NOTIFY pgrst,'reload schema';
COMMIT;
-- No default production password: access fails closed until an admin sets one.
-- Existing downloaded images cannot be recalled after password rotation.
-- Final check: run the browser guest/admin cases against staging before enabling
-- VITE_PRIVATE_PORTFOLIO_REMOTE=true in the production frontend build.
SELECT 'PORTFOLIO_V1_READY' AS result,
  (SELECT NOT public FROM storage.buckets WHERE id='sz-private-portfolio-v1') AS bucket_private,
  (SELECT password_hash IS NOT NULL FROM sz_portfolio_private.config WHERE singleton) AS password_configured,
  to_regprocedure('public.sz_portfolio_unlock(text)') IS NOT NULL AS unlock_rpc,
  to_regprocedure('public.sz_portfolio_read(text)') IS NOT NULL AS read_rpc,
  to_regprocedure('public.sz_portfolio_save(jsonb)') IS NOT NULL AS save_rpc,
  to_regprocedure('public.sz_portfolio_set_password(text)') IS NOT NULL AS set_password_rpc;
