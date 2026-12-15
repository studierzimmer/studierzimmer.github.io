-- STUDIERZIMMER | Multiple private Portfolio notebooks.
-- Replaces only existing validation/download helpers; no data is rewritten.
-- Legacy manifests, existing passwords, sessions, buckets and policies stay intact.
BEGIN;
SET LOCAL lock_timeout = '8s';
DO $$
BEGIN
  IF to_regprocedure('public.sz_portfolio_save(jsonb)') IS NULL
     OR to_regprocedure('public.sz_portfolio_guest_asset(text)') IS NULL THEN
    RAISE EXCEPTION 'Existing private Portfolio backend required; nothing applied.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.sz_portfolio_save(jsonb)'::regprocedure AND proargnames=ARRAY['p_manifest']::text[] AND prorettype='void'::regtype)
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.sz_portfolio_guest_asset(text)'::regprocedure AND proargnames=ARRAY['p_name']::text[] AND prorettype='boolean'::regtype) THEN
    RAISE EXCEPTION 'Incompatible private Portfolio RPC; nothing applied.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='sz_portfolio_private' AND table_name='config' AND column_name='manifest' AND data_type='jsonb' AND is_nullable='NO')
     OR NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='sz-private-portfolio-v1' AND public=false) THEN
    RAISE EXCEPTION 'Compatible manifest and private Portfolio bucket required; nothing applied.';
  END IF;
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

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'PORTFOLIO_NOTEBOOKS_READY' AS status;
