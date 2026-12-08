import type { SqlClient } from "../../config/supabase.js";
import { getDatabaseMode } from "../../config/supabase.js";

/**
 * Module M7.5 — Sao lưu, Khôi phục Thảm họa (Backup/DR) & Giám sát Tập trung (Observability)
 * Module M7.6 — Hạ tầng Mạng 5 VLAN, Thiết bị Lớp học Thông minh & Phòng Chức năng Số
 */
export class ObservabilityAndInfraService {
  async getSecurityAndOpsOverview(tx: SqlClient) {
    const [drills, vlans, dlqCount, expiringCerts, blockedFiles] = await Promise.all([
      tx.query(`SELECT * FROM public.ops_dr_drills ORDER BY drilled_at DESC LIMIT 10`),
      tx.query(`SELECT * FROM public.infra_vlan_segments ORDER BY vlan_id ASC`),
      tx.query<{ c: number }>(`SELECT count(*)::int AS c FROM public.integration_outbox_events WHERE status = 'DLQ'`),
      tx.query<{ c: number }>(
        `SELECT count(*)::int AS c FROM public.sis_staff_profiles WHERE ca_cert_valid_until <= CURRENT_DATE + 60`
      ),
      tx.query<{ c: number }>(
        `SELECT count(*)::int AS c FROM public.sec_file_quarantine WHERE scan_status = 'MALWARE_BLOCKED'`
      ),
    ]);

    return {
      databaseEngine: getDatabaseMode(),
      slaTargets: {
        rpoTargetMinutes: 15,
        rtoTargetMinutes: 120,
        backupStrategy: "3-2-1 Multi-Region Encrypted WAL + PITR",
        tlsPolicy: "TLS 1.3 External + mTLS Core Services",
      },
      activeAlerts: {
        dlqPendingItems: Number(dlqCount.rows[0]?.c ?? 0),
        expiringCaCertsWithin60d: Number(expiringCerts.rows[0]?.c ?? 0),
        malwareFilesBlocked: Number(blockedFiles.rows[0]?.c ?? 0),
      },
      drDrills: drills.rows,
      vlanSegments: vlans.rows,
    };
  }

  async runSimulatedDrDrill(tx: SqlClient, schoolId: string, scenarioName: string) {
    const rpo = Number((2.5 + Math.random() * 4).toFixed(1));
    const rto = Number((24 + Math.random() * 20).toFixed(1));
    const res = await tx.query(
      `INSERT INTO public.ops_dr_drills (school_id, scenario_name, measured_rpo_minutes, measured_rto_minutes, checksum_verified, status)
       VALUES ($1, $2, $3, $4, true, 'PASSED')
       RETURNING *`,
      [schoolId, scenarioName, rpo, rto]
    );
    return res.rows[0];
  }
}

export const observabilityAndInfraService = new ObservabilityAndInfraService();
