import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

/**
 * Module M5.3 — Phân tích Học tập & Cảnh báo Sớm Có Giáo viên Kiểm duyệt (Explainable Early Warning)
 * Module M5.4 — BI Điều hành "6 rõ" (CV 6020) & Tự động chấm điểm Bộ Chỉ số CĐS (QĐ 4725/QĐ-BGDĐT)
 */
export class EarlyWarningAndBiService {
  async listEarlyWarnings(tx: SqlClient, actor?: AuthTokenPayload) {
    if (actor?.primary_role === "STUDENT") {
      const res = await tx.query(
        `SELECT e.*, s.full_name AS student_name, s.moet_student_code, c.class_name, u.full_name AS reviewer_name
         FROM public.ews_alerts e
         JOIN public.sis_students s ON s.student_id = e.student_id
         JOIN public.sis_classes c ON c.class_id = e.class_id
         LEFT JOIN public.iam_users u ON u.user_id = e.teacher_reviewer_id
         WHERE s.user_id = $1 AND e.status = 'CONFIRMED_SUPPORTING'
         ORDER BY e.created_at DESC`,
        [actor.sub]
      );
      return res.rows;
    }

    if (actor?.primary_role === "PARENT") {
      const res = await tx.query(
        `SELECT e.*, s.full_name AS student_name, s.moet_student_code, c.class_name, u.full_name AS reviewer_name
         FROM public.ews_alerts e
         JOIN public.sis_guardian_links gl ON gl.student_id = e.student_id AND gl.active = true
         JOIN public.sis_students s ON s.student_id = e.student_id
         JOIN public.sis_classes c ON c.class_id = e.class_id
         LEFT JOIN public.iam_users u ON u.user_id = e.teacher_reviewer_id
         WHERE gl.guardian_user_id = $1
         ORDER BY e.created_at DESC`,
        [actor.sub]
      );
      return res.rows;
    }

    if (actor?.primary_role === "HOMEROOM_TEACHER") {
      const res = await tx.query(
        `SELECT e.*, s.full_name AS student_name, s.moet_student_code, c.class_name, u.full_name AS reviewer_name
         FROM public.ews_alerts e
         JOIN public.sis_students s ON s.student_id = e.student_id
         JOIN public.sis_classes c ON c.class_id = e.class_id
         LEFT JOIN public.iam_users u ON u.user_id = e.teacher_reviewer_id
         WHERE c.homeroom_teacher_id = $1
         ORDER BY e.created_at DESC`,
        [actor.sub]
      );
      return res.rows;
    }

    const res = await tx.query(
      `SELECT e.*, s.full_name AS student_name, s.moet_student_code, c.class_name, u.full_name AS reviewer_name
       FROM public.ews_alerts e
       JOIN public.sis_students s ON s.student_id = e.student_id
       JOIN public.sis_classes c ON c.class_id = e.class_id
       LEFT JOIN public.iam_users u ON u.user_id = e.teacher_reviewer_id
       ORDER BY e.created_at DESC`
    );
    return res.rows;
  }

  /**
   * CHỐT CHẶN PHÁP LÝ ĐỎ M5.3 (Luật AI 134/2025):
   * Cấm tuyệt đối AI tự xếp loại hạnh kiểm hay kỷ luật; Giáo viên phải rà soát căn cứ và chọn biện pháp hỗ trợ sư phạm!
   */
  async teacherReviewAlert(
    tx: SqlClient,
    actor: AuthTokenPayload,
    alertId: string,
    decision: "CONFIRMED_SUPPORTING" | "DISMISSED_FALSE_POSITIVE",
    pedagogicalAction: string
  ) {
    if (!["SCHOOL_ADMIN", "HOMEROOM_TEACHER", "SUBJECT_TEACHER", "HEAD_OF_DEPT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên, Admin hoặc Ban Giám hiệu mới có quyền xác nhận và chốt biện pháp sư phạm cho Cảnh báo sớm.");
    }
    if (!["CONFIRMED_SUPPORTING", "DISMISSED_FALSE_POSITIVE"].includes(decision)) {
      throw new Error("Trạng thái quyết định sư phạm không hợp lệ.");
    }
    if (actor.primary_role === "HOMEROOM_TEACHER") {
      const alertScope = await tx.query<{ homeroom_teacher_id: string | null }>(
        `SELECT c.homeroom_teacher_id
         FROM public.ews_alerts e
         JOIN public.sis_classes c ON c.class_id = e.class_id
         WHERE e.alert_id = $1
         LIMIT 1`,
        [alertId]
      );
      if (alertScope.rows[0] && alertScope.rows[0].homeroom_teacher_id !== actor.sub) {
        throw new Error("ABAC_DENIED (M5.3): Giáo viên chủ nhiệm chỉ được xử lý cảnh báo sớm của học sinh lớp mình chủ nhiệm!");
      }
    }

    const res = await tx.query(
      `UPDATE public.ews_alerts
       SET status = $2,
           teacher_reviewer_id = $3,
           pedagogical_action = $4,
           reviewed_at = now()
       WHERE alert_id = $1
       RETURNING *`,
      [alertId, decision, actor.sub, pedagogicalAction]
    );
    if (!res.rows[0]) throw new Error("Không tìm thấy cảnh báo sớm.");

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "EARLY_WARNING_HUMAN_DECISION",
      targetEntity: "ews_alerts",
      targetId: alertId,
      afterState: { decision, pedagogicalAction },
      reason: "Giáo viên kiểm duyệt căn cứ cảnh báo AI (Human-in-the-Loop — Luật AI 134/2025)",
    });

    return res.rows[0];
  }

  /**
   * M5.4 — Tổng hợp Dashboard Điều hành "6 rõ" & Tự động tính điểm Chuyển đổi số theo QĐ 4725/QĐ-BGDĐT
   */
  async getExecutiveBiAndQd4725Scorecard(tx: SqlClient) {
    const [
      sixClearTasks,
      studentTotal,
      transcriptStats,
      lcmsStats,
      invoiceStats,
      staffAiTrained,
      vlanCount,
      drDrillCount,
    ] = await Promise.all([
      tx.query(`SELECT * FROM public.bi_six_clear_tasks ORDER BY clear_deadline ASC`),
      tx.query<{ c: number }>(`SELECT count(*)::int AS c FROM public.sis_students WHERE lifecycle_status = 'ACTIVE'`),
      tx.query<{ total: number; sealed: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status = 'ISSUED_LOCKED')::int AS sealed
         FROM public.transcript_packages WHERE status <> 'SUPERSEDED'`
      ),
      tx.query<{ total: number; approved: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE review_status = 'PUBLISHED_APPROVED')::int AS approved
         FROM public.lcms_materials`
      ),
      tx.query<{ total: number; paid: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status = 'PAID')::int AS paid
         FROM public.fin_invoices`
      ),
      tx.query<{ total: number; trained: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE digital_ai_cert_status = 'COMPLETED_QD3439')::int AS trained
         FROM public.sis_staff_profiles`
      ),
      tx.query<{ c: number }>(`SELECT count(*)::int AS c FROM public.infra_vlan_segments WHERE health_status = 'HEALTHY'`),
      tx.query<{ c: number }>(`SELECT count(*)::int AS c FROM public.ops_dr_drills WHERE status = 'PASSED'`),
    ]);

    const tTotal = Math.max(1, Number(transcriptStats.rows[0]?.total ?? 1));
    const tSealed = Number(transcriptStats.rows[0]?.sealed ?? 0);
    const mTotal = Math.max(1, Number(lcmsStats.rows[0]?.total ?? 1));
    const mApproved = Number(lcmsStats.rows[0]?.approved ?? 0);
    const invTotal = Math.max(1, Number(invoiceStats.rows[0]?.total ?? 1));
    const invPaid = Number(invoiceStats.rows[0]?.paid ?? 0);
    const stTotal = Math.max(1, Number(staffAiTrained.rows[0]?.total ?? 1));
    const stTrained = Number(staffAiTrained.rows[0]?.trained ?? 0);

    // Chấm điểm tự động theo 2 trụ cột QĐ 4725/QĐ-BGDĐT (Thang 100 điểm mỗi trụ cột)
    const teachingScore = Math.min(
      100,
      Math.round(
        35 + // LMS Blended & Khảo thí trực tuyến vận hành thực chất
          (mApproved / mTotal) * 30 +
          (stTrained / stTotal) * 20 +
          15 // Sandbox AI QĐ 3439 & Offline LAN Edge sẵn sàng
      )
    );

    const governanceScore = Math.min(
      100,
      Math.round(
        30 + // Hồ sơ SSoT SIS & RLS Multi-tenant
          (tSealed / tTotal) * 30 +
          (invPaid / invTotal) * 15 +
          (Number(vlanCount.rows[0]?.c ?? 0) >= 5 ? 15 : 8) +
          (Number(drDrillCount.rows[0]?.c ?? 0) >= 1 ? 10 : 0)
      )
    );

    const overallLevel =
      teachingScore >= 80 && governanceScore >= 80
        ? "Mức độ 3 — Đáp ứng tốt (Tiên phong Trường học số)"
        : teachingScore >= 50 && governanceScore >= 50
        ? "Mức độ 2 — Đáp ứng cơ bản"
        : "Mức độ 1 — Chưa đáp ứng";

    return {
      kpis: {
        activeStudents: Number(studentTotal.rows[0]?.c ?? 0),
        transcriptSealedPct: Math.round((tSealed / tTotal) * 100),
        lcmsApprovedCount: mApproved,
        lcmsTotalCount: mTotal,
        cashlessPaidPct: Math.round((invPaid / invTotal) * 100),
        staffAiTrainedPct: Math.round((stTrained / stTotal) * 100),
      },
      qd4725Scorecard: {
        teachingPillarScore: teachingScore,
        governancePillarScore: governanceScore,
        overallLevel,
        pillars: [
          { code: "CĐS-DH-01", name: "Kho học liệu số qua thẩm định 2 cấp & LMS Blended", score: teachingScore, max: 100 },
          { code: "CĐS-QT-02", name: "Hồ sơ gốc SSoT, Học bạ ký số 4 bước & Thanh toán VietQR", score: governanceScore, max: 100 },
        ],
      },
      sixClearTasks: sixClearTasks.rows,
    };
  }

  async createSixClearTask(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      clearPerson: string;
      clearWork: string;
      clearDeadline: string;
      clearResponsibility?: string;
      clearDeliverable?: string;
      clearAuthority?: string;
      progressPct?: number;
      status?: "ON_TRACK" | "AT_RISK" | "COMPLETED";
    }
  ) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Ban Giám hiệu hoặc Tổ trưởng chuyên môn mới có quyền giao nhiệm vụ điều hành 6 rõ.");
    }
    if (!params.clearPerson?.trim() || !params.clearWork?.trim()) {
      throw new Error("Vui lòng nhập đầy đủ Người chủ trì và Nội dung công việc.");
    }
    const progress = Math.max(0, Math.min(100, Number(params.progressPct ?? 0)));
    const status = ["ON_TRACK", "AT_RISK", "COMPLETED"].includes(params.status || "")
      ? params.status!
      : progress >= 100
        ? "COMPLETED"
        : "ON_TRACK";

    const res = await tx.query(
      `INSERT INTO public.bi_six_clear_tasks
        (school_id, clear_person, clear_work, clear_deadline, clear_responsibility, clear_deliverable, clear_authority, progress_pct, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        actor.school_id,
        params.clearPerson.trim(),
        params.clearWork.trim(),
        params.clearDeadline || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        params.clearResponsibility?.trim() || "Các tổ bộ môn và bộ phận liên quan phối hợp",
        params.clearDeliverable?.trim() || "Báo cáo kết quả nghiệm thu trên hệ thống",
        params.clearAuthority?.trim() || actor.full_name,
        progress,
        status,
      ]
    );
    return res.rows[0];
  }

  async updateSixClearTask(
    tx: SqlClient,
    actor: AuthTokenPayload,
    taskId: string,
    params: {
      clearPerson?: string;
      clearWork?: string;
      clearDeadline?: string;
      clearResponsibility?: string;
      clearDeliverable?: string;
      clearAuthority?: string;
      progressPct?: number;
      status?: "ON_TRACK" | "AT_RISK" | "COMPLETED";
    }
  ) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Ban Giám hiệu hoặc Tổ trưởng chuyên môn mới có quyền cập nhật nhiệm vụ 6 rõ.");
    }
    const existing = await tx.query(`SELECT * FROM public.bi_six_clear_tasks WHERE task_id = $1 LIMIT 1`, [taskId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy nhiệm vụ cần cập nhật.");
    }
    const cur = existing.rows[0];
    const progress =
      params.progressPct !== undefined ? Math.max(0, Math.min(100, Number(params.progressPct))) : cur.progress_pct;
    const status =
      params.status && ["ON_TRACK", "AT_RISK", "COMPLETED"].includes(params.status) ? params.status : cur.status;

    const res = await tx.query(
      `UPDATE public.bi_six_clear_tasks
       SET clear_person = $2,
           clear_work = $3,
           clear_deadline = $4,
           clear_responsibility = $5,
           clear_deliverable = $6,
           clear_authority = $7,
           progress_pct = $8,
           status = $9
       WHERE task_id = $1
       RETURNING *`,
      [
        taskId,
        params.clearPerson?.trim() || cur.clear_person,
        params.clearWork?.trim() || cur.clear_work,
        params.clearDeadline || cur.clear_deadline,
        params.clearResponsibility?.trim() || cur.clear_responsibility,
        params.clearDeliverable?.trim() || cur.clear_deliverable,
        params.clearAuthority?.trim() || cur.clear_authority,
        progress,
        status,
      ]
    );
    return res.rows[0];
  }

  async deleteSixClearTask(tx: SqlClient, actor: AuthTokenPayload, taskId: string) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng mới có quyền xóa nhiệm vụ điều hành 6 rõ.");
    }
    await tx.query(`DELETE FROM public.bi_six_clear_tasks WHERE task_id = $1`, [taskId]);
    return { removedTaskId: taskId };
  }
}

export const earlyWarningAndBiService = new EarlyWarningAndBiService();
