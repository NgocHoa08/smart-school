import { withSystemBypass, type SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { outboxAndExternalConnectorsService } from "../layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";
import { kmsCryptoService } from "../layer7-security-compliance/m7_1_kms_crypto.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

/**
 * Module M3.1 — Quản trị Hồ sơ Gốc & Học vụ (Core SIS & HR — SSoT)
 */
export class CoreSisService {
  private getTerminalGradeLevel(schoolLevel?: string | null): number {
    switch (String(schoolLevel || "").toUpperCase()) {
      case "PRIMARY":
        return 5;
      case "LOWER_SECONDARY":
        return 9;
      case "UPPER_SECONDARY":
      case "MULTI_LEVEL":
      default:
        return 12;
    }
  }

  private assertCanManageStudentLifecycle(actor: AuthTokenPayload, actionLabel: string) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error(
        `RBAC_DENIED (M3.1): Chỉ Admin, Ban Giám hiệu, Giáo vụ hoặc GVCN lớp đó mới có quyền ${actionLabel}.`
      );
    }
  }
  /**
   * ABAC Cô lập phạm vi Giáo viên chủ nhiệm:
   * - SCHOOL_ADMIN & PRINCIPAL (và BGH / Giáo vụ / Cán bộ tài sản theo nghiệp vụ): toàn quyền trên các lớp của trường.
   * - HOMEROOM_TEACHER: CHỈ được phép xem & thao tác trên đúng lớp mình làm chủ nhiệm (homeroom_teacher_id = actor.sub).
   */
  private async assertHomeroomTeacherOwnsClass(
    tx: SqlClient,
    actor: AuthTokenPayload,
    classId: string | null | undefined,
    actionLabel: string
  ) {
    if (actor.primary_role !== "HOMEROOM_TEACHER") return;
    if (!classId) {
      throw new Error(`ABAC_DENIED (M3.1): Giáo viên chủ nhiệm chỉ được ${actionLabel} cho đúng lớp mình chủ nhiệm.`);
    }
    const clsRes = await tx.query<{ class_id: string; class_name: string; homeroom_teacher_id: string | null }>(
      `SELECT class_id, class_name, homeroom_teacher_id FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
      [classId]
    );
    const cls = clsRes.rows[0];
    if (!cls || cls.homeroom_teacher_id !== actor.sub) {
      throw new Error(
        `ABAC_DENIED (M3.1): Giáo viên chủ nhiệm lớp nào chỉ quản lý lớp đó — bạn không phải GVCN của lớp ${cls?.class_name || "này"} nên không thể ${actionLabel}!`
      );
    }
  }

  async getSchoolAcademicStructure(tx: SqlClient, actor?: AuthTokenPayload) {
    const role = actor?.primary_role;
    const isHomeroomOnly = role === "HOMEROOM_TEACHER" && Boolean(actor);
    const isSubjectTeacherOnly = role === "SUBJECT_TEACHER" && Boolean(actor);

    const studentsPromise =
      role === "STUDENT" && actor
        ? tx.query(
            `SELECT s.student_id, s.school_id, s.moet_student_code, s.full_name, s.date_of_birth, s.gender,
                    s.ethnicity_code, s.current_class_id, s.policy_exemption_pct, s.lifecycle_status,
                    s.father_full_name, s.father_phone, s.father_email, s.father_occupation,
                    s.mother_full_name, s.mother_phone, s.mother_email, s.mother_occupation, s.family_address,
                    c.class_name, c.grade_level, c.room_code,
                    hm.full_name AS homeroom_teacher_name, hm.email AS homeroom_teacher_email,
                    gl_info.guardian_user_id, gl_info.guardian_name, gl_info.relationship AS guardian_relationship,
                    gl_info.guardian_phone, gl_info.guardian_email,
                    cs.conduct_rating, cs.academic_rating, cs.unexcused_absences, cs.excused_absences
             FROM public.sis_students s
             LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
             LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
             LEFT JOIN LATERAL (
               SELECT u.user_id AS guardian_user_id, u.full_name AS guardian_name, gl.relationship,
                      u.phone_masked AS guardian_phone, u.email AS guardian_email
               FROM public.sis_guardian_links gl
               JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
               WHERE gl.student_id = s.student_id AND gl.active = true
               LIMIT 1
             ) gl_info ON true
             LEFT JOIN LATERAL (
               SELECT conduct_rating, academic_rating, unexcused_absences, excused_absences
               FROM public.gb_conduct_summaries gcs
               WHERE gcs.student_id = s.student_id
               ORDER BY gcs.semester DESC LIMIT 1
             ) cs ON true
             WHERE s.user_id = $1`,
            [actor.sub]
          )
        : role === "PARENT" && actor
          ? tx.query(
              `SELECT s.student_id, s.school_id, s.moet_student_code, s.full_name, s.date_of_birth, s.gender,
                      s.ethnicity_code, s.current_class_id, s.policy_exemption_pct, s.lifecycle_status,
                      s.father_full_name, s.father_phone, s.father_email, s.father_occupation,
                      s.mother_full_name, s.mother_phone, s.mother_email, s.mother_occupation, s.family_address,
                      c.class_name, c.grade_level, c.room_code,
                      hm.full_name AS homeroom_teacher_name, hm.email AS homeroom_teacher_email,
                      gl.relationship AS guardian_relationship
               FROM public.sis_guardian_links gl
               JOIN public.sis_students s ON s.student_id = gl.student_id
               LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
               LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
               WHERE gl.guardian_user_id = $1 AND gl.active = true`,
              [actor.sub]
            )
          : isHomeroomOnly && actor
            ? tx.query(
                `SELECT s.*, c.class_name, c.grade_level, c.room_code,
                        hm.full_name AS homeroom_teacher_name, hm.email AS homeroom_teacher_email,
                        gl_info.guardian_user_id, gl_info.guardian_name, gl_info.relationship AS guardian_relationship,
                        gl_info.guardian_phone, gl_info.guardian_email,
                        cs.conduct_rating, cs.academic_rating, cs.unexcused_absences, cs.excused_absences
                 FROM public.sis_students s
                 JOIN public.sis_classes c ON c.class_id = s.current_class_id
                 LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
                 LEFT JOIN LATERAL (
                   SELECT u.user_id AS guardian_user_id, u.full_name AS guardian_name, gl.relationship,
                          u.phone_masked AS guardian_phone, u.email AS guardian_email
                   FROM public.sis_guardian_links gl
                   JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
                   WHERE gl.student_id = s.student_id AND gl.active = true
                   LIMIT 1
                 ) gl_info ON true
                 LEFT JOIN LATERAL (
                   SELECT conduct_rating, academic_rating, unexcused_absences, excused_absences
                   FROM public.gb_conduct_summaries gcs
                   WHERE gcs.student_id = s.student_id
                   ORDER BY gcs.semester DESC LIMIT 1
                 ) cs ON true
                 WHERE s.lifecycle_status = 'ACTIVE'
                   AND c.homeroom_teacher_id = $1
                 ORDER BY s.moet_student_code ASC`,
                [actor.sub]
              )
            : isSubjectTeacherOnly && actor
              ? tx.query(
                  `SELECT s.*, c.class_name, c.grade_level, c.room_code,
                          hm.full_name AS homeroom_teacher_name, hm.email AS homeroom_teacher_email,
                          gl_info.guardian_user_id, gl_info.guardian_name, gl_info.relationship AS guardian_relationship,
                          gl_info.guardian_phone, gl_info.guardian_email,
                          cs.conduct_rating, cs.academic_rating, cs.unexcused_absences, cs.excused_absences
                   FROM public.sis_students s
                   JOIN public.sis_classes c ON c.class_id = s.current_class_id
                   LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
                   LEFT JOIN LATERAL (
                     SELECT u.user_id AS guardian_user_id, u.full_name AS guardian_name, gl.relationship,
                            u.phone_masked AS guardian_phone, u.email AS guardian_email
                     FROM public.sis_guardian_links gl
                     JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
                     WHERE gl.student_id = s.student_id AND gl.active = true
                     LIMIT 1
                   ) gl_info ON true
                   LEFT JOIN LATERAL (
                     SELECT conduct_rating, academic_rating, unexcused_absences, excused_absences
                     FROM public.gb_conduct_summaries gcs
                     WHERE gcs.student_id = s.student_id
                     ORDER BY gcs.semester DESC LIMIT 1
                   ) cs ON true
                   WHERE s.lifecycle_status = 'ACTIVE'
                     AND (
                       c.homeroom_teacher_id = $1
                       OR EXISTS (
                         SELECT 1 FROM public.sis_teaching_assignments ta
                         WHERE ta.class_id = c.class_id AND ta.teacher_id = $1 AND ta.active = true
                       )
                     )
                   ORDER BY s.moet_student_code ASC`,
                  [actor.sub]
                )
              : tx.query(
                `SELECT s.*, c.class_name, c.grade_level, c.room_code,
                        hm.full_name AS homeroom_teacher_name, hm.email AS homeroom_teacher_email,
                        gl_info.guardian_user_id, gl_info.guardian_name, gl_info.relationship AS guardian_relationship,
                        gl_info.guardian_phone, gl_info.guardian_email,
                        cs.conduct_rating, cs.academic_rating, cs.unexcused_absences, cs.excused_absences
                 FROM public.sis_students s
                 LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
                 LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
                 LEFT JOIN LATERAL (
                   SELECT u.user_id AS guardian_user_id, u.full_name AS guardian_name, gl.relationship,
                          u.phone_masked AS guardian_phone, u.email AS guardian_email
                   FROM public.sis_guardian_links gl
                   JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
                   WHERE gl.student_id = s.student_id AND gl.active = true
                   LIMIT 1
                 ) gl_info ON true
                 LEFT JOIN LATERAL (
                   SELECT conduct_rating, academic_rating, unexcused_absences, excused_absences
                   FROM public.gb_conduct_summaries gcs
                   WHERE gcs.student_id = s.student_id
                   ORDER BY gcs.semester DESC LIMIT 1
                 ) cs ON true
                 WHERE s.lifecycle_status = 'ACTIVE'
                 ORDER BY s.moet_student_code ASC`
              );

    const isLearnerOrParent = role === "STUDENT" || role === "PARENT";

    const timetablePromise =
      role === "STUDENT" && actor
        ? tx.query(
            `SELECT ts.*, c.class_name, c.room_code AS class_default_room,
                    hm.full_name AS homeroom_teacher_name, u.full_name AS teacher_name
             FROM public.sis_timetable_slots ts
             JOIN public.sis_classes c ON c.class_id = ts.class_id
             LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
             JOIN public.iam_users u ON u.user_id = ts.teacher_id
             WHERE ts.class_id IN (
               SELECT s.current_class_id FROM public.sis_students s
               WHERE s.user_id = $1 AND s.current_class_id IS NOT NULL
             )
             ORDER BY ts.day_of_week, ts.period_no`,
            [actor.sub]
          )
        : role === "PARENT" && actor
          ? tx.query(
              `SELECT ts.*, c.class_name, c.room_code AS class_default_room,
                      hm.full_name AS homeroom_teacher_name, u.full_name AS teacher_name
               FROM public.sis_timetable_slots ts
               JOIN public.sis_classes c ON c.class_id = ts.class_id
               LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
               JOIN public.iam_users u ON u.user_id = ts.teacher_id
               WHERE ts.class_id IN (
                 SELECT s.current_class_id
                 FROM public.sis_guardian_links gl
                 JOIN public.sis_students s ON s.student_id = gl.student_id
                 WHERE gl.guardian_user_id = $1 AND gl.active = true AND s.current_class_id IS NOT NULL
               )
               ORDER BY ts.day_of_week, ts.period_no`,
              [actor.sub]
            )
          : isHomeroomOnly && actor
            ? tx.query(
                `SELECT ts.*, c.class_name, c.room_code AS class_default_room,
                        hm.full_name AS homeroom_teacher_name, u.full_name AS teacher_name
                 FROM public.sis_timetable_slots ts
                 JOIN public.sis_classes c ON c.class_id = ts.class_id
                 LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
                 JOIN public.iam_users u ON u.user_id = ts.teacher_id
                 WHERE c.homeroom_teacher_id = $1 OR ts.teacher_id = $1
                 ORDER BY c.class_name, ts.day_of_week, ts.period_no`,
                [actor.sub]
              )
            : tx.query(
                `SELECT ts.*, c.class_name, c.room_code AS class_default_room,
                        hm.full_name AS homeroom_teacher_name, u.full_name AS teacher_name
                 FROM public.sis_timetable_slots ts
                 JOIN public.sis_classes c ON c.class_id = ts.class_id
                 LEFT JOIN public.iam_users hm ON hm.user_id = c.homeroom_teacher_id
                 JOIN public.iam_users u ON u.user_id = ts.teacher_id
                 ORDER BY c.class_name, ts.day_of_week, ts.period_no`
              );

    const classesPromise =
      isHomeroomOnly && actor
        ? tx.query(
            `SELECT c.*, u.full_name AS homeroom_teacher_name, u.email AS homeroom_teacher_email, u.phone_masked AS homeroom_teacher_phone,
                    (SELECT count(*)::int FROM public.sis_students s WHERE s.current_class_id = c.class_id AND s.lifecycle_status = 'ACTIVE') AS student_count
             FROM public.sis_classes c
             LEFT JOIN public.iam_users u ON u.user_id = c.homeroom_teacher_id
             WHERE c.homeroom_teacher_id = $1
             ORDER BY c.grade_level, c.class_name`,
            [actor.sub]
          )
        : isSubjectTeacherOnly && actor
          ? tx.query(
              `SELECT c.*, u.full_name AS homeroom_teacher_name, u.email AS homeroom_teacher_email, u.phone_masked AS homeroom_teacher_phone,
                      (SELECT count(*)::int FROM public.sis_students s WHERE s.current_class_id = c.class_id AND s.lifecycle_status = 'ACTIVE') AS student_count
               FROM public.sis_classes c
               LEFT JOIN public.iam_users u ON u.user_id = c.homeroom_teacher_id
               WHERE c.homeroom_teacher_id = $1
                  OR EXISTS (
                    SELECT 1 FROM public.sis_teaching_assignments ta
                    WHERE ta.class_id = c.class_id AND ta.teacher_id = $1 AND ta.active = true
                  )
               ORDER BY c.grade_level, c.class_name`,
              [actor.sub]
            )
          : tx.query(
            `SELECT c.*, u.full_name AS homeroom_teacher_name, u.email AS homeroom_teacher_email, u.phone_masked AS homeroom_teacher_phone,
                    (SELECT count(*)::int FROM public.sis_students s WHERE s.current_class_id = c.class_id AND s.lifecycle_status = 'ACTIVE') AS student_count
             FROM public.sis_classes c
             LEFT JOIN public.iam_users u ON u.user_id = c.homeroom_teacher_id
             ORDER BY c.grade_level, c.class_name`
          );

    const assignmentsPromise =
      isHomeroomOnly && actor
        ? tx.query(
            `SELECT ta.*, c.class_name, u.full_name AS teacher_name
             FROM public.sis_teaching_assignments ta
             JOIN public.sis_classes c ON c.class_id = ta.class_id
             JOIN public.iam_users u ON u.user_id = ta.teacher_id
             WHERE ta.active = true AND (c.homeroom_teacher_id = $1 OR ta.teacher_id = $1)
             ORDER BY c.class_name, ta.subject_code`,
            [actor.sub]
          )
        : tx.query(
            `SELECT ta.*, c.class_name, u.full_name AS teacher_name
             FROM public.sis_teaching_assignments ta
             JOIN public.sis_classes c ON c.class_id = ta.class_id
             JOIN public.iam_users u ON u.user_id = ta.teacher_id
             WHERE ta.active = true
             ORDER BY c.class_name, ta.subject_code`
          );

    const classAssetsPromise = isLearnerOrParent
      ? Promise.resolve({ rows: [] as any[], rowCount: 0 })
      : isHomeroomOnly && actor
        ? tx.query(
            `SELECT ca.*, c.class_name, u.full_name AS updated_by_name
             FROM public.sis_class_assets ca
             JOIN public.sis_classes c ON c.class_id = ca.class_id
             LEFT JOIN public.iam_users u ON u.user_id = ca.updated_by
             WHERE c.homeroom_teacher_id = $1
             ORDER BY c.class_name ASC, ca.asset_category ASC, ca.asset_name ASC`,
            [actor.sub]
          )
        : tx.query(
            `SELECT ca.*, c.class_name, u.full_name AS updated_by_name
             FROM public.sis_class_assets ca
             JOIN public.sis_classes c ON c.class_id = ca.class_id
             LEFT JOIN public.iam_users u ON u.user_id = ca.updated_by
             ORDER BY c.class_name ASC, ca.asset_category ASC, ca.asset_name ASC`
          );

    const inactiveStudentsPromise = isLearnerOrParent
      ? Promise.resolve({ rows: [] as any[], rowCount: 0 })
      : isHomeroomOnly && actor
        ? tx.query(
            `SELECT s.student_id, s.school_id, s.moet_student_code, s.full_name, s.date_of_birth, s.gender,
                    s.current_class_id, s.lifecycle_status, s.graduation_year, s.graduation_rank,
                    s.graduation_decision_no, s.graduated_at, s.last_class_name, s.last_grade_level,
                    s.external_destination_school, s.lifecycle_note,
                    s.father_full_name, s.father_phone, s.mother_full_name, s.mother_phone
             FROM public.sis_students s
             WHERE s.lifecycle_status <> 'ACTIVE'
               AND s.last_class_name IN (
                 SELECT c.class_name FROM public.sis_classes c WHERE c.homeroom_teacher_id = $1
               )
             ORDER BY COALESCE(s.graduated_at, s.created_at) DESC, s.full_name ASC`,
            [actor.sub]
          )
        : tx.query(
            `SELECT s.student_id, s.school_id, s.moet_student_code, s.full_name, s.date_of_birth, s.gender,
                    s.current_class_id, s.lifecycle_status, s.graduation_year, s.graduation_rank,
                    s.graduation_decision_no, s.graduated_at, s.last_class_name, s.last_grade_level,
                    s.external_destination_school, s.lifecycle_note,
                    s.father_full_name, s.father_phone, s.mother_full_name, s.mother_phone
             FROM public.sis_students s
             WHERE s.lifecycle_status <> 'ACTIVE'
             ORDER BY COALESCE(s.graduated_at, s.created_at) DESC, s.full_name ASC`
          );

    const movementsPromise = isLearnerOrParent
      ? Promise.resolve({ rows: [] as any[], rowCount: 0 })
      : isHomeroomOnly && actor
        ? tx.query(
            `SELECT m.*, COALESCE(m.performed_by_name, u.full_name) AS actor_name
             FROM public.sis_student_movements m
             LEFT JOIN public.iam_users u ON u.user_id = m.performed_by
             WHERE m.performed_by = $1
                OR m.from_class_id IN (SELECT c.class_id FROM public.sis_classes c WHERE c.homeroom_teacher_id = $1)
                OR m.to_class_id IN (SELECT c.class_id FROM public.sis_classes c WHERE c.homeroom_teacher_id = $1)
             ORDER BY m.created_at DESC
             LIMIT 150`,
            [actor.sub]
          )
        : tx.query(
            `SELECT m.*, COALESCE(m.performed_by_name, u.full_name) AS actor_name
             FROM public.sis_student_movements m
             LEFT JOIN public.iam_users u ON u.user_id = m.performed_by
             ORDER BY m.created_at DESC
             LIMIT 200`
          );

    const [
      school,
      years,
      classes,
      students,
      staff,
      assignments,
      timetable,
      classAssets,
      inactiveStudents,
      studentMovements,
    ] = await Promise.all([
      tx.query(`SELECT * FROM public.schools WHERE school_id = public.current_tenant_school_id()`),
      tx.query(`SELECT * FROM public.sis_academic_years ORDER BY year_name DESC`),
      classesPromise,
      studentsPromise,
      isLearnerOrParent
        ? Promise.resolve({ rows: [] as any[], rowCount: 0 })
        : tx.query(
            `SELECT u.user_id,
                    u.school_id,
                    u.full_name,
                    u.primary_role,
                    u.email,
                    u.phone_masked,
                    u.status AS account_status,
                    COALESCE(sp.moet_staff_code, 'CB-' || upper(right(replace(u.user_id::text, '-', ''), 6))) AS moet_staff_code,
                    COALESCE(
                      sp.department_name,
                      CASE
                        WHEN u.primary_role IN ('PRINCIPAL', 'VICE_PRINCIPAL') THEN 'Ban Giám hiệu'
                        WHEN u.primary_role IN ('HEAD_OF_DEPT', 'HOMEROOM_TEACHER', 'SUBJECT_TEACHER') THEN 'Khối Chuyên môn Giảng dạy'
                        ELSE 'Khối Hành chính & Hỗ trợ học đường'
                      END
                    ) AS department_name,
                    COALESCE(sp.qualification, 'Cử nhân / Chuyên viên chuẩn ngành') AS qualification,
                    COALESCE(sp.digital_ai_cert_status, 'COMPLETED_QD3439') AS digital_ai_cert_status,
                    COALESCE(sp.professional_standard_level, 'GOOD') AS professional_standard_level,
                    sp.ca_cert_serial,
                    sp.ca_cert_valid_until
             FROM public.iam_users u
             LEFT JOIN public.sis_staff_profiles sp ON sp.user_id = u.user_id
             WHERE u.primary_role NOT IN ('STUDENT', 'PARENT')
               AND u.status = 'ACTIVE'
             ORDER BY
               CASE u.primary_role
                 WHEN 'PRINCIPAL' THEN 1
                 WHEN 'VICE_PRINCIPAL' THEN 2
                 WHEN 'HEAD_OF_DEPT' THEN 3
                 WHEN 'HOMEROOM_TEACHER' THEN 4
                 WHEN 'SUBJECT_TEACHER' THEN 5
                 ELSE 6
               END,
               u.full_name ASC`
          ),
      assignmentsPromise,
      timetablePromise,
      classAssetsPromise,
      inactiveStudentsPromise,
      movementsPromise,
    ]);

    const currentSchool = school.rows[0];
    return {
      school: currentSchool,
      terminalGradeLevel: this.getTerminalGradeLevel(currentSchool?.school_level),
      academicYears: years.rows,
      classes: classes.rows,
      students: students.rows,
      inactiveStudents: inactiveStudents.rows,
      studentMovements: studentMovements.rows,
      staff: staff.rows,
      teachingAssignments: assignments.rows,
      timetable: timetable.rows,
      classAssets: classAssets.rows,
    };
  }

  private async upsertStudentGuardianLink(
    tx: SqlClient,
    schoolId: string,
    studentId: string,
    params: {
      guardianName?: string;
      guardianRelationship?: string;
      guardianPhone?: string;
      guardianEmail?: string;
    }
  ) {
    const gName = (params.guardianName || "").trim();
    if (!gName) return null;

    const gRel = (params.guardianRelationship || "").trim() || "Phụ huynh";
    const gPhone = (params.guardianPhone || "").trim() || "090***889";
    const gEmail = (params.guardianEmail || "").trim().toLowerCase();

    const curLink = await tx.query<{
      link_id: string;
      guardian_user_id: string;
      full_name: string;
      email: string | null;
      phone_masked: string | null;
      linked_count: number;
    }>(
      `SELECT gl.link_id, gl.guardian_user_id, u.full_name, u.email, u.phone_masked,
              (SELECT count(*)::int FROM public.sis_guardian_links gl2
               WHERE gl2.guardian_user_id = gl.guardian_user_id AND gl2.active = true) AS linked_count
       FROM public.sis_guardian_links gl
       JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
       WHERE gl.student_id = $1 AND gl.active = true
       LIMIT 1`,
      [studentId]
    );

    let guardianUserId = curLink.rows[0]?.guardian_user_id || "";
    let finalEmail = gEmail || curLink.rows[0]?.email || "";

    if (curLink.rows[0] && Number(curLink.rows[0].linked_count) <= 1) {
      finalEmail = gEmail || curLink.rows[0].email || `ph.${Date.now().toString().slice(-6)}@ph.edu.vn`;
      await Promise.all([
        tx.query(
          `UPDATE public.iam_users
           SET full_name = $2,
               phone_masked = $3,
               email = $4
           WHERE user_id = $1`,
          [guardianUserId, gName, gPhone, finalEmail]
        ),
        tx.query(
          `UPDATE public.sis_guardian_links
           SET relationship = $2, active = true
           WHERE link_id = $1`,
          [curLink.rows[0].link_id, gRel]
        ),
        tx.query(
          `INSERT INTO public.privacy_consent_records
            (school_id, student_id, guardian_user_id, purpose_code, purpose_description, retention_months, granted)
           VALUES ($1, $2, $3, 'AI_LEARNING_ANALYTICS', 'Đồng thuận phân tích học tập đã ẩn danh PII theo Luật 91/2025', 12, true)
           ON CONFLICT (student_id, purpose_code) DO NOTHING`,
          [schoolId, studentId, guardianUserId]
        ),
      ]);
      return {
        guardian_user_id: guardianUserId,
        guardian_name: gName,
        guardian_relationship: gRel,
        guardian_phone: gPhone,
        guardian_email: finalEmail,
      };
    } else {
      let existingParentId = "";
      if (gEmail) {
        const foundByEmail = await tx.query<{ user_id: string }>(
          `SELECT user_id FROM public.iam_users
           WHERE school_id = $1 AND lower(email) = $2 AND primary_role = 'PARENT'
           LIMIT 1`,
          [schoolId, gEmail]
        );
        existingParentId = foundByEmail.rows[0]?.user_id || "";
      }

      if (existingParentId) {
        guardianUserId = existingParentId;
        await tx.query(
          `UPDATE public.iam_users
           SET full_name = $2, phone_masked = COALESCE(NULLIF($3, ''), phone_masked)
           WHERE user_id = $1`,
          [guardianUserId, gName, gPhone]
        );
      } else {
        const randSuffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
        const username = `ph.${randSuffix}`;
        finalEmail = gEmail || `${username}@ph.edu.vn`;
        const createdParent = await tx.query<{ user_id: string }>(
          `INSERT INTO public.iam_users
            (school_id, username, password_hash, full_name, email, phone_masked, primary_role, mfa_enabled, status)
           VALUES ($1, $2, 'Demo@2026', $3, $4, $5, 'PARENT', false, 'ACTIVE')
           RETURNING user_id`,
          [schoolId, username, gName, finalEmail, gPhone]
        );
        guardianUserId = createdParent.rows[0].user_id;
      }

      await tx.query(
        `UPDATE public.sis_guardian_links
         SET active = false
         WHERE student_id = $1 AND guardian_user_id <> $2`,
        [studentId, guardianUserId]
      );

      await tx.query(
        `INSERT INTO public.sis_guardian_links (school_id, guardian_user_id, student_id, relationship, active)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (guardian_user_id, student_id)
         DO UPDATE SET relationship = EXCLUDED.relationship, active = true`,
        [schoolId, guardianUserId, studentId, gRel]
      );
    }

    await tx.query(
      `INSERT INTO public.privacy_consent_records
        (school_id, student_id, guardian_user_id, purpose_code, purpose_description, retention_months, granted)
       VALUES ($1, $2, $3, 'AI_LEARNING_ANALYTICS', 'Đồng thuận phân tích học tập đã ẩn danh PII theo Luật 91/2025', 12, true)
       ON CONFLICT (student_id, purpose_code) DO NOTHING`,
      [schoolId, studentId, guardianUserId]
    );

    return {
      guardian_user_id: guardianUserId,
      guardian_name: gName,
      guardian_relationship: gRel,
      guardian_phone: gPhone,
      guardian_email: finalEmail,
    };
  }

  /**
   * Tiếp nhận Học sinh mới vào SIS (SSoT) -> Tự động khởi tạo dòng Sổ điểm M3.2, liên kết Phụ huynh & phát sự kiện Outbox M6.3!
   */
  async enrollStudent(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      moetStudentCode: string;
      fullName: string;
      dateOfBirth: string;
      gender: string;
      classId: string;
      citizenId?: string;
      policyExemptionPct?: number;
      guardianName?: string;
      guardianRelationship?: string;
      guardianPhone?: string;
      guardianEmail?: string;
      fatherFullName?: string;
      fatherPhone?: string;
      fatherEmail?: string;
      fatherOccupation?: string;
      motherFullName?: string;
      motherPhone?: string;
      motherEmail?: string;
      motherOccupation?: string;
      familyAddress?: string;
    }
  ) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Ban Giám hiệu, Học vụ hoặc GVCN lớp đó mới có quyền tiếp nhận học sinh.");
    }
    await this.assertHomeroomTeacherOwnsClass(tx, actor, params.classId, "thêm học sinh");

    const encryptedCitizen = params.citizenId
      ? kmsCryptoService.encryptField(actor.school_id, params.citizenId)
      : null;

    const fatherName =
      (params.fatherFullName || "").trim() ||
      ((params.guardianRelationship || "").includes("Bố") ? (params.guardianName || "").trim() : "") ||
      null;
    const fatherPhone =
      (params.fatherPhone || "").trim() ||
      ((params.guardianRelationship || "").includes("Bố") ? (params.guardianPhone || "").trim() : "") ||
      null;
    const fatherEmail =
      (params.fatherEmail || "").trim().toLowerCase() ||
      ((params.guardianRelationship || "").includes("Bố") ? (params.guardianEmail || "").trim().toLowerCase() : "") ||
      null;
    const fatherOccupation = (params.fatherOccupation || "").trim() || null;

    const motherName =
      (params.motherFullName || "").trim() ||
      ((params.guardianRelationship || "").includes("Mẹ") ? (params.guardianName || "").trim() : "") ||
      null;
    const motherPhone =
      (params.motherPhone || "").trim() ||
      ((params.guardianRelationship || "").includes("Mẹ") ? (params.guardianPhone || "").trim() : "") ||
      null;
    const motherEmail =
      (params.motherEmail || "").trim().toLowerCase() ||
      ((params.guardianRelationship || "").includes("Mẹ") ? (params.guardianEmail || "").trim().toLowerCase() : "") ||
      null;
    const motherOccupation = (params.motherOccupation || "").trim() || null;
    const familyAddress = (params.familyAddress || "").trim() || null;

    const inserted = await tx.query(
      `INSERT INTO public.sis_students
        (school_id, moet_student_code, full_name, date_of_birth, gender, current_class_id, policy_exemption_pct, encrypted_citizen_id,
         father_full_name, father_phone, father_email, father_occupation,
         mother_full_name, mother_phone, mother_email, mother_occupation, family_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING *`,
      [
        actor.school_id,
        params.moetStudentCode,
        params.fullName,
        params.dateOfBirth,
        params.gender,
        params.classId,
        params.policyExemptionPct ?? 0,
        encryptedCitizen,
        fatherName,
        fatherPhone,
        fatherEmail,
        fatherOccupation,
        motherName,
        motherPhone,
        motherEmail,
        motherOccupation,
        familyAddress,
      ]
    );
    const student = inserted.rows[0];

    // Tự động đồng bộ tạo khung điểm trống tại Sổ điểm M3.2 (Zero Re-entry)
    const yearRes = await tx.query(`SELECT academic_year_id FROM public.sis_academic_years WHERE is_current = true LIMIT 1`);
    const yearId = yearRes.rows[0]?.academic_year_id;
    if (yearId) {
      const subjects = await tx.query(
        `SELECT subject_code FROM public.sis_teaching_assignments WHERE class_id = $1 AND active = true`,
        [params.classId]
      );
      for (const sub of subjects.rows) {
        await tx.query(
          `INSERT INTO public.gb_score_entries (school_id, academic_year_id, semester, class_id, student_id, subject_code)
           VALUES ($1, $2, 1, $3, $4, $5)
           ON CONFLICT DO NOTHING`,
          [actor.school_id, yearId, params.classId, student.student_id, sub.subject_code]
        );
      }
    }

    const effectiveGuardianName = (params.guardianName || "").trim() || fatherName || motherName || "";
    const effectiveGuardianRel =
      (params.guardianRelationship || "").trim() || (fatherName ? "Bố đẻ" : motherName ? "Mẹ đẻ" : "Phụ huynh");
    const effectiveGuardianPhone = (params.guardianPhone || "").trim() || fatherPhone || motherPhone || "";
    const effectiveGuardianEmail = (params.guardianEmail || "").trim() || fatherEmail || motherEmail || "";

    const guardianInfo = await this.upsertStudentGuardianLink(tx, actor.school_id, student.student_id, {
      guardianName: effectiveGuardianName,
      guardianRelationship: effectiveGuardianRel,
      guardianPhone: effectiveGuardianPhone,
      guardianEmail: effectiveGuardianEmail,
    });

    // Ghi Transactional Outbox trong cùng giao dịch ACID (M6.3)
    await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
      schoolId: actor.school_id,
      eventType: "StudentEnrolledEvent",
      idempotencyKey: `IDEMP-ENROLL-${student.moet_student_code}`,
      partitionKey: student.student_id,
      targetConnector: "MOET_CSDL",
      payload: {
        studentId: student.student_id,
        moetCode: student.moet_student_code,
        classId: params.classId,
        guardianName: guardianInfo?.guardian_name || null,
      },
    });

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STUDENT_ENROLLED",
      targetEntity: "sis_students",
      targetId: student.student_id,
      afterState: {
        moetStudentCode: student.moet_student_code,
        fullName: student.full_name,
        guardianName: guardianInfo?.guardian_name || null,
      },
      reason: "Khởi tạo hồ sơ gốc SSoT học sinh kèm thông tin phụ huynh & đồng bộ Sổ điểm / LMS / Outbox",
    });

    return { ...student, ...(guardianInfo || {}) };
  }

  /**
   * Bổ sung Giáo viên / Cán bộ mới vào danh sách nhân sự trường học (Dành cho Hiệu trưởng / BGH / Giáo vụ)
   */
  async createStaffTeacher(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      fullName: string;
      email: string;
      moetStaffCode: string;
      primaryRole?: "SUBJECT_TEACHER" | "HOMEROOM_TEACHER" | "HEAD_OF_DEPT";
      departmentName?: string;
      qualification?: string;
      assignClassId?: string;
      assignSubjectCode?: string;
    }
  ) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Hiệu trưởng, Ban Giám hiệu hoặc Giáo vụ mới có quyền tiếp nhận hồ sơ Giáo viên.");
    }
    const fullName = (params.fullName || "").trim();
    const email = (params.email || "").trim().toLowerCase();
    if (!fullName || !email) {
      throw new Error("Vui lòng nhập đầy đủ Họ tên và Email công vụ của giáo viên.");
    }
    const roleCode = params.primaryRole || "SUBJECT_TEACHER";
    const staffCode = (params.moetStaffCode || "").trim() || `GV-${Math.floor(100 + Math.random() * 899)}`;
    const username = email.split("@")[0] + "." + Math.floor(10 + Math.random() * 89);

    const userRes = await tx.query(
      `INSERT INTO public.iam_users
        (school_id, username, password_hash, full_name, email, phone_masked, primary_role, mfa_enabled, status)
       VALUES ($1, $2, 'Demo@2026', $3, $4, '090***888', $5, true, 'ACTIVE')
       RETURNING *`,
      [actor.school_id, username, fullName, email, roleCode]
    );
    const createdUser = userRes.rows[0];

    await tx.query(
      `INSERT INTO public.sis_staff_profiles
        (school_id, user_id, moet_staff_code, department_name, qualification, digital_ai_cert_status, professional_standard_level)
       VALUES ($1, $2, $3, $4, $5, 'COMPLETED_QD3439', 'GOOD')
       ON CONFLICT (user_id) DO UPDATE SET
         moet_staff_code = EXCLUDED.moet_staff_code,
         department_name = EXCLUDED.department_name,
         qualification = EXCLUDED.qualification`,
      [
        actor.school_id,
        createdUser.user_id,
        staffCode,
        params.departmentName?.trim() || "Tổ Chuyên môn",
        params.qualification?.trim() || "Cử nhân Sư phạm",
      ]
    );

    if (params.assignClassId && params.assignSubjectCode) {
      const yr = await tx.query<{ academic_year_id: string }>(
        `SELECT academic_year_id FROM public.sis_academic_years WHERE is_current = true LIMIT 1`
      );
      if (yr.rows[0]?.academic_year_id) {
        await tx.query(
          `INSERT INTO public.sis_teaching_assignments (school_id, academic_year_id, class_id, subject_code, teacher_id, semester)
           VALUES ($1, $2, $3, $4, $5, 1)
           ON CONFLICT DO NOTHING`,
          [actor.school_id, yr.rows[0].academic_year_id, params.assignClassId, params.assignSubjectCode, createdUser.user_id]
        );
      }
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STAFF_TEACHER_ADDED",
      targetEntity: "iam_users",
      targetId: createdUser.user_id,
      afterState: { fullName, email, staffCode, roleCode },
      reason: "Hiệu trưởng / BGH tiếp nhận hồ sơ giáo viên mới vào danh bạ nhân sự SIS",
    });

    return createdUser;
  }

  async updateStaffTeacher(
    tx: SqlClient,
    actor: AuthTokenPayload,
    userId: string,
    params: {
      fullName?: string;
      email?: string;
      moetStaffCode?: string;
      primaryRole?: string;
      departmentName?: string;
      qualification?: string;
      digitalAiCertStatus?: string;
    }
  ) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Hiệu trưởng, Ban Giám hiệu hoặc Giáo vụ mới có quyền cập nhật hồ sơ Giáo viên.");
    }
    const existing = await tx.query(`SELECT * FROM public.iam_users WHERE user_id = $1 LIMIT 1`, [userId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy hồ sơ giáo viên / cán bộ cần cập nhật.");
    }
    const cur = existing.rows[0];
    const allowedRoles = [
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HEAD_OF_DEPT",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "REGISTRAR",
      "ACCOUNTANT",
      "SCHOOL_NURSE",
      "ASSET_MANAGER",
      "CLERK_SEAL",
      "SCHOOL_ADMIN",
    ];
    const nextRole =
      params.primaryRole && allowedRoles.includes(params.primaryRole) ? params.primaryRole : cur.primary_role;
    const nextName = params.fullName?.trim() || cur.full_name;
    const nextEmail = params.email?.trim().toLowerCase() || cur.email;

    const updatedUser = await tx.query(
      `UPDATE public.iam_users
       SET full_name = $2,
           email = $3,
           primary_role = $4
       WHERE user_id = $1
       RETURNING *`,
      [userId, nextName, nextEmail, nextRole]
    );

    await tx.query(
      `INSERT INTO public.sis_staff_profiles
        (school_id, user_id, moet_staff_code, department_name, qualification, digital_ai_cert_status, professional_standard_level)
       VALUES ($1, $2, $3, $4, $5, $6, 'GOOD')
       ON CONFLICT (user_id) DO UPDATE SET
         moet_staff_code = COALESCE(NULLIF($3, ''), public.sis_staff_profiles.moet_staff_code),
         department_name = COALESCE(NULLIF($4, ''), public.sis_staff_profiles.department_name),
         qualification = COALESCE(NULLIF($5, ''), public.sis_staff_profiles.qualification),
         digital_ai_cert_status = COALESCE(NULLIF($6, ''), public.sis_staff_profiles.digital_ai_cert_status)`,
      [
        actor.school_id,
        userId,
        params.moetStaffCode?.trim() || `GV-${userId.slice(-4).toUpperCase()}`,
        params.departmentName?.trim() || "Tổ Chuyên môn",
        params.qualification?.trim() || "Cử nhân Sư phạm",
        params.digitalAiCertStatus?.trim() || "COMPLETED_QD3439",
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STAFF_TEACHER_UPDATED",
      targetEntity: "iam_users",
      targetId: userId,
      beforeState: { fullName: cur.full_name, role: cur.primary_role },
      afterState: { fullName: nextName, email: nextEmail, role: nextRole },
      reason: "Cập nhật thông tin hồ sơ giáo viên / cán bộ trên danh bạ nhân sự SIS",
    });

    return updatedUser.rows[0];
  }

  async deleteStaffTeacher(tx: SqlClient, actor: AuthTokenPayload, userId: string) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Hiệu trưởng, Ban Giám hiệu hoặc Giáo vụ mới có quyền xóa / thôi công tác nhân sự.");
    }
    if (userId === actor.sub) {
      throw new Error("Không thể tự xóa tài khoản đang đăng nhập của chính bạn.");
    }
    const existing = await tx.query(`SELECT * FROM public.iam_users WHERE user_id = $1 LIMIT 1`, [userId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy hồ sơ nhân sự cần xóa.");
    }

    await Promise.all([
      tx.query(`UPDATE public.sis_teaching_assignments SET active = false WHERE teacher_id = $1`, [userId]),
      tx.query(`UPDATE public.sis_classes SET homeroom_teacher_id = NULL WHERE homeroom_teacher_id = $1`, [userId]),
      tx.query(`UPDATE public.iam_users SET status = 'INACTIVE' WHERE user_id = $1`, [userId]),
      wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode: "SIS_STAFF_TEACHER_REMOVED",
        targetEntity: "iam_users",
        targetId: userId,
        beforeState: { fullName: existing.rows[0].full_name, status: existing.rows[0].status },
        afterState: { status: "INACTIVE" },
        reason: "Thu hồi trạng thái công tác và đưa nhân sự khỏi danh sách hoạt động hiện hành",
      }),
    ]);

    return { removedUserId: userId };
  }

  async updateStudent(
    tx: SqlClient,
    actor: AuthTokenPayload,
    studentId: string,
    params: {
      moetStudentCode?: string;
      fullName?: string;
      dateOfBirth?: string;
      gender?: string;
      classId?: string;
      policyExemptionPct?: number;
      guardianName?: string;
      guardianRelationship?: string;
      guardianPhone?: string;
      guardianEmail?: string;
      fatherFullName?: string;
      fatherPhone?: string;
      fatherEmail?: string;
      fatherOccupation?: string;
      motherFullName?: string;
      motherPhone?: string;
      motherEmail?: string;
      motherOccupation?: string;
      familyAddress?: string;
    }
  ) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Ban Giám hiệu, Giáo vụ hoặc GVCN lớp đó mới có quyền chỉnh sửa hồ sơ gốc học sinh.");
    }
    const existing = await tx.query(`SELECT * FROM public.sis_students WHERE student_id = $1 LIMIT 1`, [studentId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy hồ sơ học sinh cần chỉnh sửa.");
    }
    const cur = existing.rows[0];
    await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.current_class_id, "chỉnh sửa hồ sơ học sinh");
    if (params.classId && params.classId !== cur.current_class_id) {
      await this.assertHomeroomTeacherOwnsClass(tx, actor, params.classId, "chuyển học sinh sang lớp khác");
    }
    const nextCode = params.moetStudentCode?.trim() || cur.moet_student_code;
    const nextName = params.fullName?.trim() || cur.full_name;
    const nextDob = params.dateOfBirth || cur.date_of_birth;
    const nextGender = params.gender || cur.gender;
    const nextClassId = params.classId || cur.current_class_id;
    const nextExemption =
      params.policyExemptionPct !== undefined
        ? Math.max(0, Math.min(100, Number(params.policyExemptionPct) || 0))
        : Number(cur.policy_exemption_pct || 0);

    const nextFatherName =
      params.fatherFullName !== undefined ? params.fatherFullName.trim() || null : cur.father_full_name;
    const nextFatherPhone =
      params.fatherPhone !== undefined ? params.fatherPhone.trim() || null : cur.father_phone;
    const nextFatherEmail =
      params.fatherEmail !== undefined ? params.fatherEmail.trim().toLowerCase() || null : cur.father_email;
    const nextFatherOcc =
      params.fatherOccupation !== undefined ? params.fatherOccupation.trim() || null : cur.father_occupation;

    const nextMotherName =
      params.motherFullName !== undefined ? params.motherFullName.trim() || null : cur.mother_full_name;
    const nextMotherPhone =
      params.motherPhone !== undefined ? params.motherPhone.trim() || null : cur.mother_phone;
    const nextMotherEmail =
      params.motherEmail !== undefined ? params.motherEmail.trim().toLowerCase() || null : cur.mother_email;
    const nextMotherOcc =
      params.motherOccupation !== undefined ? params.motherOccupation.trim() || null : cur.mother_occupation;
    const nextFamilyAddress =
      params.familyAddress !== undefined ? params.familyAddress.trim() || null : cur.family_address;

    const effectiveGuardianName = (params.guardianName || "").trim() || nextFatherName || nextMotherName || "";
    const effectiveGuardianRel =
      (params.guardianRelationship || "").trim() ||
      (nextFatherName ? "Bố đẻ" : nextMotherName ? "Mẹ đẻ" : "Phụ huynh");
    const effectiveGuardianPhone =
      (params.guardianPhone || "").trim() || nextFatherPhone || nextMotherPhone || "";
    const effectiveGuardianEmail =
      (params.guardianEmail || "").trim() || nextFatherEmail || nextMotherEmail || "";

    const [updated, guardianInfo] = await Promise.all([
      tx.query(
        `UPDATE public.sis_students
         SET moet_student_code = $2,
             full_name = $3,
             date_of_birth = $4,
             gender = $5,
             current_class_id = $6,
             policy_exemption_pct = $7,
             father_full_name = $8,
             father_phone = $9,
             father_email = $10,
             father_occupation = $11,
             mother_full_name = $12,
             mother_phone = $13,
             mother_email = $14,
             mother_occupation = $15,
             family_address = $16
         WHERE student_id = $1
         RETURNING *`,
        [
          studentId,
          nextCode,
          nextName,
          nextDob,
          nextGender,
          nextClassId,
          nextExemption,
          nextFatherName,
          nextFatherPhone,
          nextFatherEmail,
          nextFatherOcc,
          nextMotherName,
          nextMotherPhone,
          nextMotherEmail,
          nextMotherOcc,
          nextFamilyAddress,
        ]
      ),
      this.upsertStudentGuardianLink(tx, actor.school_id, studentId, {
        guardianName: effectiveGuardianName,
        guardianRelationship: effectiveGuardianRel,
        guardianPhone: effectiveGuardianPhone,
        guardianEmail: effectiveGuardianEmail,
      }),
      nextClassId && nextClassId !== cur.current_class_id
        ? tx.query(
            `UPDATE public.gb_score_entries SET class_id = $2 WHERE student_id = $1 AND lock_status = 'OPEN'`,
            [studentId, nextClassId]
          )
        : Promise.resolve(null),
      cur.user_id && nextName !== cur.full_name
        ? tx.query(`UPDATE public.iam_users SET full_name = $2 WHERE user_id = $1`, [cur.user_id, nextName])
        : Promise.resolve(null),
      wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode: "SIS_STUDENT_UPDATED",
        targetEntity: "sis_students",
        targetId: studentId,
        beforeState: { fullName: cur.full_name, classId: cur.current_class_id, exemption: cur.policy_exemption_pct },
        afterState: {
          fullName: nextName,
          classId: nextClassId,
          exemption: nextExemption,
          guardianName: effectiveGuardianName || undefined,
        },
        reason: "Cập nhật thông tin hồ sơ học sinh và phụ huynh trên nguồn dữ liệu gốc SIS",
      }),
    ]);

    if (nextClassId && nextClassId !== cur.current_class_id) {
      await this.ensureScoreEntriesForClass(tx, actor.school_id, nextClassId, studentId);
    }

    return { ...updated.rows[0], ...(guardianInfo || {}) };
  }

  async deleteStudent(tx: SqlClient, actor: AuthTokenPayload, studentId: string) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Admin, Ban Giám hiệu, Giáo vụ hoặc GVCN lớp đó mới có quyền xóa / chuyển trường hồ sơ học sinh.");
    }
    const existing = await tx.query(
      `SELECT s.*, c.class_name AS current_class_name, c.grade_level AS current_grade_level
       FROM public.sis_students s
       LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
       WHERE s.student_id = $1 LIMIT 1`,
      [studentId]
    );
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy hồ sơ học sinh cần xóa.");
    }
    const cur = existing.rows[0];
    await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.current_class_id, "xóa/chuyển trường học sinh");

    await tx.query(`UPDATE public.sis_guardian_links SET active = false WHERE student_id = $1`, [studentId]);
    await tx.query(
      `UPDATE public.sis_students
       SET lifecycle_status = 'TRANSFERRED_OUT',
           current_class_id = NULL,
           last_class_name = COALESCE($2, last_class_name),
           last_grade_level = COALESCE($3, last_grade_level)
       WHERE student_id = $1`,
      [studentId, cur.current_class_name || null, cur.current_grade_level ?? null]
    );
    if (cur.user_id) {
      await tx.query(`UPDATE public.iam_users SET status = 'INACTIVE' WHERE user_id = $1`, [cur.user_id]);
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STUDENT_ARCHIVED",
      targetEntity: "sis_students",
      targetId: studentId,
      beforeState: { fullName: existing.rows[0].full_name, lifecycleStatus: existing.rows[0].lifecycle_status },
      afterState: { lifecycleStatus: "TRANSFERRED_OUT" },
      reason: "Đưa hồ sơ học sinh khỏi danh sách đang theo học (bảo toàn lịch sử Học bạ & WORM)",
    });

    return { removedStudentId: studentId };
  }

  /**
   * M3.1 — Quản lý Lịch học & Thời khóa biểu tuần (Dành cho Giáo viên, Giáo vụ & Ban Giám hiệu)
   */
  private assertCanEditTimetable(actor: AuthTokenPayload) {
    const ALLOWED_TIMETABLE_ROLES = [
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "REGISTRAR",
      "HEAD_OF_DEPT",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
    ];
    if (!ALLOWED_TIMETABLE_ROLES.includes(actor.primary_role)) {
      throw new Error(
        "RBAC_DENIED (M3.1): Chỉ Admin, Ban Giám hiệu, Giáo vụ hoặc Giáo viên mới có quyền chỉnh sửa lịch học."
      );
    }
  }

  async createTimetableSlot(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      classId: string;
      dayOfWeek: number;
      periodNo: number;
      subjectCode: string;
      teacherId?: string;
      roomCode?: string;
      lessonNote?: string;
    }
  ) {
    this.assertCanEditTimetable(actor);

    const classId = (params.classId || "").trim();
    const dayOfWeek = Number(params.dayOfWeek);
    const periodNo = Number(params.periodNo);
    const subjectCode = (params.subjectCode || "").trim().toUpperCase();
    const teacherId = (params.teacherId || actor.sub).trim();
    const lessonNote = params.lessonNote !== undefined ? params.lessonNote.trim() || null : null;

    if (!classId || !subjectCode) {
      throw new Error("Vui lòng chọn đầy đủ Lớp học và Môn học cho tiết học.");
    }
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 2 || dayOfWeek > 7) {
      throw new Error("Thứ trong tuần phải từ Thứ Hai (2) đến Thứ Bảy (7).");
    }
    if (!Number.isInteger(periodNo) || periodNo < 1 || periodNo > 10) {
      throw new Error("Tiết học phải nằm trong khoảng từ Tiết 1 đến Tiết 10.");
    }

    const clsCheck = await tx.query<{ class_id: string; class_name: string; room_code: string | null }>(
      `SELECT class_id, class_name, room_code FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
      [classId]
    );
    if (!clsCheck.rows[0]) {
      throw new Error("Không tìm thấy lớp học cần xếp lịch.");
    }
    if (actor.primary_role === "HOMEROOM_TEACHER" && teacherId !== actor.sub) {
      await this.assertHomeroomTeacherOwnsClass(tx, actor, classId, "xếp thời khóa biểu");
    }
    const targetClass = clsCheck.rows[0];
    const roomCode = (params.roomCode || "").trim() || targetClass.room_code || "P.201-SMART";

    const teacherCheck = await tx.query<{ user_id: string; full_name: string }>(
      `SELECT user_id, full_name FROM public.iam_users WHERE user_id = $1 LIMIT 1`,
      [teacherId]
    );
    if (!teacherCheck.rows[0]) {
      throw new Error("Không tìm thấy giáo viên phụ trách tiết học.");
    }

    const classConflict = await tx.query<{ slot_id: string; subject_code: string }>(
      `SELECT slot_id, subject_code
       FROM public.sis_timetable_slots
       WHERE class_id = $1 AND day_of_week = $2 AND period_no = $3
       LIMIT 1`,
      [classId, dayOfWeek, periodNo]
    );
    if (classConflict.rows[0]) {
      throw new Error(
        `Lớp ${targetClass.class_name} đã có tiết học ở Thứ ${dayOfWeek} - Tiết ${periodNo}. Hãy bấm "Sửa" trên tiết học đó hoặc chọn tiết khác.`
      );
    }

    const teacherConflict = await tx.query<{ class_name: string }>(
      `SELECT c.class_name
       FROM public.sis_timetable_slots ts
       JOIN public.sis_classes c ON c.class_id = ts.class_id
       WHERE ts.teacher_id = $1 AND ts.day_of_week = $2 AND ts.period_no = $3 AND ts.class_id <> $4
       LIMIT 1`,
      [teacherId, dayOfWeek, periodNo, classId]
    );
    if (teacherConflict.rows[0]) {
      throw new Error(
        `Trùng lịch giảng dạy: Giáo viên ${teacherCheck.rows[0].full_name} đã có lịch dạy Lớp ${teacherConflict.rows[0].class_name} vào Thứ ${dayOfWeek} - Tiết ${periodNo}.`
      );
    }

    const inserted = await tx.query(
      `INSERT INTO public.sis_timetable_slots
        (school_id, class_id, day_of_week, period_no, subject_code, teacher_id, room_code, lesson_note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [actor.school_id, classId, dayOfWeek, periodNo, subjectCode, teacherId, roomCode, lessonNote]
    );
    const slot = inserted.rows[0];

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_TIMETABLE_SLOT_CREATED",
      targetEntity: "sis_timetable_slots",
      targetId: slot.slot_id,
      afterState: {
        className: targetClass.class_name,
        dayOfWeek,
        periodNo,
        subjectCode,
        teacherName: teacherCheck.rows[0].full_name,
        roomCode,
        lessonNote,
      },
      reason: `Thêm tiết học mới trên Thời khóa biểu Lớp ${targetClass.class_name} (Thứ ${dayOfWeek} - Tiết ${periodNo})`,
    });

    return {
      ...slot,
      class_name: targetClass.class_name,
      teacher_name: teacherCheck.rows[0].full_name,
    };
  }

  async updateTimetableSlot(
    tx: SqlClient,
    actor: AuthTokenPayload,
    slotId: string,
    params: {
      classId?: string;
      dayOfWeek?: number;
      periodNo?: number;
      subjectCode?: string;
      teacherId?: string;
      roomCode?: string;
      lessonNote?: string | null;
    }
  ) {
    this.assertCanEditTimetable(actor);

    const existingRes = await tx.query(
      `SELECT ts.*, c.class_name, u.full_name AS teacher_name
       FROM public.sis_timetable_slots ts
       JOIN public.sis_classes c ON c.class_id = ts.class_id
       JOIN public.iam_users u ON u.user_id = ts.teacher_id
       WHERE ts.slot_id = $1
       LIMIT 1`,
      [slotId]
    );
    const cur = existingRes.rows[0];
    if (!cur) {
      throw new Error("Không tìm thấy tiết học trong thời khóa biểu để cập nhật.");
    }
    if (actor.primary_role === "HOMEROOM_TEACHER" && cur.teacher_id !== actor.sub) {
      await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.class_id, "sửa thời khóa biểu");
    }

    const nextClassId = params.classId?.trim() || cur.class_id;
    const nextDay = params.dayOfWeek !== undefined ? Number(params.dayOfWeek) : Number(cur.day_of_week);
    const nextPeriod = params.periodNo !== undefined ? Number(params.periodNo) : Number(cur.period_no);
    const nextSubject = params.subjectCode?.trim().toUpperCase() || cur.subject_code;
    const nextTeacherId = params.teacherId?.trim() || cur.teacher_id;
    const nextRoom = params.roomCode?.trim() || cur.room_code;
    const nextNote =
      params.lessonNote !== undefined ? (params.lessonNote ? params.lessonNote.trim() : null) : cur.lesson_note;

    if (!Number.isInteger(nextDay) || nextDay < 2 || nextDay > 7) {
      throw new Error("Thứ trong tuần phải từ Thứ Hai (2) đến Thứ Bảy (7).");
    }
    if (!Number.isInteger(nextPeriod) || nextPeriod < 1 || nextPeriod > 10) {
      throw new Error("Tiết học phải nằm trong khoảng từ Tiết 1 đến Tiết 10.");
    }

    const clsCheck = await tx.query<{ class_id: string; class_name: string }>(
      `SELECT class_id, class_name FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
      [nextClassId]
    );
    if (!clsCheck.rows[0]) {
      throw new Error("Không tìm thấy lớp học được chọn.");
    }

    const teacherCheck = await tx.query<{ user_id: string; full_name: string }>(
      `SELECT user_id, full_name FROM public.iam_users WHERE user_id = $1 LIMIT 1`,
      [nextTeacherId]
    );
    if (!teacherCheck.rows[0]) {
      throw new Error("Không tìm thấy giáo viên phụ trách được chọn.");
    }

    const classConflict = await tx.query<{ slot_id: string }>(
      `SELECT slot_id
       FROM public.sis_timetable_slots
       WHERE class_id = $1 AND day_of_week = $2 AND period_no = $3 AND slot_id <> $4
       LIMIT 1`,
      [nextClassId, nextDay, nextPeriod, slotId]
    );
    if (classConflict.rows[0]) {
      throw new Error(
        `Lớp ${clsCheck.rows[0].class_name} đã có tiết học khác tại Thứ ${nextDay} - Tiết ${nextPeriod}.`
      );
    }

    const teacherConflict = await tx.query<{ class_name: string }>(
      `SELECT c.class_name
       FROM public.sis_timetable_slots ts
       JOIN public.sis_classes c ON c.class_id = ts.class_id
       WHERE ts.teacher_id = $1 AND ts.day_of_week = $2 AND ts.period_no = $3 AND ts.slot_id <> $4
       LIMIT 1`,
      [nextTeacherId, nextDay, nextPeriod, slotId]
    );
    if (teacherConflict.rows[0]) {
      throw new Error(
        `Trùng lịch giảng dạy: Giáo viên ${teacherCheck.rows[0].full_name} đã dạy Lớp ${teacherConflict.rows[0].class_name} vào Thứ ${nextDay} - Tiết ${nextPeriod}.`
      );
    }

    const updated = await tx.query(
      `UPDATE public.sis_timetable_slots
       SET class_id = $2,
           day_of_week = $3,
           period_no = $4,
           subject_code = $5,
           teacher_id = $6,
           room_code = $7,
           lesson_note = $8
       WHERE slot_id = $1
       RETURNING *`,
      [slotId, nextClassId, nextDay, nextPeriod, nextSubject, nextTeacherId, nextRoom, nextNote]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_TIMETABLE_SLOT_UPDATED",
      targetEntity: "sis_timetable_slots",
      targetId: slotId,
      beforeState: {
        className: cur.class_name,
        dayOfWeek: cur.day_of_week,
        periodNo: cur.period_no,
        subjectCode: cur.subject_code,
        roomCode: cur.room_code,
        lessonNote: cur.lesson_note,
      },
      afterState: {
        className: clsCheck.rows[0].class_name,
        dayOfWeek: nextDay,
        periodNo: nextPeriod,
        subjectCode: nextSubject,
        teacherName: teacherCheck.rows[0].full_name,
        roomCode: nextRoom,
        lessonNote: nextNote,
      },
      reason: `Chỉnh sửa lịch học Lớp ${clsCheck.rows[0].class_name} (Thứ ${nextDay} - Tiết ${nextPeriod})`,
    });

    return {
      ...updated.rows[0],
      class_name: clsCheck.rows[0].class_name,
      teacher_name: teacherCheck.rows[0].full_name,
    };
  }

  async deleteTimetableSlot(tx: SqlClient, actor: AuthTokenPayload, slotId: string) {
    this.assertCanEditTimetable(actor);

    const existing = await tx.query(
      `SELECT ts.*, c.class_name
       FROM public.sis_timetable_slots ts
       JOIN public.sis_classes c ON c.class_id = ts.class_id
       WHERE ts.slot_id = $1
       LIMIT 1`,
      [slotId]
    );
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy tiết học cần xóa trong thời khóa biểu.");
    }
    const cur = existing.rows[0];
    if (actor.primary_role === "HOMEROOM_TEACHER" && cur.teacher_id !== actor.sub) {
      await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.class_id, "xóa tiết thời khóa biểu");
    }

    await tx.query(`DELETE FROM public.sis_timetable_slots WHERE slot_id = $1`, [slotId]);

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_TIMETABLE_SLOT_DELETED",
      targetEntity: "sis_timetable_slots",
      targetId: slotId,
      beforeState: {
        className: cur.class_name,
        dayOfWeek: cur.day_of_week,
        periodNo: cur.period_no,
        subjectCode: cur.subject_code,
      },
      reason: `Xóa tiết học khỏi Thời khóa biểu Lớp ${cur.class_name} (Thứ ${cur.day_of_week} - Tiết ${cur.period_no})`,
    });

    return { removedSlotId: slotId };
  }

  private assertCanManageClassAssets(actor: AuthTokenPayload) {
    const allowed = [
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "REGISTRAR",
      "ASSET_MANAGER",
      "SCHOOL_ADMIN",
      "HOMEROOM_TEACHER",
      "HEAD_OF_DEPT",
      "SUBJECT_TEACHER",
    ];
    if (!allowed.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.1/M3.4): Vai trò hiện tại không có quyền quản lý tài sản phòng học.");
    }
  }

  private normalizeClassAssetCounts(params: {
    quantity?: number;
    goodQuantity?: number;
    maintenanceQuantity?: number;
    brokenQuantity?: number;
    conditionStatus?: string;
  }) {
    const validStatuses = ["GOOD", "MAINTENANCE_NEEDED", "BROKEN"];
    const total = Math.max(1, Math.min(500, Math.round(Number(params.quantity ?? 1) || 1)));
    let maint = Math.max(0, Math.min(total, Math.round(Number(params.maintenanceQuantity ?? 0) || 0)));
    let broken = Math.max(0, Math.min(total - maint, Math.round(Number(params.brokenQuantity ?? 0) || 0)));
    let good =
      params.goodQuantity !== undefined
        ? Math.max(0, Math.min(total, Math.round(Number(params.goodQuantity) || 0)))
        : Math.max(0, total - maint - broken);

    if (good + maint + broken !== total) {
      good = Math.max(0, total - maint - broken);
    }

    let status =
      params.conditionStatus && validStatuses.includes(params.conditionStatus)
        ? params.conditionStatus
        : broken > 0
          ? "BROKEN"
          : maint > 0
            ? "MAINTENANCE_NEEDED"
            : "GOOD";

    if (status === "GOOD" && (maint > 0 || broken > 0) && params.maintenanceQuantity === undefined && params.brokenQuantity === undefined) {
      good = total;
      maint = 0;
      broken = 0;
    } else if (status === "MAINTENANCE_NEEDED" && maint === 0 && broken === 0) {
      maint = 1;
      good = Math.max(0, total - 1);
    } else if (status === "BROKEN" && broken === 0) {
      broken = 1;
      good = Math.max(0, total - maint - 1);
    }

    return {
      quantity: total,
      goodQuantity: good,
      maintenanceQuantity: maint,
      brokenQuantity: broken,
      conditionStatus: status,
    };
  }

  async createClassAsset(
    tx: SqlClient,
    actor: AuthTokenPayload,
    classId: string,
    params: {
      assetName: string;
      assetCategory?: string;
      assetCode?: string;
      unit?: string;
      quantity?: number;
      goodQuantity?: number;
      maintenanceQuantity?: number;
      brokenQuantity?: number;
      conditionStatus?: string;
      note?: string;
    }
  ) {
    this.assertCanManageClassAssets(actor);
    const name = String(params.assetName || "").trim();
    if (!name) throw new Error("Vui lòng nhập tên tài sản lớp học (VD: Tivi 65 inch, Quạt trần, Bộ bàn ghế...).");

    const clsRes = await tx.query<{ class_id: string; class_name: string }>(
      `SELECT class_id, class_name FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
      [classId]
    );
    const cls = clsRes.rows[0];
    if (!cls) throw new Error("Không tìm thấy lớp học cần thêm tài sản.");
    await this.assertHomeroomTeacherOwnsClass(tx, actor, cls.class_id, "thêm tài sản lớp học");

    const validCategories = ["TV_DISPLAY", "FAN_AC", "DESK_CHAIR", "BOARD_PROJECTOR", "LIGHTING_ELECTRICAL", "OTHER"];
    const category =
      params.assetCategory && validCategories.includes(params.assetCategory) ? params.assetCategory : "OTHER";
    const unit = String(params.unit || "Chiếc").trim().slice(0, 24) || "Chiếc";
    const counts = this.normalizeClassAssetCounts(params);
    const code =
      String(params.assetCode || "").trim().slice(0, 48) ||
      `TS-${cls.class_name.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const note = params.note ? String(params.note).trim() || null : null;

    const inserted = await tx.query(
      `INSERT INTO public.sis_class_assets
        (school_id, class_id, asset_code, asset_name, asset_category, unit,
         quantity, good_quantity, maintenance_quantity, broken_quantity, condition_status, note, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
       RETURNING *`,
      [
        actor.school_id,
        classId,
        code,
        name,
        category,
        unit,
        counts.quantity,
        counts.goodQuantity,
        counts.maintenanceQuantity,
        counts.brokenQuantity,
        counts.conditionStatus,
        note,
        actor.sub,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "CLASS_ASSET_CREATED",
      targetEntity: "sis_class_assets",
      targetId: inserted.rows[0].asset_item_id,
      afterState: { className: cls.class_name, assetName: name, quantity: counts.quantity, status: counts.conditionStatus },
      reason: `Thêm tài sản lớp ${cls.class_name}: ${name} (${counts.quantity} ${unit})`,
    });

    return {
      ...inserted.rows[0],
      class_name: cls.class_name,
      updated_by_name: actor.full_name,
    };
  }

  async updateClassAsset(
    tx: SqlClient,
    actor: AuthTokenPayload,
    assetItemId: string,
    params: {
      assetName?: string;
      assetCategory?: string;
      assetCode?: string;
      unit?: string;
      quantity?: number;
      goodQuantity?: number;
      maintenanceQuantity?: number;
      brokenQuantity?: number;
      conditionStatus?: string;
      note?: string;
    }
  ) {
    this.assertCanManageClassAssets(actor);

    const existing = await tx.query(
      `SELECT ca.*, c.class_name
       FROM public.sis_class_assets ca
       JOIN public.sis_classes c ON c.class_id = ca.class_id
       WHERE ca.asset_item_id = $1 LIMIT 1`,
      [assetItemId]
    );
    const cur = existing.rows[0];
    if (!cur) throw new Error("Không tìm thấy tài sản lớp học cần cập nhật.");
    await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.class_id, "cập nhật tài sản lớp học");

    const validCategories = ["TV_DISPLAY", "FAN_AC", "DESK_CHAIR", "BOARD_PROJECTOR", "LIGHTING_ELECTRICAL", "OTHER"];
    const nextName = params.assetName !== undefined ? String(params.assetName).trim() || cur.asset_name : cur.asset_name;
    const nextCategory =
      params.assetCategory && validCategories.includes(params.assetCategory) ? params.assetCategory : cur.asset_category;
    const nextCode = params.assetCode !== undefined ? String(params.assetCode).trim().slice(0, 48) || cur.asset_code : cur.asset_code;
    const nextUnit = params.unit !== undefined ? String(params.unit).trim().slice(0, 24) || cur.unit : cur.unit;
    const nextNote = params.note !== undefined ? String(params.note).trim() || null : cur.note;

    const counts = this.normalizeClassAssetCounts({
      quantity: params.quantity ?? cur.quantity,
      goodQuantity: params.goodQuantity,
      maintenanceQuantity: params.maintenanceQuantity ?? (params.conditionStatus === "GOOD" ? 0 : cur.maintenance_quantity),
      brokenQuantity: params.brokenQuantity ?? (params.conditionStatus === "GOOD" ? 0 : cur.broken_quantity),
      conditionStatus: params.conditionStatus ?? cur.condition_status,
    });

    const updated = await tx.query(
      `UPDATE public.sis_class_assets
       SET asset_code = $2,
           asset_name = $3,
           asset_category = $4,
           unit = $5,
           quantity = $6,
           good_quantity = $7,
           maintenance_quantity = $8,
           broken_quantity = $9,
           condition_status = $10,
           note = $11,
           updated_by = $12,
           updated_at = now()
       WHERE asset_item_id = $1
       RETURNING *`,
      [
        assetItemId,
        nextCode,
        nextName,
        nextCategory,
        nextUnit,
        counts.quantity,
        counts.goodQuantity,
        counts.maintenanceQuantity,
        counts.brokenQuantity,
        counts.conditionStatus,
        nextNote,
        actor.sub,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "CLASS_ASSET_UPDATED",
      targetEntity: "sis_class_assets",
      targetId: assetItemId,
      beforeState: { quantity: cur.quantity, status: cur.condition_status },
      afterState: { quantity: counts.quantity, status: counts.conditionStatus, note: nextNote },
      reason: `Cập nhật tài sản lớp ${cur.class_name}: ${nextName}`,
    });

    return {
      ...updated.rows[0],
      class_name: cur.class_name,
      updated_by_name: actor.full_name,
    };
  }

  async deleteClassAsset(tx: SqlClient, actor: AuthTokenPayload, assetItemId: string) {
    this.assertCanManageClassAssets(actor);

    const existing = await tx.query(
      `SELECT ca.*, c.class_name
       FROM public.sis_class_assets ca
       JOIN public.sis_classes c ON c.class_id = ca.class_id
       WHERE ca.asset_item_id = $1 LIMIT 1`,
      [assetItemId]
    );
    const cur = existing.rows[0];
    if (!cur) throw new Error("Không tìm thấy tài sản lớp học cần xóa.");
    await this.assertHomeroomTeacherOwnsClass(tx, actor, cur.class_id, "xóa tài sản lớp học");

    await tx.query(`DELETE FROM public.sis_class_assets WHERE asset_item_id = $1`, [assetItemId]);

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "CLASS_ASSET_DELETED",
      targetEntity: "sis_class_assets",
      targetId: assetItemId,
      beforeState: { className: cur.class_name, assetName: cur.asset_name, quantity: cur.quantity },
      reason: `Xóa tài sản lớp ${cur.class_name}: ${cur.asset_name}`,
    });

    return { removedAssetItemId: assetItemId };
  }

  /**
   * Danh sách các trường đang dùng hệ thống THS-SIMS kèm danh mục lớp (chỉ metadata cơ bản, không lộ PII)
   * phục vụ nghiệp vụ Chuyển trường cùng hệ thống.
   */
  async listSystemSchoolsAndClasses(actor: AuthTokenPayload) {
    this.assertCanManageStudentLifecycle(actor, "tra cứu trường đích chuyển học sinh");
    return withSystemBypass(async (tx) => {
      const [schoolsRes, classesRes] = await Promise.all([
        tx.query<{
          school_id: string;
          moet_school_code: string;
          school_name: string;
          school_level: string;
        }>(
          `SELECT school_id, moet_school_code, school_name, school_level
           FROM public.schools
           ORDER BY school_name ASC`
        ),
        tx.query<{
          class_id: string;
          school_id: string;
          class_name: string;
          grade_level: number;
          room_code: string | null;
        }>(
          `SELECT class_id, school_id, class_name, grade_level, room_code
           FROM public.sis_classes
           ORDER BY grade_level ASC, class_name ASC`
        ),
      ]);

      const classesBySchool = new Map<string, any[]>();
      for (const c of classesRes.rows) {
        const arr = classesBySchool.get(c.school_id) || [];
        arr.push(c);
        classesBySchool.set(c.school_id, arr);
      }

      return {
        currentSchoolId: actor.school_id,
        schools: schoolsRes.rows.map((s) => ({
          ...s,
          isCurrentSchool: s.school_id === actor.school_id,
          terminalGradeLevel: this.getTerminalGradeLevel(s.school_level),
          classes: classesBySchool.get(s.school_id) || [],
        })),
      };
    });
  }

  /**
   * Helper: khởi tạo khung Sổ điểm môn học trống cho học sinh tại lớp mới (Zero Re-entry)
   */
  private async ensureScoreEntriesForClass(
    tx: SqlClient,
    schoolId: string,
    classId: string,
    studentId: string
  ) {
    const yearRes = await tx.query<{ academic_year_id: string }>(
      `SELECT academic_year_id
       FROM public.sis_academic_years
       WHERE school_id = $1 AND is_current = true
       LIMIT 1`,
      [schoolId]
    );
    const yearId = yearRes.rows[0]?.academic_year_id;
    if (!yearId) return;

    const subjects = await tx.query<{ subject_code: string }>(
      `SELECT DISTINCT subject_code
       FROM public.sis_teaching_assignments
       WHERE school_id = $1 AND class_id = $2 AND active = true`,
      [schoolId, classId]
    );
    for (const sub of subjects.rows) {
      await tx.query(
        `INSERT INTO public.gb_score_entries (school_id, academic_year_id, semester, class_id, student_id, subject_code)
         VALUES ($1, $2, 1, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [schoolId, yearId, classId, studentId, sub.subject_code]
      );
    }
  }

  /**
   * Nghiệp vụ 1: Chuyển lớp nội bộ / Chuyển trường cùng hệ thống THS-SIMS / Chuyển trường ngoài hệ thống (coi như nghỉ học)
   */
  async transferStudent(
    actor: AuthTokenPayload,
    studentId: string,
    params: {
      mode: "INTERNAL_CLASS" | "SYSTEM_SCHOOL" | "EXTERNAL_SCHOOL_DROPOUT";
      targetClassId?: string;
      targetSchoolId?: string;
      externalSchoolName?: string;
      decisionNo?: string;
      effectiveDate?: string;
      reason?: string;
    }
  ) {
    this.assertCanManageStudentLifecycle(actor, "chuyển lớp / chuyển trường học sinh");
    const mode = params.mode;
    if (!["INTERNAL_CLASS", "SYSTEM_SCHOOL", "EXTERNAL_SCHOOL_DROPOUT"].includes(mode)) {
      throw new Error("Hình thức chuyển học sinh không hợp lệ.");
    }

    const reason = (params.reason || "").trim() || null;
    const decisionNo = (params.decisionNo || "").trim() || null;
    const effectiveDate = (params.effectiveDate || "").trim() || new Date().toISOString().slice(0, 10);

    return withSystemBypass(async (tx) => {
      const stuRes = await tx.query(
        `SELECT s.*, c.class_name AS current_class_name, c.grade_level AS current_grade_level,
                c.homeroom_teacher_id AS current_homeroom_teacher_id,
                sc.school_name AS current_school_name, sc.school_level AS current_school_level
         FROM public.sis_students s
         JOIN public.schools sc ON sc.school_id = s.school_id
         LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
         WHERE s.student_id = $1 AND s.school_id = $2
         LIMIT 1`,
        [studentId, actor.school_id]
      );
      const stu = stuRes.rows[0];
      if (!stu) {
        throw new Error("Không tìm thấy hồ sơ học sinh thuộc trường hiện tại.");
      }
      if (stu.lifecycle_status !== "ACTIVE") {
        throw new Error("Chỉ có thể thực hiện chuyển lớp / chuyển trường cho học sinh đang theo học (ACTIVE).");
      }
      if (actor.primary_role === "HOMEROOM_TEACHER" && stu.current_homeroom_teacher_id !== actor.sub) {
        throw new Error(
          `ABAC_DENIED (M3.1): Giáo viên chủ nhiệm chỉ được thao tác chuyển học sinh thuộc lớp mình chủ nhiệm (lớp ${stu.current_class_name || "hiện tại"}).`
        );
      }

      const yearRes = await tx.query<{ year_name: string }>(
        `SELECT year_name FROM public.sis_academic_years WHERE school_id = $1 AND is_current = true LIMIT 1`,
        [actor.school_id]
      );
      const currentYearName = yearRes.rows[0]?.year_name || "2025-2026";

      // === TRƯỜNG HỢP 1A: CHUYỂN LỚP NỘI BỘ TRONG CÙNG TRƯỜNG ===
      if (mode === "INTERNAL_CLASS") {
        const targetClassId = (params.targetClassId || "").trim();
        if (!targetClassId) {
          throw new Error("Vui lòng chọn lớp mới cần chuyển đến.");
        }
        if (targetClassId === stu.current_class_id) {
          throw new Error("Lớp chuyển đến đang trùng với lớp hiện tại của học sinh.");
        }

        const targetClsRes = await tx.query<{
          class_id: string;
          school_id: string;
          class_name: string;
          grade_level: number;
        }>(
          `SELECT class_id, school_id, class_name, grade_level
           FROM public.sis_classes
           WHERE class_id = $1 AND school_id = $2
           LIMIT 1`,
          [targetClassId, actor.school_id]
        );
        const targetCls = targetClsRes.rows[0];
        if (!targetCls) {
          throw new Error("Không tìm thấy lớp chuyển đến trong trường hiện tại.");
        }

        await tx.query(
          `UPDATE public.sis_students
           SET current_class_id = $2,
               last_class_name = $3,
               last_grade_level = $4,
               lifecycle_note = COALESCE($5, lifecycle_note)
           WHERE student_id = $1`,
          [studentId, targetCls.class_id, stu.current_class_name, stu.current_grade_level, reason]
        );

        await tx.query(
          `UPDATE public.gb_score_entries
           SET class_id = $2
           WHERE school_id = $1 AND student_id = $3 AND lock_status = 'OPEN'`,
          [actor.school_id, targetCls.class_id, studentId]
        );
        await this.ensureScoreEntriesForClass(tx, actor.school_id, targetCls.class_id, studentId);

        const moveRes = await tx.query(
          `INSERT INTO public.sis_student_movements
            (school_id, student_id, student_name, moet_student_code, movement_type,
             from_school_id, to_school_id, from_school_name, to_school_name,
             from_class_id, to_class_id, from_class_name, to_class_name,
             from_grade_level, to_grade_level, decision_no, academic_year_name,
             reason, performed_by, performed_by_name, effective_date)
           VALUES ($1, $2, $3, $4, 'TRANSFER_CLASS',
                   $1, $1, $5, $5,
                   $6, $7, $8, $9,
                   $10, $11, $12, $13,
                   $14, $15, $16, $17::date)
           RETURNING *`,
          [
            actor.school_id,
            studentId,
            stu.full_name,
            stu.moet_student_code,
            stu.current_school_name,
            stu.current_class_id,
            targetCls.class_id,
            stu.current_class_name,
            targetCls.class_name,
            stu.current_grade_level,
            targetCls.grade_level,
            decisionNo,
            currentYearName,
            reason || `Chuyển lớp nội bộ từ ${stu.current_class_name || "—"} sang ${targetCls.class_name}`,
            actor.sub,
            actor.full_name,
            effectiveDate,
          ]
        );

        await wormAuditService.append(tx, {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "SIS_STUDENT_TRANSFERRED_CLASS",
          targetEntity: "sis_students",
          targetId: studentId,
          beforeState: { classId: stu.current_class_id, className: stu.current_class_name },
          afterState: { classId: targetCls.class_id, className: targetCls.class_name, decisionNo },
          reason: reason || `Chuyển học sinh ${stu.full_name} sang lớp ${targetCls.class_name}`,
        });

        return {
          mode,
          studentId,
          studentName: stu.full_name,
          fromClassName: stu.current_class_name,
          toClassName: targetCls.class_name,
          movement: moveRes.rows[0],
          message: `Đã chuyển học sinh ${stu.full_name} từ lớp ${stu.current_class_name || "—"} sang lớp ${targetCls.class_name}.`,
        };
      }

      // === TRƯỜNG HỢP 1B: CHUYỂN TRƯỜNG TRONG CÙNG HỆ THỐNG THS-SIMS ===
      if (mode === "SYSTEM_SCHOOL") {
        const targetSchoolId = (params.targetSchoolId || "").trim();
        const targetClassId = (params.targetClassId || "").trim();
        if (!targetSchoolId || !targetClassId) {
          throw new Error("Vui lòng chọn đầy đủ Trường đích trong hệ thống và Lớp chuyển đến.");
        }
        if (targetSchoolId === actor.school_id) {
          throw new Error("Trường đích trùng với trường hiện tại — vui lòng chọn chế độ Chuyển lớp nội bộ.");
        }

        const targetRes = await tx.query<{
          school_id: string;
          school_name: string;
          moet_school_code: string;
          class_id: string;
          class_name: string;
          grade_level: number;
        }>(
          `SELECT sc.school_id, sc.school_name, sc.moet_school_code,
                  c.class_id, c.class_name, c.grade_level
           FROM public.schools sc
           JOIN public.sis_classes c ON c.school_id = sc.school_id
           WHERE sc.school_id = $1 AND c.class_id = $2
           LIMIT 1`,
          [targetSchoolId, targetClassId]
        );
        const target = targetRes.rows[0];
        if (!target) {
          throw new Error("Không tìm thấy trường đích hoặc lớp đích hợp lệ trong hệ thống THS-SIMS.");
        }

        // Chuyển hồ sơ học sinh sang trường & lớp mới trong cùng hệ thống
        await tx.query(
          `UPDATE public.sis_students
           SET school_id = $2,
               current_class_id = $3,
               lifecycle_status = 'ACTIVE',
               last_class_name = $4,
               last_grade_level = $5,
               external_destination_school = NULL,
               lifecycle_note = $6
           WHERE student_id = $1`,
          [
            studentId,
            target.school_id,
            target.class_id,
            stu.current_class_name,
            stu.current_grade_level,
            reason || `Chuyển trường cùng hệ thống từ ${stu.current_school_name} (${stu.current_class_name || "—"})`,
          ]
        );

        // Chuyển tài khoản học sinh (nếu có) sang trường mới để đăng nhập tiếp bình thường
        if (stu.user_id) {
          await tx.query(
            `UPDATE public.iam_users
             SET school_id = $2, status = 'ACTIVE'
             WHERE user_id = $1`,
            [stu.user_id, target.school_id]
          );
          await tx.query(
            `UPDATE public.authz_role_bindings
             SET school_id = $2
             WHERE user_id = $1`,
            [stu.user_id, target.school_id]
          );
        }

        // Xử lý liên kết phụ huynh: nếu phụ huynh chỉ có 1 con duy nhất là học sinh này -> chuyển cùng sang trường mới;
        // nếu phụ huynh còn con khác ở trường cũ -> ngắt liên kết ở trường cũ để tránh ảnh hưởng con còn lại.
        const guardianLinksRes = await tx.query<{
          link_id: string;
          guardian_user_id: string;
          other_children_count: number;
        }>(
          `SELECT gl.link_id, gl.guardian_user_id,
                  (SELECT count(*)::int FROM public.sis_guardian_links gl2
                   WHERE gl2.guardian_user_id = gl.guardian_user_id
                     AND gl2.student_id <> $1
                     AND gl2.active = true) AS other_children_count
           FROM public.sis_guardian_links gl
           WHERE gl.student_id = $1 AND gl.active = true`,
          [studentId]
        );

        for (const gl of guardianLinksRes.rows) {
          if (Number(gl.other_children_count) === 0) {
            await tx.query(`UPDATE public.iam_users SET school_id = $2 WHERE user_id = $1`, [
              gl.guardian_user_id,
              target.school_id,
            ]);
            await tx.query(`UPDATE public.authz_role_bindings SET school_id = $2 WHERE user_id = $1`, [
              gl.guardian_user_id,
              target.school_id,
            ]);
            await tx.query(`UPDATE public.sis_guardian_links SET school_id = $2 WHERE link_id = $1`, [
              gl.link_id,
              target.school_id,
            ]);
          } else {
            await tx.query(`UPDATE public.sis_guardian_links SET active = false WHERE link_id = $1`, [gl.link_id]);
          }
        }

        // Khởi tạo khung sổ điểm lớp mới ở trường đích
        await this.ensureScoreEntriesForClass(tx, target.school_id, target.class_id, studentId);

        // Ghi nhận nhật ký biến động ở CẢ trường đi (OUT) và trường đến (IN)
        const moveOutRes = await tx.query(
          `INSERT INTO public.sis_student_movements
            (school_id, student_id, student_name, moet_student_code, movement_type,
             from_school_id, to_school_id, from_school_name, to_school_name,
             from_class_id, to_class_id, from_class_name, to_class_name,
             from_grade_level, to_grade_level, decision_no, academic_year_name,
             reason, performed_by, performed_by_name, effective_date)
           VALUES ($1, $2, $3, $4, 'TRANSFER_SCHOOL_OUT_SYSTEM',
                   $1, $5, $6, $7,
                   $8, $9, $10, $11,
                   $12, $13, $14, $15,
                   $16, $17, $18, $19::date)
           RETURNING *`,
          [
            actor.school_id,
            studentId,
            stu.full_name,
            stu.moet_student_code,
            target.school_id,
            stu.current_school_name,
            target.school_name,
            stu.current_class_id,
            target.class_id,
            stu.current_class_name,
            target.class_name,
            stu.current_grade_level,
            target.grade_level,
            decisionNo,
            currentYearName,
            reason || `Chuyển trực tiếp hồ sơ sang ${target.school_name} — Lớp ${target.class_name} (cùng hệ thống THS-SIMS)`,
            actor.sub,
            actor.full_name,
            effectiveDate,
          ]
        );

        await tx.query(
          `INSERT INTO public.sis_student_movements
            (school_id, student_id, student_name, moet_student_code, movement_type,
             from_school_id, to_school_id, from_school_name, to_school_name,
             from_class_id, to_class_id, from_class_name, to_class_name,
             from_grade_level, to_grade_level, decision_no, academic_year_name,
             reason, performed_by, performed_by_name, effective_date)
           VALUES ($1, $2, $3, $4, 'TRANSFER_SCHOOL_IN_SYSTEM',
                   $5, $1, $6, $7,
                   $8, $9, $10, $11,
                   $12, $13, $14, $15,
                   $16, $17, $18, $19::date)`,
          [
            target.school_id,
            studentId,
            stu.full_name,
            stu.moet_student_code,
            actor.school_id,
            stu.current_school_name,
            target.school_name,
            stu.current_class_id,
            target.class_id,
            stu.current_class_name,
            target.class_name,
            stu.current_grade_level,
            target.grade_level,
            decisionNo,
            currentYearName,
            reason || `Tiếp nhận chuyển trường cùng hệ thống từ ${stu.current_school_name} (${stu.current_class_name || "—"})`,
            actor.sub,
            actor.full_name,
            effectiveDate,
          ]
        );

        await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
          schoolId: actor.school_id,
          eventType: "StudentTransferredSystemSchoolEvent",
          idempotencyKey: `IDEMP-XFER-SYS-${studentId}-${Date.now()}`,
          partitionKey: studentId,
          targetConnector: "MOET_CSDL",
          payload: {
            studentId,
            moetCode: stu.moet_student_code,
            fromSchoolId: actor.school_id,
            toSchoolId: target.school_id,
            toClassId: target.class_id,
            decisionNo,
          },
        });

        await wormAuditService.append(tx, {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "SIS_STUDENT_TRANSFERRED_SYSTEM_SCHOOL",
          targetEntity: "sis_students",
          targetId: studentId,
          beforeState: { schoolId: actor.school_id, className: stu.current_class_name },
          afterState: { schoolId: target.school_id, schoolName: target.school_name, className: target.class_name },
          reason: `Chuyển hồ sơ học sinh ${stu.full_name} sang ${target.school_name} — Lớp ${target.class_name} (cùng hệ thống)`,
        });

        return {
          mode,
          studentId,
          studentName: stu.full_name,
          targetSchoolId: target.school_id,
          targetSchoolName: target.school_name,
          targetClassName: target.class_name,
          movement: moveOutRes.rows[0],
          message: `Đã chuyển thẳng hồ sơ học sinh ${stu.full_name} sang ${target.school_name} (Lớp ${target.class_name}) trong cùng hệ thống THS-SIMS.`,
        };
      }

      // === TRƯỜNG HỢP 1C: CHUYỂN SANG TRƯỜNG NGOÀI HỆ THỐNG -> COI NHƯ NGHỈ HỌC ===
      const externalSchoolName = (params.externalSchoolName || "").trim() || "Trường ngoài hệ thống THS-SIMS";

      await tx.query(
        `UPDATE public.sis_students
         SET lifecycle_status = 'DROPPED_OUT',
             current_class_id = NULL,
             last_class_name = $2,
             last_grade_level = $3,
             external_destination_school = $4,
             lifecycle_note = $5
         WHERE student_id = $1`,
        [
          studentId,
          stu.current_class_name,
          stu.current_grade_level,
          externalSchoolName,
          reason || `Chuyển sang trường ngoài hệ thống (${externalSchoolName}) — tính là nghỉ học tại trường`,
        ]
      );

      await tx.query(`UPDATE public.sis_guardian_links SET active = false WHERE student_id = $1`, [studentId]);
      if (stu.user_id) {
        await tx.query(`UPDATE public.iam_users SET status = 'INACTIVE' WHERE user_id = $1`, [stu.user_id]);
      }

      const moveExtRes = await tx.query(
        `INSERT INTO public.sis_student_movements
          (school_id, student_id, student_name, moet_student_code, movement_type,
           from_school_id, from_school_name, from_class_id, from_class_name, from_grade_level,
           external_school_name, decision_no, academic_year_name,
           reason, performed_by, performed_by_name, effective_date)
         VALUES ($1, $2, $3, $4, 'TRANSFER_SCHOOL_EXTERNAL_DROPOUT',
                 $1, $5, $6, $7, $8,
                 $9, $10, $11,
                 $12, $13, $14, $15::date)
         RETURNING *`,
        [
          actor.school_id,
          studentId,
          stu.full_name,
          stu.moet_student_code,
          stu.current_school_name,
          stu.current_class_id,
          stu.current_class_name,
          stu.current_grade_level,
          externalSchoolName,
          decisionNo,
          currentYearName,
          reason || `Trường mới (${externalSchoolName}) không dùng hệ thống THS-SIMS -> cập nhật trạng thái Nghỉ học / Lưu trữ hồ sơ`,
          actor.sub,
          actor.full_name,
          effectiveDate,
        ]
      );

      await wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode: "SIS_STUDENT_EXTERNAL_TRANSFER_DROPOUT",
        targetEntity: "sis_students",
        targetId: studentId,
        beforeState: { lifecycleStatus: stu.lifecycle_status, className: stu.current_class_name },
        afterState: { lifecycleStatus: "DROPPED_OUT", externalSchoolName, decisionNo },
        reason: `Chuyển ra trường ngoài hệ thống (${externalSchoolName}) -> đánh dấu Nghỉ học, bảo toàn Học bạ số`,
      });

      return {
        mode,
        studentId,
        studentName: stu.full_name,
        externalSchoolName,
        lifecycleStatus: "DROPPED_OUT",
        movement: moveExtRes.rows[0],
        message: `Đã cập nhật học sinh ${stu.full_name} sang trạng thái Nghỉ học (chuyển tới "${externalSchoolName}" ngoài hệ thống). Hồ sơ Học bạ vẫn được bảo toàn.`,
      };
    });
  }

  /**
   * Nghiệp vụ 2: Lên lớp khi hoàn thành năm học (VD: học hết lớp 10 -> lên lớp 11)
   * Hỗ trợ 1 học sinh hoặc hàng loạt nhiều học sinh / cả lớp; chọn lớp khối trên có sẵn hoặc tự động tạo lớp mới.
   */
  async promoteStudents(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      studentIds: string[];
      targetClassId?: string;
      autoCreateClassName?: string;
      targetRoomCode?: string;
      academicYearName?: string;
      decisionNo?: string;
      effectiveDate?: string;
      reason?: string;
    }
  ) {
    this.assertCanManageStudentLifecycle(actor, "xét lên lớp cho học sinh");
    const studentIds = Array.from(new Set((params.studentIds || []).map((id) => String(id).trim()).filter(Boolean)));
    if (studentIds.length === 0) {
      throw new Error("Vui lòng chọn ít nhất 1 học sinh để xét lên lớp.");
    }

    const schoolRes = await tx.query<{ school_id: string; school_name: string; school_level: string }>(
      `SELECT school_id, school_name, school_level FROM public.schools WHERE school_id = $1 LIMIT 1`,
      [actor.school_id]
    );
    const school = schoolRes.rows[0];
    const terminalGrade = this.getTerminalGradeLevel(school?.school_level);

    const studentsRes = await tx.query(
      `SELECT s.*, c.class_name AS current_class_name, c.grade_level AS current_grade_level,
              c.homeroom_teacher_id AS current_homeroom_teacher_id, c.academic_year_id
       FROM public.sis_students s
       LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
       WHERE s.student_id = ANY($1::uuid[]) AND s.lifecycle_status = 'ACTIVE'`,
      [studentIds]
    );
    if (studentsRes.rows.length === 0) {
      throw new Error("Không tìm thấy học sinh đang theo học nào hợp lệ để lên lớp.");
    }

    for (const s of studentsRes.rows) {
      if (actor.primary_role === "HOMEROOM_TEACHER" && s.current_homeroom_teacher_id !== actor.sub) {
        throw new Error(
          `ABAC_DENIED (M3.1): Giáo viên chủ nhiệm chỉ được xét lên lớp cho học sinh thuộc lớp mình chủ nhiệm.`
        );
      }
      const grade = Number(s.current_grade_level || 0);
      if (grade >= terminalGrade) {
        throw new Error(
          `Học sinh ${s.full_name} (Lớp ${s.current_class_name}) đang ở khối cuối cấp (Khối ${terminalGrade}). Vui lòng dùng chức năng "Xét tốt nghiệp cuối cấp" thay vì lên lớp!`
        );
      }
    }

    const sourceGrade = Number(studentsRes.rows[0].current_grade_level || 10);
    const nextGrade = sourceGrade + 1;
    let targetClass: { class_id: string; class_name: string; grade_level: number } | null = null;

    if (params.targetClassId && params.targetClassId.trim()) {
      const clsRes = await tx.query<{ class_id: string; class_name: string; grade_level: number }>(
        `SELECT class_id, class_name, grade_level FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
        [params.targetClassId.trim()]
      );
      if (!clsRes.rows[0]) {
        throw new Error("Không tìm thấy lớp khối trên được chọn.");
      }
      if (Number(clsRes.rows[0].grade_level) <= sourceGrade) {
        throw new Error(
          `Lớp đích ${clsRes.rows[0].class_name} (Khối ${clsRes.rows[0].grade_level}) phải ở khối cao hơn khối hiện tại (Khối ${sourceGrade}).`
        );
      }
      targetClass = clsRes.rows[0];
    } else if (params.autoCreateClassName && params.autoCreateClassName.trim()) {
      const newClassName = params.autoCreateClassName.trim();
      const existingByName = await tx.query<{ class_id: string; class_name: string; grade_level: number }>(
        `SELECT class_id, class_name, grade_level
         FROM public.sis_classes
         WHERE lower(class_name) = lower($1)
         LIMIT 1`,
        [newClassName]
      );
      if (existingByName.rows[0]) {
        targetClass = existingByName.rows[0];
      } else {
        const yrRes = await tx.query<{ academic_year_id: string }>(
          `SELECT academic_year_id FROM public.sis_academic_years WHERE is_current = true LIMIT 1`
        );
        const academicYearId = yrRes.rows[0]?.academic_year_id || studentsRes.rows[0].academic_year_id;
        const createdCls = await tx.query<{ class_id: string; class_name: string; grade_level: number }>(
          `INSERT INTO public.sis_classes (school_id, academic_year_id, class_name, grade_level, room_code)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING class_id, class_name, grade_level`,
          [
            actor.school_id,
            academicYearId,
            newClassName,
            nextGrade,
            (params.targetRoomCode || "").trim() || `P.${nextGrade}01`,
          ]
        );
        targetClass = createdCls.rows[0];
      }
    } else {
      throw new Error("Vui lòng chọn lớp khối trên có sẵn hoặc nhập tên lớp mới cần tạo để lên lớp.");
    }

    const decisionNo = (params.decisionNo || "").trim() || null;
    const effectiveDate = (params.effectiveDate || "").trim() || new Date().toISOString().slice(0, 10);
    const academicYearName = (params.academicYearName || "").trim() || "2026-2027";
    const reason = (params.reason || "").trim() || `Hoàn thành Khối ${sourceGrade} — Xét lên Lớp ${targetClass.class_name} (Khối ${targetClass.grade_level})`;

    for (const s of studentsRes.rows) {
      await tx.query(
        `UPDATE public.sis_students
         SET current_class_id = $2,
             last_class_name = $3,
             last_grade_level = $4,
             lifecycle_note = $5
         WHERE student_id = $1`,
        [s.student_id, targetClass.class_id, s.current_class_name, s.current_grade_level, reason]
      );

      await tx.query(
        `UPDATE public.gb_score_entries SET class_id = $2 WHERE student_id = $1 AND lock_status = 'OPEN'`,
        [s.student_id, targetClass.class_id]
      );
      await this.ensureScoreEntriesForClass(tx, actor.school_id, targetClass.class_id, s.student_id);

      await tx.query(
        `INSERT INTO public.sis_student_movements
          (school_id, student_id, student_name, moet_student_code, movement_type,
           from_school_id, to_school_id, from_school_name, to_school_name,
           from_class_id, to_class_id, from_class_name, to_class_name,
           from_grade_level, to_grade_level, decision_no, academic_year_name,
           reason, performed_by, performed_by_name, effective_date)
         VALUES ($1, $2, $3, $4, 'PROMOTE_GRADE',
                 $1, $1, $5, $5,
                 $6, $7, $8, $9,
                 $10, $11, $12, $13,
                 $14, $15, $16, $17::date)`,
        [
          actor.school_id,
          s.student_id,
          s.full_name,
          s.moet_student_code,
          school?.school_name || null,
          s.current_class_id,
          targetClass.class_id,
          s.current_class_name,
          targetClass.class_name,
          s.current_grade_level,
          targetClass.grade_level,
          decisionNo,
          academicYearName,
          reason,
          actor.sub,
          actor.full_name,
          effectiveDate,
        ]
      );
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STUDENTS_PROMOTED_GRADE",
      targetEntity: "sis_classes",
      targetId: targetClass.class_id,
      afterState: {
        promotedCount: studentsRes.rows.length,
        fromGrade: sourceGrade,
        toClassName: targetClass.class_name,
        toGrade: targetClass.grade_level,
        academicYearName,
        decisionNo,
      },
      reason,
    });

    return {
      promotedCount: studentsRes.rows.length,
      targetClass,
      academicYearName,
      message: `Đã xét lên lớp thành công cho ${studentsRes.rows.length} học sinh sang Lớp ${targetClass.class_name} (Khối ${targetClass.grade_level} · năm học ${academicYearName}).`,
    };
  }

  /**
   * Nghiệp vụ 3: Xét tốt nghiệp cho học sinh cuối cấp (Khối 5 Tiểu học / Khối 9 THCS / Khối 12 THPT)
   * Hỗ trợ 1 học sinh hoặc hàng loạt cả lớp cuối cấp; lưu Sổ Cựu học sinh & bảo toàn 100% Học bạ số.
   */
  async graduateStudents(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      studentIds: string[];
      graduationYear?: string;
      graduationRank?: string;
      decisionNo?: string;
      effectiveDate?: string;
      note?: string;
      allowNonTerminalOverride?: boolean;
    }
  ) {
    this.assertCanManageStudentLifecycle(actor, "xét tốt nghiệp cuối cấp");
    const studentIds = Array.from(new Set((params.studentIds || []).map((id) => String(id).trim()).filter(Boolean)));
    if (studentIds.length === 0) {
      throw new Error("Vui lòng chọn ít nhất 1 học sinh cuối cấp để xét tốt nghiệp.");
    }

    const schoolRes = await tx.query<{ school_id: string; school_name: string; school_level: string }>(
      `SELECT school_id, school_name, school_level FROM public.schools WHERE school_id = $1 LIMIT 1`,
      [actor.school_id]
    );
    const school = schoolRes.rows[0];
    const terminalGrade = this.getTerminalGradeLevel(school?.school_level);

    const studentsRes = await tx.query(
      `SELECT s.*, c.class_name AS current_class_name, c.grade_level AS current_grade_level,
              c.homeroom_teacher_id AS current_homeroom_teacher_id
       FROM public.sis_students s
       LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
       WHERE s.student_id = ANY($1::uuid[]) AND s.lifecycle_status = 'ACTIVE'`,
      [studentIds]
    );
    if (studentsRes.rows.length === 0) {
      throw new Error("Không tìm thấy học sinh đang theo học nào hợp lệ để xét tốt nghiệp.");
    }

    const canOverride =
      Boolean(params.allowNonTerminalOverride) && ["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.primary_role);

    for (const s of studentsRes.rows) {
      if (actor.primary_role === "HOMEROOM_TEACHER" && s.current_homeroom_teacher_id !== actor.sub) {
        throw new Error(
          `ABAC_DENIED (M3.1): Giáo viên chủ nhiệm chỉ được xét tốt nghiệp cho học sinh thuộc lớp mình chủ nhiệm.`
        );
      }
      const grade = Number(s.current_grade_level || 0);
      if (grade < terminalGrade && !canOverride) {
        throw new Error(
          `Học sinh ${s.full_name} (Lớp ${s.current_class_name} · Khối ${grade}) chưa phải khối cuối cấp (Khối ${terminalGrade}). Vui lòng dùng chức năng "Lên lớp năm học mới"!`
        );
      }
    }

    const graduationYear = (params.graduationYear || "").trim() || "2025-2026";
    const validRanks = ["EXCELLENT", "GOOD", "FAIR", "AVERAGE", "PASS"];
    const graduationRank = validRanks.includes(String(params.graduationRank || "").toUpperCase())
      ? String(params.graduationRank).toUpperCase()
      : "GOOD";
    const decisionNo = (params.decisionNo || "").trim() || `QĐ-TN/${graduationYear.slice(0, 4)}`;
    const effectiveDate = (params.effectiveDate || "").trim() || new Date().toISOString().slice(0, 10);
    const note =
      (params.note || "").trim() ||
      `Công nhận tốt nghiệp cuối cấp (Khối ${terminalGrade}) niên khóa ${graduationYear}`;

    for (const s of studentsRes.rows) {
      await tx.query(
        `UPDATE public.sis_students
         SET lifecycle_status = 'GRADUATED',
             current_class_id = NULL,
             graduation_year = $2,
             graduation_rank = $3,
             graduation_decision_no = $4,
             graduated_at = now(),
             last_class_name = $5,
             last_grade_level = $6,
             lifecycle_note = $7
         WHERE student_id = $1`,
        [
          s.student_id,
          graduationYear,
          graduationRank,
          decisionNo,
          s.current_class_name,
          s.current_grade_level,
          note,
        ]
      );

      await tx.query(`UPDATE public.sis_guardian_links SET active = false WHERE student_id = $1`, [s.student_id]);
      if (s.user_id) {
        await tx.query(`UPDATE public.iam_users SET status = 'INACTIVE' WHERE user_id = $1`, [s.user_id]);
      }

      await tx.query(
        `INSERT INTO public.sis_student_movements
          (school_id, student_id, student_name, moet_student_code, movement_type,
           from_school_id, from_school_name, from_class_id, from_class_name, from_grade_level,
           decision_no, graduation_rank, academic_year_name,
           reason, performed_by, performed_by_name, effective_date)
         VALUES ($1, $2, $3, $4, 'GRADUATE',
                 $1, $5, $6, $7, $8,
                 $9, $10, $11,
                 $12, $13, $14, $15::date)`,
        [
          actor.school_id,
          s.student_id,
          s.full_name,
          s.moet_student_code,
          school?.school_name || null,
          s.current_class_id,
          s.current_class_name,
          s.current_grade_level,
          decisionNo,
          graduationRank,
          graduationYear,
          note,
          actor.sub,
          actor.full_name,
          effectiveDate,
        ]
      );
    }

    await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
      schoolId: actor.school_id,
      eventType: "StudentsGraduatedEvent",
      idempotencyKey: `IDEMP-GRAD-${actor.school_id}-${Date.now()}`,
      partitionKey: actor.school_id,
      targetConnector: "MOET_CSDL",
      payload: {
        graduatedCount: studentsRes.rows.length,
        graduationYear,
        graduationRank,
        decisionNo,
        studentIds: studentsRes.rows.map((s) => s.student_id),
      },
    });

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STUDENTS_GRADUATED",
      targetEntity: "sis_students",
      targetId: studentsRes.rows[0].student_id,
      afterState: {
        graduatedCount: studentsRes.rows.length,
        graduationYear,
        graduationRank,
        decisionNo,
      },
      reason: note,
    });

    return {
      graduatedCount: studentsRes.rows.length,
      graduationYear,
      graduationRank,
      decisionNo,
      message: `Đã công nhận tốt nghiệp cuối cấp cho ${studentsRes.rows.length} học sinh (Năm ${graduationYear} · QĐ ${decisionNo}) và chuyển vào Sổ Cựu học sinh.`,
    };
  }

  /**
   * Khôi phục học sinh đã nghỉ học / chuyển ra ngoài / tốt nghiệp quay lại lớp học (dành cho Admin / Hiệu trưởng / Giáo vụ)
   */
  async restoreStudent(
    tx: SqlClient,
    actor: AuthTokenPayload,
    studentId: string,
    params: { targetClassId: string; reason?: string }
  ) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.1): Chỉ Admin, Ban Giám hiệu hoặc Giáo vụ mới có quyền khôi phục học sinh quay lại học.");
    }
    const targetClassId = (params.targetClassId || "").trim();
    if (!targetClassId) {
      throw new Error("Vui lòng chọn lớp tiếp nhận lại học sinh.");
    }

    const [stuRes, clsRes, schoolRes] = await Promise.all([
      tx.query(`SELECT * FROM public.sis_students WHERE student_id = $1 LIMIT 1`, [studentId]),
      tx.query(`SELECT class_id, class_name, grade_level FROM public.sis_classes WHERE class_id = $1 LIMIT 1`, [
        targetClassId,
      ]),
      tx.query<{ school_name: string }>(`SELECT school_name FROM public.schools WHERE school_id = $1 LIMIT 1`, [
        actor.school_id,
      ]),
    ]);
    const stu = stuRes.rows[0];
    const cls = clsRes.rows[0];
    if (!stu) throw new Error("Không tìm thấy hồ sơ học sinh cần khôi phục.");
    if (!cls) throw new Error("Không tìm thấy lớp tiếp nhận.");

    const reason = (params.reason || "").trim() || `Khôi phục hồ sơ học sinh quay lại học tại Lớp ${cls.class_name}`;

    await tx.query(
      `UPDATE public.sis_students
       SET lifecycle_status = 'ACTIVE',
           current_class_id = $2,
           external_destination_school = NULL,
           lifecycle_note = $3
       WHERE student_id = $1`,
      [studentId, cls.class_id, reason]
    );
    if (stu.user_id) {
      await tx.query(`UPDATE public.iam_users SET status = 'ACTIVE' WHERE user_id = $1`, [stu.user_id]);
    }
    await tx.query(`UPDATE public.sis_guardian_links SET active = true WHERE student_id = $1`, [studentId]);
    await this.ensureScoreEntriesForClass(tx, actor.school_id, cls.class_id, studentId);

    await tx.query(
      `INSERT INTO public.sis_student_movements
        (school_id, student_id, student_name, moet_student_code, movement_type,
         to_school_id, to_school_name, to_class_id, to_class_name, to_grade_level,
         reason, performed_by, performed_by_name, effective_date)
       VALUES ($1, $2, $3, $4, 'RESTORE_ACTIVE',
               $1, $5, $6, $7, $8,
               $9, $10, $11, CURRENT_DATE)`,
      [
        actor.school_id,
        studentId,
        stu.full_name,
        stu.moet_student_code,
        schoolRes.rows[0]?.school_name || null,
        cls.class_id,
        cls.class_name,
        cls.grade_level,
        reason,
        actor.sub,
        actor.full_name,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SIS_STUDENT_RESTORED_ACTIVE",
      targetEntity: "sis_students",
      targetId: studentId,
      beforeState: { lifecycleStatus: stu.lifecycle_status },
      afterState: { lifecycleStatus: "ACTIVE", className: cls.class_name },
      reason,
    });

    return {
      studentId,
      className: cls.class_name,
      message: `Đã khôi phục học sinh ${stu.full_name} quay lại theo học tại Lớp ${cls.class_name}.`,
    };
  }
}

export const coreSisService = new CoreSisService();
