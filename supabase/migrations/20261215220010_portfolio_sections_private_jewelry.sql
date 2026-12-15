-- Private Portfolio sections. No content or credentials are rewritten here.
BEGIN;
SET LOCAL lock_timeout='8s';
CREATE OR REPLACE FUNCTION sz_portfolio_private.validate_entries(items jsonb, kind text) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE item jsonb; paths jsonb; asset jsonb;
BEGIN
 IF jsonb_typeof(items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid entry list'; END IF;
 IF jsonb_array_length(items)>(CASE WHEN kind='notebook' THEN 50 ELSE 300 END) THEN RAISE EXCEPTION 'Too many entries'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(items) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR jsonb_typeof(item->'id') IS DISTINCT FROM 'string' OR length(item->>'id') NOT BETWEEN 1 AND 100
   OR jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR length(item->>'title') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid entry'; END IF;
  IF kind='notebook' THEN
   IF coalesce(item->>'format','') NOT IN ('a4_long_edge','a4_short_edge','square') THEN RAISE EXCEPTION 'Invalid format'; END IF;
   paths:=item->'pages';
  ELSE
   IF jsonb_typeof(item->'description') IS DISTINCT FROM 'string' OR length(item->>'description')>15000 THEN RAISE EXCEPTION 'Invalid description'; END IF;
   IF item ? 'year' THEN
    IF jsonb_typeof(item->'year') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid year'; END IF;
    IF (item->>'year')::numeric<>trunc((item->>'year')::numeric) OR (item->>'year')::numeric NOT BETWEEN 0 AND 9999 THEN RAISE EXCEPTION 'Invalid year'; END IF;
   END IF;
   paths:=item->'images';
  END IF;
  IF jsonb_typeof(paths) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid media'; END IF;
  IF (kind='notebook' AND jsonb_array_length(paths)>300) OR (kind='grid' AND jsonb_array_length(paths) NOT BETWEEN 1 AND 40) THEN RAISE EXCEPTION 'Invalid media count'; END IF;
  FOR asset IN SELECT value FROM jsonb_array_elements(paths) LOOP
   IF jsonb_typeof(asset) IS DISTINCT FROM 'string' OR (asset#>>'{}') !~ '^media/[a-f0-9-]{36}\.(jpg|png|webp)$' THEN RAISE EXCEPTION 'Invalid private asset path'; END IF;
   IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='sz-private-portfolio-v1' AND name=(asset#>>'{}')) THEN RAISE EXCEPTION 'Private asset missing'; END IF;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(items))<>(SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(items)) THEN RAISE EXCEPTION 'Duplicate entry ID'; END IF;
END $$;
REVOKE ALL ON FUNCTION sz_portfolio_private.validate_entries(jsonb,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sz_portfolio_save(p_manifest jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b jsonb; s jsonb; sections jsonb;
BEGIN
 IF NOT sz_portfolio_private.is_admin() THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
 IF p_manifest IS NULL OR jsonb_typeof(p_manifest) IS DISTINCT FROM 'object' OR octet_length(p_manifest::text)>1000000 THEN RAISE EXCEPTION 'Invalid manifest'; END IF;
 b:=p_manifest->'book';
 IF jsonb_typeof(b) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid legacy notebook'; END IF;
 PERFORM sz_portfolio_private.validate_entries(jsonb_build_array(b||jsonb_build_object('id','legacy')),'notebook');
 PERFORM sz_portfolio_private.validate_entries(coalesce(p_manifest->'notebooks','[]'::jsonb),'notebook');
 PERFORM sz_portfolio_private.validate_entries(p_manifest->'projects','grid');
 sections:=coalesce(p_manifest->'sections','[]'::jsonb);
 IF jsonb_typeof(sections) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid sections'; END IF;
 IF jsonb_array_length(sections)>50 THEN RAISE EXCEPTION 'Too many sections'; END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(sections) LOOP
  IF jsonb_typeof(s) IS DISTINCT FROM 'object' OR jsonb_typeof(s->'id') IS DISTINCT FROM 'string' OR length(s->>'id') NOT BETWEEN 1 AND 100
   OR jsonb_typeof(s->'title') IS DISTINCT FROM 'string' OR length(s->>'title') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid section'; END IF;
  IF s->>'kind'='notebook' THEN
   IF s ? 'projects' THEN RAISE EXCEPTION 'Mixed section kind'; END IF;
   PERFORM sz_portfolio_private.validate_entries(s->'notebooks','notebook');
  ELSIF s->>'kind'='grid' THEN
   IF s ? 'notebooks' THEN RAISE EXCEPTION 'Mixed section kind'; END IF;
   PERFORM sz_portfolio_private.validate_entries(s->'projects','grid');
  ELSE RAISE EXCEPTION 'Invalid section kind'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(sections))<>(SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(sections)) THEN RAISE EXCEPTION 'Duplicate section ID'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(sections) s CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.value->'notebooks','[]'::jsonb)) b)
  <> (SELECT count(DISTINCT b.value->>'id') FROM jsonb_array_elements(sections) s CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.value->'notebooks','[]'::jsonb)) b) THEN RAISE EXCEPTION 'Duplicate section notebook ID'; END IF;
 UPDATE sz_portfolio_private.config SET manifest=p_manifest,updated_at=now() WHERE singleton;
END $$;

CREATE OR REPLACE FUNCTION public.sz_portfolio_guest_asset(p_name text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t text; m jsonb;
BEGIN
 IF NOT coalesce(storage.allow_only_operation('storage.object.get_authenticated'),false) THEN RETURN false; END IF;
 IF p_name IS NULL OR p_name !~ '^media/[a-f0-9-]{36}\.(jpg|png|webp)$' THEN RETURN false; END IF;
 t:=(coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb)->>'x-portfolio-token';
 IF NOT sz_portfolio_private.valid_token(t) THEN RETURN false; END IF;
 SELECT manifest INTO m FROM sz_portfolio_private.config WHERE singleton;
 RETURN coalesce(m->'book'->'pages' ? p_name,false)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'projects') p WHERE p.value->'images' ? p_name)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(m->'notebooks','[]'::jsonb)) b WHERE b.value->'pages' ? p_name)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(m->'sections','[]'::jsonb)) s CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.value->'projects','[]'::jsonb)) p WHERE p.value->'images' ? p_name)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(m->'sections','[]'::jsonb)) s CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.value->'notebooks','[]'::jsonb)) b WHERE b.value->'pages' ? p_name);
END $$;

ALTER TABLE public.artworks ADD COLUMN IF NOT EXISTS portfolio_section_id text;
DROP POLICY IF EXISTS sz_portfolio_migrated_artwork_guard ON public.artworks;
DROP POLICY IF EXISTS sz_portfolio_migrated_anon_guard ON public.artworks;
CREATE POLICY sz_portfolio_migrated_anon_guard ON public.artworks AS RESTRICTIVE FOR SELECT TO anon USING (portfolio_section_id IS NULL);
DROP POLICY IF EXISTS sz_portfolio_migrated_owner_guard ON public.artworks;
CREATE POLICY sz_portfolio_migrated_owner_guard ON public.artworks AS RESTRICTIVE FOR SELECT TO authenticated
USING (portfolio_section_id IS NULL OR coalesce((SELECT public.is_admin()),false));
-- Migrated originals are retained as a recovery record, not another editor.
DROP POLICY IF EXISTS sz_portfolio_private_jewelry_insert_guard ON public.artworks;
CREATE POLICY sz_portfolio_private_jewelry_insert_guard ON public.artworks AS RESTRICTIVE FOR INSERT TO anon,authenticated
WITH CHECK (portfolio_section_id IS NULL AND NOT coalesce(is_jewelry,false));
DROP POLICY IF EXISTS sz_portfolio_migrated_update_guard ON public.artworks;
CREATE POLICY sz_portfolio_migrated_update_guard ON public.artworks AS RESTRICTIVE FOR UPDATE TO anon,authenticated
USING (portfolio_section_id IS NULL AND NOT coalesce(is_jewelry,false)) WITH CHECK (portfolio_section_id IS NULL AND NOT coalesce(is_jewelry,false));
DROP POLICY IF EXISTS sz_portfolio_migrated_delete_guard ON public.artworks;
CREATE POLICY sz_portfolio_migrated_delete_guard ON public.artworks AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (portfolio_section_id IS NULL);
NOTIFY pgrst,'reload schema';
COMMIT;
