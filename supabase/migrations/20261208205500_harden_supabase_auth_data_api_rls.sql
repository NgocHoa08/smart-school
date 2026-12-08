-- =========================================================================================
-- HARDEN SUPABASE AUTH DATA API PRIVILEGES, RLS INITPLAN & ADVISOR COMPLIANCE
-- =========================================================================================

-- 1. Least-Privilege Data API Grants:
--    Revoke broad anon/authenticated privileges on public tables & sequences so direct
--    PostgREST requests cannot bypass Express RBAC/ABAC/SoD enforcement.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated;

    -- Re-grant ONLY read-only SELECT needed by authenticated browser RLS verification
    GRANT USAGE ON SCHEMA public TO authenticated;
    GRANT SELECT ON public.schools TO authenticated;
    GRANT SELECT ON public.mdm_catalog_items TO authenticated;
  END IF;
END;
$$;

-- 2. Retain full tenant-scoped operational access for backend RLS role app_tenant_user
GRANT USAGE ON SCHEMA public TO app_tenant_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_tenant_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_tenant_user;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_tenant_user;

-- 3. Fix auth_rls_initplan on public.sis_class_assets
ALTER TABLE public.sis_class_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sis_class_assets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_tenant_isolation_sis_class_assets ON public.sis_class_assets;
DROP POLICY IF EXISTS tenant_isolation_policy ON public.sis_class_assets;
CREATE POLICY tenant_isolation_policy ON public.sis_class_assets
  FOR ALL
  USING ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()))
  WITH CHECK ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()));

-- 4. Eliminate multiple permissive policies on public.mdm_catalog_items
DROP POLICY IF EXISTS mdm_write_policy ON public.mdm_catalog_items;
DROP POLICY IF EXISTS mdm_read_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_read_policy ON public.mdm_catalog_items
  FOR SELECT
  TO authenticated, app_tenant_user
  USING (true);

DROP POLICY IF EXISTS mdm_insert_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_insert_policy ON public.mdm_catalog_items
  FOR INSERT
  TO app_tenant_user
  WITH CHECK ((SELECT public.is_system_bypass()));

DROP POLICY IF EXISTS mdm_update_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_update_policy ON public.mdm_catalog_items
  FOR UPDATE
  TO app_tenant_user
  USING ((SELECT public.is_system_bypass()))
  WITH CHECK ((SELECT public.is_system_bypass()));

DROP POLICY IF EXISTS mdm_delete_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_delete_policy ON public.mdm_catalog_items
  FOR DELETE
  TO app_tenant_user
  USING ((SELECT public.is_system_bypass()));

-- 5. Covering B-Tree indexes for foreign keys
CREATE INDEX IF NOT EXISTS idx_sis_class_assets_class_id ON public.sis_class_assets (class_id);
CREATE INDEX IF NOT EXISTS idx_sis_class_assets_updated_by ON public.sis_class_assets (updated_by);
CREATE INDEX IF NOT EXISTS idx_portal_feedback_threads_recipient_user_id ON public.portal_feedback_threads (recipient_user_id);
CREATE INDEX IF NOT EXISTS idx_portal_feedback_threads_sender_user_id ON public.portal_feedback_threads (sender_user_id);
