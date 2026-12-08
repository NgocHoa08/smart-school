import { withSystemBypass, withTenantRls, type SqlClient } from "../../config/supabase.js";

/**
 * Module M6.1 — Quản trị Danh mục Chuẩn Dùng chung (Academic Master Data Service)
 * Module M6.2 — CSDL Đa Trường Cô lập (PostgreSQL RLS Verification) & Data Warehouse Marts
 */
export class MasterDataAndTenantService {
  async listMasterCatalogs(catalogType?: string, sharedTx?: SqlClient) {
    const run = async (tx: SqlClient) => {
      if (catalogType) {
        const res = await tx.query(
          `SELECT * FROM public.mdm_catalog_items WHERE catalog_type = $1 AND is_active = true ORDER BY code`,
          [catalogType]
        );
        return res.rows;
      }
      const res = await tx.query(
        `SELECT * FROM public.mdm_catalog_items WHERE is_active = true ORDER BY catalog_type, code`
      );
      return res.rows;
    };
    return sharedTx ? run(sharedTx) : withSystemBypass(run);
  }

  /**
   * M6.2 Cross-Tenant Isolation Live Proof:
   * Chứng minh ngay trên nhân PostgreSQL rằng khi phiên đang mang school_id của Trường A,
   * câu lệnh SELECT * FROM sis_students (KHÔNG HỀ CÓ WHERE school_id) vẫn tự động lọc sạch 100% học sinh Trường B!
   */
  async verifyCrossTenantRlsIsolation(activeSchoolId: string) {
    const [allSchools, visibleInCurrentTenant] = await Promise.all([
      withSystemBypass(async (tx) => {
        const r = await tx.query<{ school_id: string; school_name: string }>(
          `SELECT school_id, school_name FROM public.schools`
        );
        return r.rows;
      }),
      withTenantRls(activeSchoolId, async (tx: SqlClient) => {
        // Cố tình truy vấn KHÔNG CÓ mệnh đề WHERE school_id để kiểm chứng PostgreSQL FORCE RLS!
        const r = await tx.query<{ student_id: string; school_id: string; full_name: string }>(
          `SELECT student_id, school_id, full_name FROM public.sis_students`
        );
        return r.rows;
      }),
    ]);

    const leakedRecords = visibleInCurrentTenant.filter((s) => s.school_id !== activeSchoolId);

    return {
      testedSchoolId: activeSchoolId,
      totalTenantsInCluster: allSchools.length,
      visibleStudentsWithoutWhereClause: visibleInCurrentTenant.length,
      crossTenantLeakedCount: leakedRecords.length,
      rlsStatus: leakedRecords.length === 0 ? "PASSED_FORCE_RLS_100%" : "FAILED_LEAK_DETECTED",
    };
  }
}

export const masterDataAndTenantService = new MasterDataAndTenantService();
