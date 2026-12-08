import crypto from "node:crypto";
import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { outboxAndExternalConnectorsService } from "../layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";
import { kmsCryptoService } from "../layer7-security-compliance/m7_1_kms_crypto.service.js";
import { fileQuarantineService } from "../layer7-security-compliance/m7_4_file_quarantine_av.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const MATERIAL_AUTHOR_ROLES = [
  "SUBJECT_TEACHER",
  "HOMEROOM_TEACHER",
  "HEAD_OF_DEPT",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
];

const PEDAGOGICAL_STEPS = ["KHOI_DONG", "KIEN_THUC_MOI", "LUYEN_TAP", "VAN_DUNG"] as const;
const HOMEWORK_GRADEBOOK_COLS = ["tx1", "tx2", "tx3", "tx4"] as const;

const SUBJECT_LABELS: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
};

/**
 * Module M4.1 — Quản lý Học tập Kết hợp (LMS — Blended / Hybrid Learning: Giao - Nộp - Chấm bài tập theo Rubric)
 * Module M4.2 — Kho Học liệu Số & Quy trình Thẩm định 2 Cấp (LCMS & CDN)
 */
export class LmsAndLcmsService {
  async getEducationWorkspace(tx: SqlClient, actor: AuthTokenPayload) {
    const isLearnerOrParent = actor.primary_role === "STUDENT" || actor.primary_role === "PARENT";

    const materialsPromise = isLearnerOrParent
      ? tx.query(
          `SELECT m.*, u.full_name AS author_name
           FROM public.lcms_materials m
           JOIN public.iam_users u ON u.user_id = m.author_id
           WHERE m.review_status = 'PUBLISHED_APPROVED'
           ORDER BY m.created_at DESC`
        )
      : tx.query(
          `SELECT m.*, u.full_name AS author_name
           FROM public.lcms_materials m
           JOIN public.iam_users u ON u.user_id = m.author_id
           ORDER BY m.created_at DESC`
        );

    const sectionsPromise =
      actor.primary_role === "STUDENT"
        ? tx.query(
            `SELECT ls.*, c.class_name, c.grade_level, u.full_name AS teacher_name
             FROM public.lms_course_sections ls
             JOIN public.sis_classes c ON c.class_id = ls.class_id
             JOIN public.iam_users u ON u.user_id = ls.teacher_id
             WHERE ls.class_id IN (
               SELECT s.current_class_id FROM public.sis_students s
               WHERE s.user_id = $1 AND s.current_class_id IS NOT NULL
             )
             ORDER BY ls.section_title`,
            [actor.sub]
          )
        : tx.query(
            `SELECT ls.*, c.class_name, c.grade_level, u.full_name AS teacher_name
             FROM public.lms_course_sections ls
             JOIN public.sis_classes c ON c.class_id = ls.class_id
             JOIN public.iam_users u ON u.user_id = ls.teacher_id
             ORDER BY ls.section_title`
          );

    const assignmentsPromise =
      actor.primary_role === "STUDENT"
        ? tx.query(
            `SELECT a.assignment_id, a.school_id, a.section_id, a.material_id, a.title,
                    a.pedagogical_step, a.rubric_criteria, a.problem_statement,
                    a.teacher_attachment_name, a.teacher_attachment_mime, a.teacher_attachment_size,
                    (a.teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment,
                    a.due_at, a.is_homework_active,
                    ls.section_title, ls.subject_code, ls.class_id, ls.teacher_id,
                    c.class_name, u.full_name AS teacher_name, m.title AS material_title
             FROM public.lms_assignments a
             JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
             JOIN public.sis_classes c ON c.class_id = ls.class_id
             JOIN public.iam_users u ON u.user_id = ls.teacher_id
             LEFT JOIN public.lcms_materials m ON m.material_id = a.material_id
             WHERE ls.class_id IN (
               SELECT s.current_class_id FROM public.sis_students s
               WHERE s.user_id = $1 AND s.current_class_id IS NOT NULL
             )
             ORDER BY a.is_homework_active DESC, a.due_at ASC`,
            [actor.sub]
          )
        : tx.query(
            `SELECT a.assignment_id, a.school_id, a.section_id, a.material_id, a.title,
                    a.pedagogical_step, a.rubric_criteria, a.problem_statement,
                    a.teacher_attachment_name, a.teacher_attachment_mime, a.teacher_attachment_size,
                    (a.teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment,
                    a.due_at, a.is_homework_active,
                    ls.section_title, ls.subject_code, ls.class_id, ls.teacher_id,
                    c.class_name, u.full_name AS teacher_name, m.title AS material_title,
                    (SELECT count(*)::int FROM public.lms_submissions sub WHERE sub.assignment_id = a.assignment_id) AS submission_count,
                    (SELECT count(*)::int FROM public.sis_students st WHERE st.current_class_id = ls.class_id AND st.lifecycle_status = 'ACTIVE') AS class_student_count
             FROM public.lms_assignments a
             JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
             JOIN public.sis_classes c ON c.class_id = ls.class_id
             JOIN public.iam_users u ON u.user_id = ls.teacher_id
             LEFT JOIN public.lcms_materials m ON m.material_id = a.material_id
             ORDER BY a.is_homework_active DESC, a.due_at ASC`
          );

    const submissionsPromise =
      actor.primary_role === "STUDENT"
        ? tx.query(
            `SELECT sub.*, s.full_name AS student_name, s.moet_student_code,
                    a.title AS assignment_title, ls.class_id, ls.subject_code, c.class_name
             FROM public.lms_submissions sub
             JOIN public.sis_students s ON s.student_id = sub.student_id
             JOIN public.lms_assignments a ON a.assignment_id = sub.assignment_id
             JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
             JOIN public.sis_classes c ON c.class_id = ls.class_id
             WHERE s.user_id = $1
             ORDER BY sub.submitted_at DESC`,
            [actor.sub]
          )
        : actor.primary_role === "PARENT"
          ? tx.query(
              `SELECT sub.*, s.full_name AS student_name, s.moet_student_code,
                      a.title AS assignment_title, ls.class_id, ls.subject_code, c.class_name
               FROM public.sis_guardian_links gl
               JOIN public.lms_submissions sub ON sub.student_id = gl.student_id
               JOIN public.sis_students s ON s.student_id = sub.student_id
               JOIN public.lms_assignments a ON a.assignment_id = sub.assignment_id
               JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
               JOIN public.sis_classes c ON c.class_id = ls.class_id
               WHERE gl.guardian_user_id = $1 AND gl.active = true
               ORDER BY sub.submitted_at DESC`,
              [actor.sub]
            )
          : tx.query(
              `SELECT sub.*, s.full_name AS student_name, s.moet_student_code,
                      a.title AS assignment_title, ls.class_id, ls.subject_code, ls.teacher_id, c.class_name
               FROM public.lms_submissions sub
               JOIN public.sis_students s ON s.student_id = sub.student_id
               JOIN public.lms_assignments a ON a.assignment_id = sub.assignment_id
               JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
               JOIN public.sis_classes c ON c.class_id = ls.class_id
               ORDER BY (sub.rubric_score IS NULL) DESC, sub.submitted_at DESC`
            );

    const [materials, sections, assignments, submissions] = await Promise.all([
      materialsPromise,
      sectionsPromise,
      assignmentsPromise,
      submissionsPromise,
    ]);

    const enrichedMaterials = materials.rows.map((m: any) => ({
      ...m,
      signedPlaybackUrl:
        m.virus_scan_status === "CLEAN"
          ? kmsCryptoService.signShortLivedUrl(actor.school_id, m.object_storage_key, actor.sub, 900)
          : null,
    }));

    return {
      materials: enrichedMaterials,
      courseSections: sections.rows,
      assignments: assignments.rows,
      submissions: submissions.rows,
    };
  }

  async getHomeworkAttachment(tx: SqlClient, actor: AuthTokenPayload, assignmentId: string) {
    const res = await tx.query<{
      assignment_id: string;
      teacher_attachment_name: string | null;
      teacher_attachment_mime: string | null;
      teacher_attachment_size: number | null;
      teacher_attachment_data_url: string | null;
      class_id: string;
    }>(
      `SELECT a.assignment_id, a.teacher_attachment_name, a.teacher_attachment_mime,
              a.teacher_attachment_size, a.teacher_attachment_data_url, ls.class_id
       FROM public.lms_assignments a
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE a.assignment_id = $1
       LIMIT 1`,
      [assignmentId]
    );
    const row = res.rows[0];
    if (!row) throw new Error("Không tìm thấy bài tập yêu cầu.");

    if (actor.primary_role === "STUDENT") {
      const stu = await tx.query<{ current_class_id: string | null }>(
        `SELECT current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      );
      if (stu.rows[0]?.current_class_id !== row.class_id) {
        throw new Error("ABAC_DENIED (M4.1): Em chỉ được tải tệp đề bài của lớp mình theo học.");
      }
    }

    return {
      assignmentId: row.assignment_id,
      attachmentName: row.teacher_attachment_name,
      attachmentMime: row.teacher_attachment_mime,
      attachmentSize: row.teacher_attachment_size,
      attachmentDataUrl: row.teacher_attachment_data_url,
    };
  }

  /**
   * M4.1 (F4.1.3) — Giáo viên giao bài tập mới cho lớp-môn (tự động đồng bộ Course Section từ SIS nếu chưa có)
   */
  async createHomeworkAssignment(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      classId: string;
      subjectCode: string;
      title: string;
      pedagogicalStep?: "KHOI_DONG" | "KIEN_THUC_MOI" | "LUYEN_TAP" | "VAN_DUNG";
      rubricCriteria: string;
      problemStatement?: string | null;
      teacherAttachmentName?: string | null;
      teacherAttachmentMime?: string | null;
      teacherAttachmentSize?: number | null;
      teacherAttachmentDataUrl?: string | null;
      headerHexSample?: string;
      dueAt?: string;
      materialId?: string | null;
    }
  ) {
    await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
      tx,
      actor,
      "ASSIGN_HOMEWORK",
      "lms_assignments",
      `${params.classId}:${params.subjectCode}`
    );

    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.1): Chỉ Giáo viên và Ban Giám hiệu mới có quyền giao bài tập học tập!");
    }

    const title = String(params.title || "").trim();
    const rubricCriteria = String(params.rubricCriteria || "").trim();
    const subjectCode = String(params.subjectCode || "TOAN").trim();
    const step = params.pedagogicalStep || "LUYEN_TAP";

    if (!params.classId) throw new Error("Vui lòng chọn lớp học nhận bài tập.");
    if (!title) throw new Error("Vui lòng nhập tiêu đề bài tập cần giao.");
    if (!rubricCriteria) throw new Error("Vui lòng nhập tiêu chí đánh giá (Rubric) cho bài tập.");
    if (!PEDAGOGICAL_STEPS.includes(step)) {
      throw new Error("Bước hoạt động sư phạm không hợp lệ.");
    }

    const clsRes = await tx.query<{
      class_id: string;
      class_name: string;
      academic_year_id: string;
      homeroom_teacher_id: string | null;
    }>(`SELECT class_id, class_name, academic_year_id, homeroom_teacher_id FROM public.sis_classes WHERE class_id = $1`, [
      params.classId,
    ]);
    const cls = clsRes.rows[0];
    if (!cls) throw new Error("Không tìm thấy lớp học trong hệ thống SIS.");

    const isExecutive = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role);
    if (!isExecutive) {
      const existingAssignCount = await tx.query<{ c: number }>(
        `SELECT count(*)::int AS c FROM public.sis_teaching_assignments WHERE class_id = $1 AND subject_code = $2 AND active = true`,
        [params.classId, subjectCode]
      );
      const isHomeroomFallback =
        actor.primary_role === "HOMEROOM_TEACHER" &&
        cls.homeroom_teacher_id === actor.sub &&
        Number(existingAssignCount.rows[0]?.c ?? 0) === 0;

      if (isHomeroomFallback) {
        await tx.query(
          `INSERT INTO public.sis_teaching_assignments (school_id, academic_year_id, class_id, subject_code, teacher_id, semester)
           VALUES ($1, $2, $3, $4, $5, 1)
           ON CONFLICT DO NOTHING`,
          [actor.school_id, cls.academic_year_id, params.classId, subjectCode, actor.sub]
        );
      } else {
        await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, params.classId, subjectCode);
      }
    }

    let validMaterialId: string | null = null;
    if (params.materialId && String(params.materialId).trim() !== "") {
      const matCheck = await tx.query<{ material_id: string; virus_scan_status: string }>(
        `SELECT material_id, virus_scan_status FROM public.lcms_materials WHERE material_id = $1`,
        [params.materialId]
      );
      if (!matCheck.rows[0]) throw new Error("Không tìm thấy học liệu đính kèm trong Kho LCMS.");
      if (matCheck.rows[0].virus_scan_status !== "CLEAN") {
        throw new Error("Chỉ được đính kèm học liệu đã qua quét an toàn mã độc (CLEAN).");
      }
      validMaterialId = matCheck.rows[0].material_id;
    }

    // Tự động đồng bộ / khởi tạo học phần LMS (Zero Re-entry từ phân công chuyên môn M3.1)
    const assignedTeacherRes = await tx.query<{ teacher_id: string }>(
      `SELECT teacher_id FROM public.sis_teaching_assignments
       WHERE class_id = $1 AND subject_code = $2 AND active = true LIMIT 1`,
      [params.classId, subjectCode]
    );
    const sectionTeacherId = assignedTeacherRes.rows[0]?.teacher_id || actor.sub;
    const sectionTitle = `${SUBJECT_LABELS[subjectCode] || subjectCode} ${cls.class_name} — Học tập kết hợp`;

    const secRes = await tx.query<{ section_id: string }>(
      `INSERT INTO public.lms_course_sections (school_id, class_id, subject_code, teacher_id, section_title)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (class_id, subject_code)
       DO UPDATE SET section_title = COALESCE(public.lms_course_sections.section_title, EXCLUDED.section_title)
       RETURNING section_id`,
      [actor.school_id, params.classId, subjectCode, sectionTeacherId, sectionTitle]
    );
    const sectionId = secRes.rows[0].section_id;

    let dueIso: string;
    if (params.dueAt && !Number.isNaN(Date.parse(params.dueAt))) {
      dueIso = new Date(params.dueAt).toISOString();
    } else {
      dueIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    }

    const problemStatement = params.problemStatement ? String(params.problemStatement).trim() || null : null;
    const attachName = params.teacherAttachmentName ? String(params.teacherAttachmentName).trim() || null : null;
    const attachMime = attachName
      ? String(params.teacherAttachmentMime || "application/octet-stream").slice(0, 120)
      : null;
    const attachSize = attachName && Number(params.teacherAttachmentSize) > 0 ? Number(params.teacherAttachmentSize) : null;
    const attachDataUrl =
      attachName && params.teacherAttachmentDataUrl && String(params.teacherAttachmentDataUrl).startsWith("data:")
        ? String(params.teacherAttachmentDataUrl)
        : null;

    if (attachName) {
      const scan = await fileQuarantineService.inspectAndQuarantineUpload(tx, {
        schoolId: actor.school_id,
        uploadedBy: actor.sub,
        filename: attachName,
        declaredMime: attachMime || "application/octet-stream",
        headerHexSample: params.headerHexSample,
        sizeBytes: attachSize || 64_000,
      });
      if (scan.scan_status === "MALWARE_BLOCKED") {
        throw new Error(`SECURITY_QUARANTINE_BLOCKED (M7.4): ${scan.threat_reason}`);
      }
    }

    const inserted = await tx.query(
      `INSERT INTO public.lms_assignments
        (school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
         problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size, teacher_attachment_data_url,
         due_at, is_homework_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, true)
       RETURNING assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
                 problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size,
                 (teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment, due_at, is_homework_active`,
      [
        actor.school_id,
        sectionId,
        validMaterialId,
        title,
        step,
        rubricCriteria,
        problemStatement,
        attachName,
        attachMime,
        attachSize,
        attachDataUrl,
        dueIso,
      ]
    );
    const assignment = inserted.rows[0];

    await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
      schoolId: actor.school_id,
      eventType: "HomeworkAssignedEvent",
      idempotencyKey: `IDEMP-HW-${assignment.assignment_id}`,
      partitionKey: params.classId,
      targetConnector: "INTERNAL_BUS",
      payload: {
        assignmentId: assignment.assignment_id,
        classId: params.classId,
        subjectCode,
        dueAt: dueIso,
      },
    });

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "LMS_HOMEWORK_ASSIGNED",
      targetEntity: "lms_assignments",
      targetId: assignment.assignment_id,
      afterState: { title, className: cls.class_name, subjectCode, pedagogicalStep: step, dueAt: dueIso },
      reason: `Giáo viên giao nhiệm vụ học tập LMS (${step}) cho lớp ${cls.class_name}`,
    });

    return assignment;
  }

  /**
   * M4.1 — Đóng / Mở lại thời hạn nhận bài nộp của một bài tập LMS
   */
  async toggleHomeworkStatus(tx: SqlClient, actor: AuthTokenPayload, assignmentId: string, isHomeworkActive: boolean) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.1): Chỉ Giáo viên phụ trách hoặc Ban Giám hiệu mới được đóng/mở nhận bài tập.");
    }

    const checkRes = await tx.query<{
      assignment_id: string;
      class_id: string;
      subject_code: string;
      teacher_id: string;
    }>(
      `SELECT a.assignment_id, ls.class_id, ls.subject_code, ls.teacher_id
       FROM public.lms_assignments a
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE a.assignment_id = $1`,
      [assignmentId]
    );
    const existing = checkRes.rows[0];
    if (!existing) throw new Error("Không tìm thấy bài tập cần cập nhật trạng thái.");

    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role) && existing.teacher_id !== actor.sub) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, existing.class_id, existing.subject_code);
    }

    const updated = await tx.query(
      `UPDATE public.lms_assignments
       SET is_homework_active = $2
       WHERE assignment_id = $1
       RETURNING assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
                 problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size,
                 (teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment, due_at, is_homework_active`,
      [assignmentId, Boolean(isHomeworkActive)]
    );
    return updated.rows[0];
  }

  /**
   * M4.1 (F4.1.3) — Học sinh nộp bài làm (hoặc cập nhật bài làm khi giáo viên chưa chấm điểm)
   */
  async submitHomeworkAssignment(
    tx: SqlClient,
    actor: AuthTokenPayload,
    assignmentId: string,
    params: {
      contentAnswer: string;
      attachmentFilename?: string;
      headerHexSample?: string;
    }
  ) {
    if (actor.primary_role !== "STUDENT") {
      throw new Error("RBAC_DENIED (M4.1): Chỉ Học sinh mới thực hiện nộp bài tập về nhà trên Cổng Học tập!");
    }

    const answer = String(params.contentAnswer || "").trim();
    if (!answer) {
      throw new Error("Vui lòng nhập nội dung bài làm trước khi gửi nộp.");
    }

    const ownStuRes = await tx.query<{ student_id: string; current_class_id: string | null }>(
      `SELECT student_id, current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
      [actor.sub]
    );
    const ownStu = ownStuRes.rows[0];
    if (!ownStu) {
      throw new Error("Không tìm thấy hồ sơ học sinh gắn với tài khoản đang đăng nhập.");
    }

    const assignRes = await tx.query<{
      assignment_id: string;
      title: string;
      is_homework_active: boolean;
      class_id: string;
      subject_code: string;
    }>(
      `SELECT a.assignment_id, a.title, a.is_homework_active, ls.class_id, ls.subject_code
       FROM public.lms_assignments a
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE a.assignment_id = $1`,
      [assignmentId]
    );
    const assignment = assignRes.rows[0];
    if (!assignment) throw new Error("Không tìm thấy bài tập được giao.");

    if (ownStu.current_class_id !== assignment.class_id) {
      throw new Error("ABAC_DENIED (M4.1): Em chỉ được nộp bài tập thuộc đúng lớp học của mình.");
    }
    if (!assignment.is_homework_active) {
      throw new Error("Bài tập này đã được giáo viên khóa nhận bài nộp.");
    }

    if (params.attachmentFilename && params.attachmentFilename.trim() !== "") {
      const scan = await fileQuarantineService.inspectAndQuarantineUpload(tx, {
        schoolId: actor.school_id,
        uploadedBy: actor.sub,
        filename: params.attachmentFilename.trim(),
        declaredMime: "application/pdf",
        headerHexSample: params.headerHexSample,
        sizeBytes: 512_000,
      });
      if (scan.scan_status === "MALWARE_BLOCKED") {
        throw new Error(`SECURITY_QUARANTINE_BLOCKED (M7.4): ${scan.threat_reason}`);
      }
    }

    const existingSub = await tx.query<{ submission_id: string; rubric_score: string | number | null }>(
      `SELECT submission_id, rubric_score FROM public.lms_submissions
       WHERE assignment_id = $1 AND student_id = $2 LIMIT 1`,
      [assignmentId, ownStu.student_id]
    );
    if (
      existingSub.rows[0] &&
      existingSub.rows[0].rubric_score !== null &&
      existingSub.rows[0].rubric_score !== undefined
    ) {
      throw new Error("Bài làm của em đã được giáo viên chấm điểm chính thức, không thể nộp ghi đè.");
    }

    const finalContent =
      params.attachmentFilename && params.attachmentFilename.trim() !== ""
        ? `${answer}\n[Tệp đính kèm đã quét an toàn M7.4: ${params.attachmentFilename.trim()}]`
        : answer;

    const upserted = await tx.query(
      `INSERT INTO public.lms_submissions
        (school_id, assignment_id, student_id, content_answer, completion_pct, submitted_at)
       VALUES ($1, $2, $3, $4, 100, now())
       ON CONFLICT (assignment_id, student_id)
       DO UPDATE SET content_answer = EXCLUDED.content_answer,
                     completion_pct = 100,
                     submitted_at = now()
       RETURNING *`,
      [actor.school_id, assignmentId, ownStu.student_id, finalContent]
    );

    return upserted.rows[0];
  }

  /**
   * M4.1 (F4.1.3) — Giáo viên chấm điểm bài nộp theo Rubric & tùy chọn đẩy Điểm đề xuất sang Sổ điểm M3.2
   */
  async gradeHomeworkSubmission(
    tx: SqlClient,
    actor: AuthTokenPayload,
    submissionId: string,
    params: {
      rubricScore: number;
      teacherFeedback: string;
      targetGradebookCol?: "tx1" | "tx2" | "tx3" | "tx4" | "";
    }
  ) {
    await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
      tx,
      actor,
      "GRADE_HOMEWORK",
      "lms_submissions",
      submissionId
    );

    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.1): Chỉ Giáo viên phụ trách môn học mới có quyền chấm điểm bài tập!");
    }

    const subRes = await tx.query<{
      submission_id: string;
      assignment_id: string;
      student_id: string;
      title: string;
      class_id: string;
      subject_code: string;
      teacher_id: string;
    }>(
      `SELECT sub.submission_id, sub.assignment_id, sub.student_id,
              a.title, ls.class_id, ls.subject_code, ls.teacher_id
       FROM public.lms_submissions sub
       JOIN public.lms_assignments a ON a.assignment_id = sub.assignment_id
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE sub.submission_id = $1`,
      [submissionId]
    );
    const sub = subRes.rows[0];
    if (!sub) throw new Error("Không tìm thấy bài nộp của học sinh.");

    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role) && sub.teacher_id !== actor.sub) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, sub.class_id, sub.subject_code);
    }

    const scoreNum = Number(params.rubricScore);
    if (Number.isNaN(scoreNum) || scoreNum < 0 || scoreNum > 10) {
      throw new Error("Điểm chấm theo Rubric phải nằm trong thang điểm từ 0.0 đến 10.0.");
    }
    const roundedScore = Math.round(scoreNum * 100) / 100;
    const feedback = String(params.teacherFeedback || "").trim() || "Đã chấm theo tiêu chí Rubric bài tập.";

    const updatedRes = await tx.query(
      `UPDATE public.lms_submissions
       SET rubric_score = $2, teacher_feedback = $3
       WHERE submission_id = $1
       RETURNING *`,
      [submissionId, roundedScore, feedback]
    );

    let proposedRecord: any = null;
    if (params.targetGradebookCol && HOMEWORK_GRADEBOOK_COLS.includes(params.targetGradebookCol as any)) {
      const existingPending = await tx.query<{ proposal_id: string }>(
        `SELECT proposal_id FROM public.gb_proposed_scores
         WHERE exam_id = $1 AND student_id = $2 AND status = 'PENDING_TEACHER'
         LIMIT 1`,
        [sub.assignment_id, sub.student_id]
      );

      if (existingPending.rows[0]) {
        const updProp = await tx.query(
          `UPDATE public.gb_proposed_scores
           SET target_column = $2, proposed_score = $3, submitted_at = now()
           WHERE proposal_id = $1
           RETURNING *`,
          [existingPending.rows[0].proposal_id, params.targetGradebookCol, roundedScore]
        );
        proposedRecord = updProp.rows[0];
      } else {
        const insProp = await tx.query(
          `INSERT INTO public.gb_proposed_scores
            (school_id, exam_id, class_id, student_id, subject_code, target_column, proposed_score, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_TEACHER')
           RETURNING *`,
          [
            actor.school_id,
            sub.assignment_id,
            sub.class_id,
            sub.student_id,
            sub.subject_code,
            params.targetGradebookCol,
            roundedScore,
          ]
        );
        proposedRecord = insProp.rows[0];
      }
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "LMS_SUBMISSION_GRADED",
      targetEntity: "lms_submissions",
      targetId: submissionId,
      afterState: {
        rubricScore: roundedScore,
        pushedToGradebookCol: params.targetGradebookCol || null,
      },
      reason: `Chấm điểm Rubric bài tập "${sub.title}"`,
    });

    return {
      submission: updatedRes.rows[0],
      proposedScoreRecord: proposedRecord,
    };
  }

  /**
   * Tải học liệu mới lên LCMS -> Chỉ dành cho Giáo viên / BGH!
   */
  async uploadMaterialToLcms(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      title: string;
      formatType: "SCORM_HTML5" | "STUDIO_VIDEO_HLS" | "STEM_VR_3D" | "SLIDE_PDF";
      subjectCode: string;
      gradeLevel: number;
      topicGdpt2018: string;
      filename: string;
      summaryForRag: string;
      headerHexSample?: string;
    }
  ) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.2): Chỉ Giáo viên và Ban Giám hiệu mới có quyền tải học liệu giảng dạy lên Kho LCMS!");
    }
    if (!params.title?.trim()) {
      throw new Error("Vui lòng nhập tiêu đề học liệu.");
    }

    const safeFilename = params.filename?.trim() || `hoc-lieu-${crypto.randomUUID().slice(0, 6)}.zip`;
    const scan = await fileQuarantineService.inspectAndQuarantineUpload(tx, {
      schoolId: actor.school_id,
      uploadedBy: actor.sub,
      filename: safeFilename,
      declaredMime: "application/octet-stream",
      headerHexSample: params.headerHexSample,
      sizeBytes: 4_850_000,
    });

    if (scan.scan_status === "MALWARE_BLOCKED") {
      throw new Error(`SECURITY_QUARANTINE_BLOCKED (M7.4): ${scan.threat_reason}`);
    }

    const res = await tx.query(
      `INSERT INTO public.lcms_materials
        (school_id, title, format_type, subject_code, grade_level, topic_gdpt2018, author_id, object_storage_key, virus_scan_status, review_status, summary_for_rag)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CLEAN', 'DEPT_REVIEW_PENDING', $9)
       RETURNING *`,
      [
        actor.school_id,
        params.title.trim(),
        params.formatType || "SCORM_HTML5",
        params.subjectCode || "TOAN",
        Number(params.gradeLevel || 10),
        params.topicGdpt2018 || "Chuyên đề GDPT 2018",
        actor.sub,
        `s3://edu-prod/${actor.school_id}/lcms/${scan.file_id}/${safeFilename}`,
        params.summaryForRag || params.title.trim(),
      ]
    );
    return res.rows[0];
  }

  async reviewMaterialStep(
    tx: SqlClient,
    actor: AuthTokenPayload,
    materialId: string,
    stage: "DEPT_REVIEW" | "BGH_APPROVE" | "REJECT",
    note: string
  ) {
    const existingRes = await tx.query(`SELECT * FROM public.lcms_materials WHERE material_id = $1`, [materialId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new Error("Không tìm thấy học liệu số cần phê duyệt.");
    }

    if (stage === "REJECT") {
      if (!["HEAD_OF_DEPT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
        throw new Error("RBAC_DENIED: Chỉ Tổ trưởng chuyên môn hoặc Ban Giám hiệu mới có quyền trả lại học liệu.");
      }
      if (!["DEPT_REVIEW_PENDING", "BGH_APPROVAL_PENDING"].includes(existing.review_status)) {
        throw new Error("Chỉ có thể từ chối học liệu đang ở trạng thái chờ duyệt.");
      }
      const res = await tx.query(
        `UPDATE public.lcms_materials
         SET review_status = 'REJECTED', dept_review_note = $2
         WHERE material_id = $1
         RETURNING *`,
        [materialId, note || "Đề nghị tác giả bổ sung dẫn chứng và rà soát lại ma trận yêu cầu cần đạt."]
      );
      return res.rows[0];
    }

    if (stage === "DEPT_REVIEW") {
      if (!["HEAD_OF_DEPT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
        throw new Error("RBAC_DENIED: Chỉ Tổ trưởng chuyên môn (hoặc BGH) mới được thẩm định chuyên môn Cấp 1.");
      }
      if (existing.review_status !== "DEPT_REVIEW_PENDING") {
        throw new Error("Học liệu này không ở trạng thái chờ Tổ chuyên môn thẩm định.");
      }
      const res = await tx.query(
        `UPDATE public.lcms_materials
         SET review_status = 'BGH_APPROVAL_PENDING', dept_reviewer_id = $2, dept_review_note = $3
         WHERE material_id = $1
         RETURNING *`,
        [materialId, actor.sub, note]
      );
      return res.rows[0];
    }

    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Ban Giám hiệu mới có thẩm quyền phê duyệt Cấp 2 phát hành vào Kho chuẩn toàn trường.");
    }
    if (existing.review_status !== "BGH_APPROVAL_PENDING") {
      throw new Error("CHỐT CHẶN LCMS 2 CẤP (M4.2): Học liệu phải qua Tổ chuyên môn thẩm định Cấp 1 trước khi BGH phê duyệt phát hành.");
    }

    const res = await tx.query(
      `UPDATE public.lcms_materials
       SET review_status = 'PUBLISHED_APPROVED', bgh_approver_id = $2, edge_precached = true
       WHERE material_id = $1
       RETURNING *`,
      [materialId, actor.sub]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "LCMS_MATERIAL_PUBLISHED_2LEVEL",
      targetEntity: "lcms_materials",
      targetId: materialId,
      afterState: { reviewStatus: "PUBLISHED_APPROVED", edgePrecached: true },
      reason: note || "Phê duyệt cấp 2 phát hành học liệu vào Kho chuẩn trường & nguồn RAG AI",
    });

    return res.rows[0];
  }

  async updateHomeworkAssignment(
    tx: SqlClient,
    actor: AuthTokenPayload,
    assignmentId: string,
    params: {
      title?: string;
      pedagogicalStep?: string;
      rubricCriteria?: string;
      problemStatement?: string | null;
      teacherAttachmentName?: string | null;
      teacherAttachmentMime?: string | null;
      teacherAttachmentSize?: number | null;
      teacherAttachmentDataUrl?: string | null;
      clearAttachment?: boolean;
      headerHexSample?: string;
      dueAt?: string;
    }
  ) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên bộ môn hoặc Ban Giám hiệu mới có quyền chỉnh sửa bài tập LMS.");
    }
    const existing = await tx.query(
      `SELECT a.assignment_id, a.school_id, a.section_id, a.material_id, a.title,
              a.pedagogical_step, a.rubric_criteria, a.problem_statement,
              a.teacher_attachment_name, a.teacher_attachment_mime, a.teacher_attachment_size,
              a.due_at, a.is_homework_active,
              ls.class_id, ls.subject_code, ls.teacher_id
       FROM public.lms_assignments a
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE a.assignment_id = $1 LIMIT 1`,
      [assignmentId]
    );
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy bài tập cần chỉnh sửa.");
    }
    const cur = existing.rows[0];
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role) && cur.teacher_id !== actor.sub) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, cur.class_id, cur.subject_code);
    }

    const nextStep =
      params.pedagogicalStep && (PEDAGOGICAL_STEPS as readonly string[]).includes(params.pedagogicalStep)
        ? params.pedagogicalStep
        : cur.pedagogical_step;
    const nextTitle = params.title?.trim() || cur.title;
    const nextRubric = params.rubricCriteria?.trim() || cur.rubric_criteria;
    const nextProblem =
      params.problemStatement !== undefined
        ? String(params.problemStatement || "").trim() || null
        : cur.problem_statement;
    const nextDue = params.dueAt ? new Date(params.dueAt).toISOString() : cur.due_at;

    const hasNewAttachment = Boolean(params.teacherAttachmentName && String(params.teacherAttachmentName).trim());
    if (hasNewAttachment) {
      const safeName = String(params.teacherAttachmentName).trim();
      const safeMime = String(params.teacherAttachmentMime || "application/octet-stream").slice(0, 120);
      const scan = await fileQuarantineService.inspectAndQuarantineUpload(tx, {
        schoolId: actor.school_id,
        uploadedBy: actor.sub,
        filename: safeName,
        declaredMime: safeMime,
        headerHexSample: params.headerHexSample,
        sizeBytes: Number(params.teacherAttachmentSize) || 64_000,
      });
      if (scan.scan_status === "MALWARE_BLOCKED") {
        throw new Error(`SECURITY_QUARANTINE_BLOCKED (M7.4): ${scan.threat_reason}`);
      }
      const safeDataUrl =
        params.teacherAttachmentDataUrl && String(params.teacherAttachmentDataUrl).startsWith("data:")
          ? String(params.teacherAttachmentDataUrl)
          : null;
      const updated = await tx.query(
        `UPDATE public.lms_assignments
         SET title = $2,
             pedagogical_step = $3,
             rubric_criteria = $4,
             problem_statement = $5,
             due_at = $6,
             teacher_attachment_name = $7,
             teacher_attachment_mime = $8,
             teacher_attachment_size = $9,
             teacher_attachment_data_url = $10
         WHERE assignment_id = $1
         RETURNING assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
                   problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size,
                   (teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment, due_at, is_homework_active`,
        [
          assignmentId,
          nextTitle,
          nextStep,
          nextRubric,
          nextProblem,
          nextDue,
          safeName,
          safeMime,
          Number(params.teacherAttachmentSize) > 0 ? Number(params.teacherAttachmentSize) : null,
          safeDataUrl,
        ]
      );
      return updated.rows[0];
    }

    if (params.clearAttachment) {
      const updated = await tx.query(
        `UPDATE public.lms_assignments
         SET title = $2,
             pedagogical_step = $3,
             rubric_criteria = $4,
             problem_statement = $5,
             due_at = $6,
             teacher_attachment_name = NULL,
             teacher_attachment_mime = NULL,
             teacher_attachment_size = NULL,
             teacher_attachment_data_url = NULL
         WHERE assignment_id = $1
         RETURNING assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
                   problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size,
                   false AS has_teacher_attachment, due_at, is_homework_active`,
        [assignmentId, nextTitle, nextStep, nextRubric, nextProblem, nextDue]
      );
      return updated.rows[0];
    }

    const updated = await tx.query(
      `UPDATE public.lms_assignments
       SET title = $2,
           pedagogical_step = $3,
           rubric_criteria = $4,
           problem_statement = $5,
           due_at = $6
       WHERE assignment_id = $1
       RETURNING assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria,
                 problem_statement, teacher_attachment_name, teacher_attachment_mime, teacher_attachment_size,
                 (teacher_attachment_data_url IS NOT NULL) AS has_teacher_attachment, due_at, is_homework_active`,
      [assignmentId, nextTitle, nextStep, nextRubric, nextProblem, nextDue]
    );
    return updated.rows[0];
  }

  async deleteHomeworkAssignment(tx: SqlClient, actor: AuthTokenPayload, assignmentId: string) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên bộ môn hoặc Ban Giám hiệu mới có quyền xóa bài tập LMS.");
    }
    const existing = await tx.query(
      `SELECT a.*, ls.class_id, ls.subject_code, ls.teacher_id
       FROM public.lms_assignments a
       JOIN public.lms_course_sections ls ON ls.section_id = a.section_id
       WHERE a.assignment_id = $1 LIMIT 1`,
      [assignmentId]
    );
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy bài tập cần xóa.");
    }
    const cur = existing.rows[0];
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role) && cur.teacher_id !== actor.sub) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, cur.class_id, cur.subject_code);
    }

    await tx.query(`DELETE FROM public.lms_submissions WHERE assignment_id = $1`, [assignmentId]);
    await tx.query(`DELETE FROM public.lms_assignments WHERE assignment_id = $1`, [assignmentId]);
    return { removedAssignmentId: assignmentId };
  }

  async updateMaterialInLcms(
    tx: SqlClient,
    actor: AuthTokenPayload,
    materialId: string,
    params: {
      title?: string;
      topicGdpt2018?: string;
      summaryForRag?: string;
      formatType?: string;
    }
  ) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền chỉnh sửa học liệu số.");
    }
    const existing = await tx.query(`SELECT * FROM public.lcms_materials WHERE material_id = $1 LIMIT 1`, [materialId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy học liệu cần chỉnh sửa.");
    }
    const cur = existing.rows[0];
    if (
      !["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role) &&
      cur.author_id !== actor.sub
    ) {
      throw new Error("RBAC_DENIED: Bạn chỉ có thể chỉnh sửa học liệu do chính mình biên soạn.");
    }

    const validFormats = ["SCORM_HTML5", "STUDIO_VIDEO_HLS", "STEM_VR_3D", "SLIDE_PDF"];
    const nextFormat =
      params.formatType && validFormats.includes(params.formatType) ? params.formatType : cur.format_type;

    const updated = await tx.query(
      `UPDATE public.lcms_materials
       SET title = $2,
           topic_gdpt2018 = $3,
           summary_for_rag = $4,
           format_type = $5
       WHERE material_id = $1
       RETURNING *`,
      [
        materialId,
        params.title?.trim() || cur.title,
        params.topicGdpt2018?.trim() || cur.topic_gdpt2018,
        params.summaryForRag?.trim() || cur.summary_for_rag,
        nextFormat,
      ]
    );
    return updated.rows[0];
  }

  async deleteMaterialFromLcms(tx: SqlClient, actor: AuthTokenPayload, materialId: string) {
    if (!MATERIAL_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền xóa học liệu số.");
    }
    const existing = await tx.query(`SELECT * FROM public.lcms_materials WHERE material_id = $1 LIMIT 1`, [materialId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy học liệu cần xóa.");
    }
    const cur = existing.rows[0];
    if (
      !["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role) &&
      cur.author_id !== actor.sub
    ) {
      throw new Error("RBAC_DENIED: Bạn chỉ có thể xóa học liệu do chính mình tải lên.");
    }

    await tx.query(`UPDATE public.lms_assignments SET material_id = NULL WHERE material_id = $1`, [materialId]);
    await tx.query(`DELETE FROM public.lcms_materials WHERE material_id = $1`, [materialId]);
    return { removedMaterialId: materialId };
  }
}

export const lmsAndLcmsService = new LmsAndLcmsService();
