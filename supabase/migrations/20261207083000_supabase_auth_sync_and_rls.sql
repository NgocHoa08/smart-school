-- =========================================================================================
-- SUPABASE AUTH (GoTrue ES256) INTEGRATION, TENANT JWT RLS & SECURE SIGNUP SYNC TRIGGER
-- =========================================================================================

-- 1. Upgrade public.current_tenant_school_id() to honor Supabase Auth JWT app_metadata.school_id
--    Strictly reads app_metadata (server-controlled), NEVER user_metadata!
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_tenant_user') THEN
    GRANT USAGE ON SCHEMA auth TO app_tenant_user;
    GRANT EXECUTE ON FUNCTION auth.jwt() TO app_tenant_user;
    GRANT EXECUTE ON FUNCTION auth.uid() TO app_tenant_user;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_tenant_school_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_local text;
BEGIN
  v_local := NULLIF(current_setting('app.current_school_id', true), '');
  IF v_local IS NOT NULL THEN
    RETURN v_local::uuid;
  END IF;
  IF to_regprocedure('auth.jwt()') IS NOT NULL THEN
    RETURN NULLIF(((SELECT auth.jwt()) -> 'app_metadata' ->> 'school_id'), '')::uuid;
  END IF;
  RETURN NULL;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT USAGE ON SCHEMA public TO authenticated;
    GRANT SELECT ON public.schools TO authenticated;
    GRANT SELECT ON public.mdm_catalog_items TO authenticated;
  END IF;
END;
$$;

-- 2. Secure signup sync trigger in non-exposed private schema (Supabase Security Checklist compliant)
CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_school_id uuid;
  v_role varchar(32);
  v_full_name text;
  v_username varchar(80);
BEGIN
  IF EXISTS (SELECT 1 FROM public.iam_users WHERE user_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  BEGIN
    v_school_id := NULLIF(NEW.raw_user_meta_data ->> 'requested_school_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_school_id := NULL;
  END;

  IF v_school_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.schools WHERE school_id = v_school_id) THEN
    v_school_id := '11111111-1111-4111-8111-111111111111'::uuid;
  END IF;

  -- Prevent privilege escalation: self-signups can ONLY become STUDENT or PARENT
  v_role := CASE
    WHEN (NEW.raw_user_meta_data ->> 'requested_role') IN ('STUDENT', 'PARENT')
      THEN (NEW.raw_user_meta_data ->> 'requested_role')
    ELSE 'STUDENT'
  END;

  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'hocsinh'), '@', 1));
  v_username := left(regexp_replace(lower(split_part(COALESCE(NEW.email, 'user'), '@', 1)), '[^a-z0-9._-]', '', 'g') || '.' || substr(NEW.id::text, 1, 6), 80);

  INSERT INTO public.iam_users (
    user_id, school_id, username, password_hash, full_name, email, primary_role, mfa_enabled, status
  ) VALUES (
    NEW.id, v_school_id, v_username, 'SUPABASE_AUTH_MANAGED', v_full_name, NEW.email, v_role, false, 'ACTIVE'
  )
  ON CONFLICT (user_id) DO NOTHING;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    EXECUTE 'UPDATE auth.users SET raw_app_meta_data = COALESCE(raw_app_meta_data, ''{}''::jsonb) || jsonb_build_object(''school_id'', $1::text, ''primary_role'', $2, ''username'', $3) WHERE id = $4'
      USING v_school_id, v_role, v_username, NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created_sync_iam') THEN
    CREATE TRIGGER on_auth_user_created_sync_iam
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION private.handle_new_auth_user();
  END IF;
END;
$$;
