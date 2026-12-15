-- STUDIERZIMMER | Portfolio password rotation compatibility fix.
-- Replaces only the existing RPC; does not set a password or delete any data.
-- Existing function identity, owner, ACL, admin guard and locking stay intact.
BEGIN;
SET LOCAL lock_timeout = '8s';

DO $$
BEGIN
  IF to_regprocedure('public.sz_portfolio_set_password(text)') IS NULL
     OR to_regprocedure('sz_portfolio_private.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Existing private Portfolio backend required; nothing applied.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid='public.sz_portfolio_set_password(text)'::regprocedure
      AND proargnames=ARRAY['p_password']::text[] AND prorettype='void'::regtype
  ) THEN
    RAISE EXCEPTION 'Incompatible Portfolio password RPC; nothing applied.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='sz_portfolio_private' AND table_name='sessions'
      AND column_name='token_hash' AND is_nullable='NO'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='sz_portfolio_private' AND table_name='attempts'
      AND column_name='ip_hash' AND is_nullable='NO'
  ) THEN
    RAISE EXCEPTION 'Portfolio session/attempt keys must be NOT NULL; nothing applied.';
  END IF;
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

NOTIFY pgrst,'reload schema';
COMMIT;

SELECT 'PORTFOLIO_PASSWORD_FIX_READY' AS status;
