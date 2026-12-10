import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine, throwDeniedWithWormAudit } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { fileQuarantineService } from "../layer7-security-compliance/m7_4_file_quarantine_av.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const EXAM_AUTHOR_ROLES = [
  "SUBJECT_TEACHER",
  "HOMEROOM_TEACHER",
  "HEAD_OF_DEPT",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
];

const ATTENDANCE_STAFF_ROLES = [
  "SCHOOL_ADMIN",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
  "HEAD_OF_DEPT",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "REGISTRAR",
];

const WAN_CONTROL_ROLES = [
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
];

/**
 * Module M4.3 — Khảo thí Trực tuyến (Soạn đề niêm phong -> Giáo viên bấm Giao bài kiểm tra -> Học sinh mới thấy & làm bài -> Đẩy Điểm đề xuất M3.2)
 * Module M4.4 — Điều khiển Lớp học Thông minh & Bộ đệm Offline LAN (School Edge Continuity)
 */
function parseQuestionsArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export class ExamAndSmartClassroomService {
  private async assertCanManageExamClassSubject(
    tx: SqlClient,
    actor: AuthTokenPayload,
    classId: string,
    subjectCode: string
  ) {
    if (["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) return;

    const [clsCheck, otherAssigned] = await Promise.all([
      tx.query<{ homeroom_teacher_id: string | null }>(
        `SELECT homeroom_teacher_id FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
        [classId]
      ),
      tx.query<{ teacher_id: string }>(
        `SELECT teacher_id FROM public.sis_teaching_assignments
         WHERE class_id = $1 AND subject_code = $2 AND active = true LIMIT 1`,
        [classId, subjectCode]
      ),
    ]);
    if (actor.primary_role === "HOMEROOM_TEACHER" && clsCheck.rows[0]?.homeroom_teacher_id === actor.sub) {
      if (!otherAssigned.rows[0] || otherAssigned.rows[0].teacher_id === actor.sub) {
        return;
      }
    }

    await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, classId, subjectCode);
  }

  async getExamsAndClassroomState(tx: SqlClient, actor?: AuthTokenPayload) {
    const isStudent = actor?.primary_role === "STUDENT";
    const isHomeroomTeacher = actor?.primary_role === "HOMEROOM_TEACHER";

    const attemptsQuery = isStudent
      ? tx.query(
          `SELECT a.*, s.full_name AS student_name, e.title AS exam_title
           FROM public.exam_attempts a
           JOIN public.sis_students s ON s.student_id = a.student_id
           JOIN public.exam_sessions e ON e.exam_id = a.exam_id
           WHERE s.user_id = $1
           ORDER BY a.last_autosaved_at DESC`,
          [actor.sub]
        )
      : isHomeroomTeacher && actor
        ? tx.query(
            `SELECT a.*, s.full_name AS student_name, e.title AS exam_title
             FROM public.exam_attempts a
             JOIN public.sis_students s ON s.student_id = a.student_id
             JOIN public.exam_sessions e ON e.exam_id = a.exam_id
             JOIN public.sis_classes c ON c.class_id = e.class_id
             WHERE c.homeroom_teacher_id = $1
                OR EXISTS (
                  SELECT 1 FROM public.sis_teaching_assignments ta
                  WHERE ta.class_id = e.class_id AND ta.subject_code = e.subject_code AND ta.teacher_id = $1 AND ta.active = true
                )
             ORDER BY a.last_autosaved_at DESC`,
            [actor.sub]
          )
        : tx.query(
            `SELECT a.*, s.full_name AS student_name, e.title AS exam_title
             FROM public.exam_attempts a
             JOIN public.sis_students s ON s.student_id = a.student_id
             JOIN public.exam_sessions e ON e.exam_id = a.exam_id
             ORDER BY a.last_autosaved_at DESC`
          );

    const todayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

    const attendanceQuery = isStudent
      ? tx.query(
          `SELECT ar.*,
                  to_char(ar.session_date, 'YYYY-MM-DD') AS session_date_key,
                  s.full_name AS student_name,
                  s.moet_student_code,
                  c.class_name
           FROM public.sc_attendance_records ar
           JOIN public.sis_students s ON s.student_id = ar.student_id
           JOIN public.sis_classes c ON c.class_id = ar.class_id
           WHERE s.user_id = $1
           ORDER BY ar.recorded_at DESC LIMIT 100`,
          [actor.sub]
        )
      : isHomeroomTeacher && actor
        ? tx.query(
            `SELECT ar.*,
                    to_char(ar.session_date, 'YYYY-MM-DD') AS session_date_key,
                    s.full_name AS student_name,
                    s.moet_student_code,
                    c.class_name
             FROM public.sc_attendance_records ar
             JOIN public.sis_students s ON s.student_id = ar.student_id
             JOIN public.sis_classes c ON c.class_id = ar.class_id
             WHERE c.homeroom_teacher_id = $1
             ORDER BY ar.recorded_at DESC LIMIT 100`,
            [actor.sub]
          )
        : tx.query(
            `SELECT ar.*,
                    to_char(ar.session_date, 'YYYY-MM-DD') AS session_date_key,
                    s.full_name AS student_name,
                    s.moet_student_code,
                    c.class_name
             FROM public.sc_attendance_records ar
             JOIN public.sis_students s ON s.student_id = ar.student_id
             JOIN public.sis_classes c ON c.class_id = ar.class_id
             ORDER BY ar.recorded_at DESC LIMIT 100`
          );

    // QUY TẮC QUAN TRỌNG:
    // Học sinh CHỈ THẤY các bài kiểm tra khi Giáo viên đã bấm "Giao bài kiểm tra" (status = 'OPEN'),
    // hoặc bài đã khóa thu bài ('CLOSED_PUSHED') nhưng học sinh đó đã từng nộp bài để xem lại điểm.
    // Các đề đang soạn / chưa giao (status = 'SEALED') ẩn tuyệt đối khỏi màn hình học sinh!
    const examsQuery = isStudent
      ? tx.query(
          `SELECT e.exam_id, e.school_id, e.class_id, e.subject_code, e.title,
                  e.target_gradebook_col, e.duration_minutes, e.matrix_summary,
                  e.questions_json, e.vlan_restriction, e.status,
                  e.assigned_by_user_id, e.assigned_at, e.due_at,
                  e.attachment_name, e.attachment_mime, e.attachment_size,
                  (e.attachment_data_url IS NOT NULL) AS has_attachment,
                  c.class_name,
                  COALESCE(
                    ab.full_name,
                    (
                      SELECT tu.full_name
                      FROM public.sis_teaching_assignments ta
                      JOIN public.iam_users tu ON tu.user_id = ta.teacher_id
                      WHERE ta.class_id = e.class_id AND ta.subject_code = e.subject_code AND ta.active = true
                      LIMIT 1
                    ),
                    ht.full_name
                  ) AS assigned_teacher_name
           FROM public.exam_sessions e
           JOIN public.sis_classes c ON c.class_id = e.class_id
           JOIN public.sis_students s ON s.current_class_id = e.class_id
           LEFT JOIN public.iam_users ab ON ab.user_id = e.assigned_by_user_id
           LEFT JOIN public.iam_users ht ON ht.user_id = c.homeroom_teacher_id
           WHERE s.user_id = $1
             AND (
               e.status = 'OPEN'
               OR (
                 e.status = 'CLOSED_PUSHED'
                 AND EXISTS (
                   SELECT 1 FROM public.exam_attempts ea
                   WHERE ea.exam_id = e.exam_id AND ea.student_id = s.student_id
                 )
               )
             )
           ORDER BY
             CASE e.status WHEN 'OPEN' THEN 0 ELSE 1 END,
             e.assigned_at DESC NULLS LAST,
             e.title ASC`,
          [actor.sub]
        )
      : tx.query(
          `SELECT e.exam_id, e.school_id, e.class_id, e.subject_code, e.title,
                  e.target_gradebook_col, e.duration_minutes, e.matrix_summary,
                  e.questions_json, e.vlan_restriction, e.status,
                  e.assigned_by_user_id, e.assigned_at, e.due_at,
                  e.attachment_name, e.attachment_mime, e.attachment_size,
                  (e.attachment_data_url IS NOT NULL) AS has_attachment,
                  c.class_name,
                  COALESCE(
                    ab.full_name,
                    (
                      SELECT tu.full_name
                      FROM public.sis_teaching_assignments ta
                      JOIN public.iam_users tu ON tu.user_id = ta.teacher_id
                      WHERE ta.class_id = e.class_id AND ta.subject_code = e.subject_code AND ta.active = true
                      LIMIT 1
                    ),
                    ht.full_name
                  ) AS assigned_teacher_name
           FROM public.exam_sessions e
           JOIN public.sis_classes c ON c.class_id = e.class_id
           LEFT JOIN public.iam_users ab ON ab.user_id = e.assigned_by_user_id
           LEFT JOIN public.iam_users ht ON ht.user_id = c.homeroom_teacher_id
           ORDER BY
             CASE e.status WHEN 'SEALED' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END,
             e.assigned_at DESC NULLS LAST,
             c.class_name ASC,
             e.title ASC`
        );

    const [school, exams, attempts, attendance] = await Promise.all([
      tx.query(`SELECT wan_status, tenant_settings FROM public.schools WHERE school_id = public.current_tenant_school_id()`),
      examsQuery,
      attemptsQuery,
      attendanceQuery,
    ]);

    return {
      todayDateKey: todayVn,
      wanStatus: school.rows[0]?.wan_status ?? "ONLINE",
      exams: exams.rows.map((ex: any) => ({
        ...ex,
        questions_json: parseQuestionsArray(ex.questions_json),
      })),
      attempts: attempts.rows,
      attendanceRecords: attendance.rows,
    };
  }

  async getExamAttachment(tx: SqlClient, actor: AuthTokenPayload, examId: string) {
    const res = await tx.query<{
      exam_id: string;
      class_id: string;
      status: string;
      attachment_name: string | null;
      attachment_mime: string | null;
      attachment_size: number | null;
      attachment_data_url: string | null;
    }>(
      `SELECT exam_id, class_id, status, attachment_name, attachment_mime, attachment_size, attachment_data_url
       FROM public.exam_sessions
       WHERE exam_id = $1
       LIMIT 1`,
      [examId]
    );
    const row = res.rows[0];
    if (!row) throw new Error("Không tìm thấy đề kiểm tra yêu cầu.");

    if (actor.primary_role === "STUDENT") {
      if (row.status === "SEALED") {
        throw new Error("ABAC_DENIED (M4.3): Đề kiểm tra đang niêm phong, chưa giao cho lớp.");
      }
      const stu = await tx.query<{ current_class_id: string | null }>(
        `SELECT current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      );
      if (stu.rows[0]?.current_class_id !== row.class_id) {
        throw new Error("ABAC_DENIED (M4.3): Em chỉ được xem tệp đề của lớp mình theo học.");
      }
    }

    return {
      examId: row.exam_id,
      attachmentName: row.attachment_name,
      attachmentMime: row.attachment_mime,
      attachmentSize: row.attachment_size,
      attachmentDataUrl: row.attachment_data_url,
    };
  }

  /**
   * M4.3 — Giáo viên tạo đề kiểm tra trực tuyến mới:
   * - Nếu assignImmediately = false (mặc định khi bấm "Lưu đề chờ giao"): status = 'SEALED' -> Học sinh CHƯA thấy!
   * - Nếu assignImmediately = true (khi bấm "Giao bài kiểm tra ngay"): status = 'OPEN' -> Học sinh lớp đó THẤY NGAY để làm bài!
   */
  async createExamSession(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      classId: string;
      subjectCode: string;
      title: string;
      targetGradebookCol?: "tx1" | "tx2" | "tx3" | "tx4" | "midterm_score" | "final_score";
      durationMinutes?: number;
      matrixSummary?: string;
      assignImmediately?: boolean;
      dueAt?: string | null;
      attachmentName?: string | null;
      attachmentMime?: string | null;
      attachmentSize?: number | null;
      attachmentDataUrl?: string | null;
      headerHexSample?: string;
      questions?: Array<{
        id: string;
        level: string;
        question: string;
        options: string[];
        correctIndex: number;
        points: number;
      }>;
    }
  ) {
    await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
      tx,
      actor,
      "CREATE_EXAM",
      "exam_sessions",
      `${params.classId}:${params.subjectCode}`
    );
    if (!EXAM_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.3): Chỉ Giáo viên bộ môn hoặc Ban Giám hiệu mới có quyền tạo bài kiểm tra trực tuyến!");
    }
    if (!params.classId || !params.title?.trim()) {
      throw new Error("Vui lòng chọn lớp học và nhập tên bài kiểm tra.");
    }

    const subjectCode = params.subjectCode || "TOAN";
    const targetCol = params.targetGradebookCol || "tx4";
    if (!["tx1", "tx2", "tx3", "tx4", "midterm_score", "final_score"].includes(targetCol)) {
      throw new Error("Cột điểm đích trên Sổ điểm không hợp lệ.");
    }

    await this.assertCanManageExamClassSubject(tx, actor, params.classId, subjectCode);

    const rawQuestions =
      Array.isArray(params.questions) && params.questions.length > 0
        ? params.questions
        : [
            {
              id: "q1",
              level: "NHAN_BIET",
              question: "Câu 1: Xác định phương án đúng theo kiến thức trọng tâm của bài học?",
              options: ["Phương án A (Đúng)", "Phương án B", "Phương án C", "Phương án D"],
              correctIndex: 0,
              points: 5.0,
            },
            {
              id: "q2",
              level: "VAN_DUNG",
              question: "Câu 2: Vận dụng công thức đã học để chọn kết quả chính xác?",
              options: ["Kết quả 1", "Kết quả 2 (Đúng)", "Kết quả 3", "Kết quả 4"],
              correctIndex: 1,
              points: 5.0,
            },
          ];

    const questions = rawQuestions.map((q, idx) => {
      const cleanOpts = (Array.isArray(q.options) ? q.options : [])
        .map((o) => String(o ?? "").trim())
        .filter((o) => o.length > 0);
      if (!String(q.question || "").trim() || cleanOpts.length < 2) {
        throw new Error(`Câu hỏi số ${idx + 1} cần có nội dung câu hỏi và ít nhất 2 phương án trả lời.`);
      }
      const safeCorrect =
        Number.isInteger(Number(q.correctIndex)) && Number(q.correctIndex) >= 0 && Number(q.correctIndex) < cleanOpts.length
          ? Number(q.correctIndex)
          : 0;
      const pts = Math.max(0.25, Math.min(10, Number(q.points) || 1));
      return {
        id: q.id || `q${idx + 1}`,
        level: q.level || "THONG_HIEU",
        question: String(q.question).trim(),
        options: cleanOpts,
        correctIndex: safeCorrect,
        points: pts,
      };
    });

    const duration = Math.max(5, Math.min(180, Number(params.durationMinutes || 30)));
    const matrixSummary =
      params.matrixSummary?.trim() || "Nhận biết: 40% · Thông hiểu: 30% · Vận dụng: 30% (Chuẩn GDPT 2018)";
    const assignNow = Boolean(params.assignImmediately);
    const initialStatus = assignNow ? "OPEN" : "SEALED";
    const dueAtVal = params.dueAt ? new Date(params.dueAt).toISOString() : null;

    const attachName = params.attachmentName ? String(params.attachmentName).trim() || null : null;
    const attachMime = attachName ? String(params.attachmentMime || "application/octet-stream").slice(0, 120) : null;
    const attachSize = attachName && Number(params.attachmentSize) > 0 ? Number(params.attachmentSize) : null;
    const attachDataUrl =
      attachName && params.attachmentDataUrl && String(params.attachmentDataUrl).startsWith("data:")
        ? String(params.attachmentDataUrl)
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
      `INSERT INTO public.exam_sessions
        (school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes, matrix_summary,
         questions_json, status, assigned_by_user_id, assigned_at, due_at,
         attachment_name, attachment_mime, attachment_size, attachment_data_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, ($8::text)::jsonb, $9, $10,
               CASE WHEN $11::boolean THEN now() ELSE NULL END,
               COALESCE($12::timestamptz, now() + interval '7 days'),
               $13, $14, $15, $16)
       RETURNING exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
                 matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
                 attachment_name, attachment_mime, attachment_size,
                 (attachment_data_url IS NOT NULL) AS has_attachment`,
      [
        actor.school_id,
        params.classId,
        subjectCode,
        params.title.trim(),
        targetCol,
        duration,
        matrixSummary,
        JSON.stringify(questions),
        initialStatus,
        actor.sub,
        assignNow,
        dueAtVal,
        attachName,
        attachMime,
        attachSize,
        attachDataUrl,
      ]
    );

    const clsRes = await tx.query<{ class_name: string }>(
      `SELECT class_name FROM public.sis_classes WHERE class_id = $1 LIMIT 1`,
      [params.classId]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: assignNow ? "EXAM_CREATED_AND_ASSIGNED" : "EXAM_CREATED_SEALED_DRAFT",
      targetEntity: "exam_sessions",
      targetId: inserted.rows[0].exam_id,
      afterState: {
        title: params.title.trim(),
        subjectCode,
        targetCol,
        questionCount: questions.length,
        status: initialStatus,
      },
      reason: assignNow
        ? `${actor.full_name} tạo và giao ngay bài kiểm tra cho lớp ${clsRes.rows[0]?.class_name || ""}`
        : `${actor.full_name} soạn đề kiểm tra chuẩn bị (chưa giao cho học sinh)`,
    });

    return {
      ...inserted.rows[0],
      questions_json: parseQuestionsArray(inserted.rows[0].questions_json),
      class_name: clsRes.rows[0]?.class_name || "",
      assigned_teacher_name: actor.full_name,
    };
  }

  /**
   * M4.3 — Giáo viên bấm "Giao bài kiểm tra" (OPEN) / "Thu hồi ẩn đề" (SEALED) / "Khóa thu bài" (CLOSED_PUSHED)
   * Khi chuyển sang OPEN, Học sinh thuộc lớp đó MỚI nhìn thấy đề kiểm tra do cô/thầy giao!
   */
  async setExamAssignmentStatus(
    tx: SqlClient,
    actor: AuthTokenPayload,
    examId: string,
    params: {
      status: "SEALED" | "OPEN" | "CLOSED_PUSHED";
      dueAt?: string | null;
    }
  ) {
    if (!EXAM_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.3): Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền giao / thu hồi bài kiểm tra!");
    }

    const nextStatus = params.status;
    if (!["SEALED", "OPEN", "CLOSED_PUSHED"].includes(nextStatus)) {
      throw new Error("Trạng thái giao bài kiểm tra không hợp lệ.");
    }

    const existing = await tx.query(
      `SELECT e.*, c.class_name
       FROM public.exam_sessions e
       JOIN public.sis_classes c ON c.class_id = e.class_id
       WHERE e.exam_id = $1
       LIMIT 1`,
      [examId]
    );
    const cur = existing.rows[0];
    if (!cur) {
      throw new Error("Không tìm thấy bài kiểm tra cần giao.");
    }

    await this.assertCanManageExamClassSubject(tx, actor, cur.class_id, cur.subject_code);

    const dueAtIso = params.dueAt ? new Date(params.dueAt).toISOString() : null;
    const [updated] = await Promise.all([
      tx.query(
        `UPDATE public.exam_sessions
         SET status = $2::varchar,
             assigned_by_user_id = CASE
               WHEN $2::text = 'OPEN' THEN $3::uuid
               ELSE COALESCE(assigned_by_user_id, $3::uuid)
             END,
             assigned_at = CASE
               WHEN $2::text = 'OPEN' THEN now()
               WHEN $2::text = 'SEALED' THEN NULL
               ELSE assigned_at
             END,
             due_at = COALESCE($4::timestamptz, due_at, now() + interval '7 days')
         WHERE exam_id = $1::uuid
         RETURNING exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
                   matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
                   attachment_name, attachment_mime, attachment_size,
                   (attachment_data_url IS NOT NULL) AS has_attachment`,
        [examId, nextStatus, actor.sub, dueAtIso]
      ),
      wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode:
          nextStatus === "OPEN"
            ? "EXAM_ASSIGNED_TO_STUDENTS"
            : nextStatus === "SEALED"
              ? "EXAM_UNASSIGNED_SEALED"
              : "EXAM_CLOSED_SUBMISSIONS",
        targetEntity: "exam_sessions",
        targetId: examId,
        beforeState: { status: cur.status },
        afterState: { status: nextStatus, className: cur.class_name },
        reason:
          nextStatus === "OPEN"
            ? `${actor.full_name} giao bài kiểm tra "${cur.title}" cho học sinh lớp ${cur.class_name}`
            : nextStatus === "SEALED"
              ? `${actor.full_name} thu hồi / tạm ẩn bài kiểm tra "${cur.title}" khỏi danh sách học sinh`
              : `${actor.full_name} khóa nhận bài nộp cho bài kiểm tra "${cur.title}"`,
      }),
    ]);

    return {
      ...updated.rows[0],
      questions_json: parseQuestionsArray(updated.rows[0].questions_json),
      class_name: cur.class_name,
      assigned_teacher_name: actor.full_name,
    };
  }

  /**
   * Học sinh nộp bài kiểm tra trực tuyến -> Khóa chặt chỉ nộp khi đề đã được giáo viên GIAO ('OPEN') & đẩy Điểm đề xuất sang M3.2!
   */
  async submitExamAndPushProposedScore(
    tx: SqlClient,
    actor: AuthTokenPayload,
    examId: string,
    studentId: string | undefined,
    selectedIndices: Record<string, number>,
    tabBlurCount = 0
  ) {
    if (!["STUDENT", "SUBJECT_TEACHER", "HOMEROOM_TEACHER", "HEAD_OF_DEPT", "PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.3): Vai trò hiện tại không có quyền nộp bài kiểm tra trực tuyến.");
    }

    const [examRes, ownStu] = await Promise.all([
      tx.query(`SELECT * FROM public.exam_sessions WHERE exam_id = $1`, [examId]),
      actor.primary_role === "STUDENT"
        ? tx.query<{ student_id: string; current_class_id: string | null }>(
            `SELECT student_id, current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
            [actor.sub]
          )
        : Promise.resolve({ rows: [] as Array<{ student_id: string; current_class_id: string | null }>, rowCount: 0 }),
    ]);
    const exam = examRes.rows[0];
    if (!exam) throw new Error("Không tìm thấy bài kiểm tra trực tuyến.");
    if (exam.status !== "OPEN") {
      throw new Error(
        exam.status === "SEALED"
          ? "Bài kiểm tra này chưa được Giáo viên bấm Giao bài cho lớp nên chưa thể làm bài."
          : "Bài kiểm tra này đã được Giáo viên khóa thu bài."
      );
    }

    let effectiveStudentId = studentId;
    if (actor.primary_role === "STUDENT") {
      if (!ownStu.rows[0]?.student_id) {
        throw new Error("Không tìm thấy hồ sơ học sinh gắn với tài khoản đang đăng nhập.");
      }
      if (studentId && studentId !== ownStu.rows[0].student_id) {
        throw new Error("ABAC_DENIED (M4.3): Học sinh không được nộp bài thi thay cho học sinh khác!");
      }
      if (ownStu.rows[0].current_class_id && ownStu.rows[0].current_class_id !== exam.class_id) {
        throw new Error("ABAC_DENIED (M4.3): Học sinh chỉ được làm bài kiểm tra của đúng lớp mình theo học!");
      }
      effectiveStudentId = ownStu.rows[0].student_id;
    }

    if (!effectiveStudentId) {
      throw new Error("Thiếu mã học sinh nộp bài.");
    }

    const questions: Array<{ id: string; correctIndex: number; points: number }> = parseQuestionsArray(
      exam.questions_json
    );
    let totalScore = 0;
    let maxPossible = 0;
    for (const q of questions) {
      const pts = Number(q.points) || 0;
      maxPossible += pts;
      if (Number(selectedIndices[q.id]) === Number(q.correctIndex)) {
        totalScore += pts;
      }
    }
    // Chuẩn hóa thang điểm 10 nếu tổng điểm các câu khác 10
    const normalizedScore =
      maxPossible > 0 && Math.abs(maxPossible - 10) > 0.01 ? (totalScore / maxPossible) * 10 : totalScore;
    const roundedScore = Math.round(normalizedScore * 100) / 100;

    const attemptRes = await tx.query(
      `INSERT INTO public.exam_attempts
        (school_id, exam_id, student_id, answers_json, tab_blur_count, auto_score, status, last_autosaved_at)
       VALUES ($1, $2, $3, ($4::text)::jsonb, $5, $6, 'SUBMITTED', now())
       ON CONFLICT (exam_id, student_id)
       DO UPDATE SET answers_json = EXCLUDED.answers_json,
                     tab_blur_count = EXCLUDED.tab_blur_count,
                     auto_score = EXCLUDED.auto_score,
                     status = 'SUBMITTED',
                     last_autosaved_at = now()
       RETURNING *`,
      [actor.school_id, examId, effectiveStudentId, JSON.stringify(selectedIndices), tabBlurCount, roundedScore]
    );

    const existingPending = await tx.query<{ proposal_id: string }>(
      `SELECT proposal_id FROM public.gb_proposed_scores
       WHERE exam_id = $1 AND student_id = $2 AND status = 'PENDING_TEACHER'
       ORDER BY submitted_at DESC LIMIT 1`,
      [examId, effectiveStudentId]
    );

    const proposalRes = existingPending.rows[0]
      ? await tx.query(
          `UPDATE public.gb_proposed_scores
           SET proposed_score = $2, target_column = $3, submitted_at = now()
           WHERE proposal_id = $1
           RETURNING *`,
          [existingPending.rows[0].proposal_id, roundedScore, exam.target_gradebook_col]
        )
      : await tx.query(
          `INSERT INTO public.gb_proposed_scores
            (school_id, exam_id, class_id, student_id, subject_code, target_column, proposed_score, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_TEACHER')
           RETURNING *`,
          [
            actor.school_id,
            examId,
            exam.class_id,
            effectiveStudentId,
            exam.subject_code,
            exam.target_gradebook_col,
            roundedScore,
          ]
        );

    return {
      attempt: attemptRes.rows[0],
      proposedScoreRecord: proposalRes.rows[0],
    };
  }

  /**
   * M4.4 — Bật / Tắt chế độ Mất kết nối Internet WAN (Chỉ dành cho Quản trị & Giáo viên vận hành lớp)
   */
  async toggleSchoolWanMode(tx: SqlClient, actor: AuthTokenPayload, mode: "ONLINE" | "OFFLINE_LAN") {
    if (!WAN_CONTROL_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M4.4): Học sinh và Phụ huynh không có quyền thay đổi chế độ mạng lớp học!");
    }

    const res = await tx.query(
      `UPDATE public.schools SET wan_status = $2 WHERE school_id = $1 RETURNING school_id, school_name, wan_status`,
      [actor.school_id, mode]
    );

    let syncedCount = 0;
    if (mode === "ONLINE") {
      const syncRes = await tx.query(
        `UPDATE public.sc_attendance_records
         SET synced_from_edge = true
         WHERE synced_from_edge = false
         RETURNING attendance_id`
      );
      syncedCount = syncRes.rowCount;
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: mode === "OFFLINE_LAN" ? "EDGE_OFFLINE_CONTINUITY_ACTIVATED" : "EDGE_WAN_RESTORED_AND_SYNCED",
      targetEntity: "schools",
      targetId: actor.school_id,
      afterState: { wanStatus: mode, syncedAttendanceRecords: syncedCount },
      reason:
        mode === "OFFLINE_LAN"
          ? "Chuyển sang vận hành qua School Edge LAN Cache khi gián đoạn WAN"
          : `Khôi phục WAN & đồng bộ bù ${syncedCount} bản ghi từ Edge LAN không trùng lặp`,
    });

    return { ...res.rows[0], syncedCount };
  }

  /**
   * M4.4 — Điểm danh tại lớp học thông minh
   */
  async recordSmartAttendance(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      classId: string;
      studentId: string;
      status: "PRESENT" | "EXCUSED_ABSENT" | "UNEXCUSED_ABSENT" | "LATE";
      periodNo?: number;
    }
  ) {
    if (!ATTENDANCE_STAFF_ROLES.includes(actor.primary_role)) {
      throwDeniedWithWormAudit(
        "RBAC_DENIED (M4.4): Chỉ Giáo viên đứng lớp hoặc Giáo vụ / Ban Giám hiệu mới có quyền điểm danh!",
        {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "RBAC_DENIED_ATTENDANCE_WRITE",
          targetEntity: "sc_attendance_records",
          targetId: params.studentId,
          reason: `Chặn vai trò ${actor.primary_role} cố tình ghi điểm danh lớp học (M4.4)`,
        }
      );
    }

    if (actor.primary_role === "HOMEROOM_TEACHER") {
      const ownCheck = await tx.query<{ class_id: string }>(
        `SELECT c.class_id
         FROM public.sis_classes c
         WHERE c.class_id = $1
           AND (
             c.homeroom_teacher_id = $2
             OR EXISTS (
               SELECT 1 FROM public.sis_teaching_assignments ta
               WHERE ta.class_id = c.class_id AND ta.teacher_id = $2 AND ta.active = true
             )
           )
         LIMIT 1`,
        [params.classId, actor.sub]
      );
      if (!ownCheck.rows[0]) {
        throw new Error("ABAC_DENIED (M4.4): Giáo viên chủ nhiệm chỉ được điểm danh cho lớp mình phụ trách!");
      }
    }

    const todayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const hasExplicitPeriod = params.periodNo !== undefined && params.periodNo !== null;
    const period = params.periodNo || 1;
    const idempKey = `ATT-${actor.school_id}-${params.studentId}-${todayVn}-P${period}`;

    if (!hasExplicitPeriod) {
      const res = await tx.query(
        `WITH school_cfg AS (
           SELECT COALESCE((SELECT wan_status FROM public.schools WHERE school_id = $1), 'ONLINE') AS wan_status
         ),
         cleaned AS (
           DELETE FROM public.sc_attendance_records
           WHERE student_id = $3 AND session_date = $4::date AND idempotency_key <> $7
         )
         INSERT INTO public.sc_attendance_records
           (school_id, class_id, student_id, session_date, period_no, attendance_status, captured_via, synced_from_edge, idempotency_key)
         SELECT
           $1, $2, $3, $4::date, $5, $6,
           CASE WHEN school_cfg.wan_status = 'OFFLINE_LAN' THEN 'OFFLINE_EDGE_CACHE' ELSE 'SMARTBOARD_QR' END,
           (school_cfg.wan_status <> 'OFFLINE_LAN'),
           $7
         FROM school_cfg
         ON CONFLICT (idempotency_key)
         DO UPDATE SET class_id = EXCLUDED.class_id,
                       attendance_status = EXCLUDED.attendance_status,
                       captured_via = EXCLUDED.captured_via,
                       synced_from_edge = EXCLUDED.synced_from_edge,
                       recorded_at = now()
         RETURNING *, to_char(session_date, 'YYYY-MM-DD') AS session_date_key`,
        [actor.school_id, params.classId, params.studentId, todayVn, period, params.status, idempKey]
      );
      return res.rows[0];
    }

    const res = await tx.query(
      `WITH school_cfg AS (
         SELECT COALESCE((SELECT wan_status FROM public.schools WHERE school_id = $1), 'ONLINE') AS wan_status
       )
       INSERT INTO public.sc_attendance_records
         (school_id, class_id, student_id, session_date, period_no, attendance_status, captured_via, synced_from_edge, idempotency_key)
       SELECT
         $1, $2, $3, $4::date, $5, $6,
         CASE WHEN school_cfg.wan_status = 'OFFLINE_LAN' THEN 'OFFLINE_EDGE_CACHE' ELSE 'SMARTBOARD_QR' END,
         (school_cfg.wan_status <> 'OFFLINE_LAN'),
         $7
       FROM school_cfg
       ON CONFLICT (idempotency_key)
       DO UPDATE SET attendance_status = EXCLUDED.attendance_status,
                     captured_via = EXCLUDED.captured_via,
                     synced_from_edge = EXCLUDED.synced_from_edge,
                     recorded_at = now()
       RETURNING *, to_char(session_date, 'YYYY-MM-DD') AS session_date_key`,
      [actor.school_id, params.classId, params.studentId, todayVn, period, params.status, idempKey]
    );
    return res.rows[0];
  }

  /**
   * M4.4 — Hoàn tác điểm danh hôm nay của học sinh
   */
  async clearTodaySmartAttendance(tx: SqlClient, actor: AuthTokenPayload, studentId: string) {
    if (!ATTENDANCE_STAFF_ROLES.includes(actor.primary_role)) {
      throwDeniedWithWormAudit(
        "RBAC_DENIED (M4.4): Chỉ Giáo viên đứng lớp hoặc Giáo vụ / Ban Giám hiệu mới có quyền chỉnh sửa điểm danh!",
        {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "RBAC_DENIED_ATTENDANCE_DELETE",
          targetEntity: "sc_attendance_records",
          targetId: studentId,
          reason: `Chặn vai trò ${actor.primary_role} cố tình xóa bản ghi điểm danh lớp học (M4.4)`,
        }
      );
    }

    if (actor.primary_role === "HOMEROOM_TEACHER") {
      const ownCheck = await tx.query<{ student_id: string }>(
        `SELECT s.student_id
         FROM public.sis_students s
         JOIN public.sis_classes c ON c.class_id = s.current_class_id
         WHERE s.student_id = $1
           AND (
             c.homeroom_teacher_id = $2
             OR EXISTS (
               SELECT 1 FROM public.sis_teaching_assignments ta
               WHERE ta.class_id = c.class_id AND ta.teacher_id = $2 AND ta.active = true
             )
           )
         LIMIT 1`,
        [studentId, actor.sub]
      );
      if (!ownCheck.rows[0]) {
        throw new Error("ABAC_DENIED (M4.4): Giáo viên chủ nhiệm chỉ được sửa điểm danh học sinh thuộc lớp mình phụ trách!");
      }
    }

    const todayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const del = await tx.query(
      `DELETE FROM public.sc_attendance_records
       WHERE student_id = $1 AND session_date = $2::date
       RETURNING attendance_id`,
      [studentId, todayVn]
    );
    return { clearedCount: del.rowCount, studentId, sessionDate: todayVn };
  }

  async updateExamSession(
    tx: SqlClient,
    actor: AuthTokenPayload,
    examId: string,
    params: {
      title?: string;
      targetGradebookCol?: string;
      durationMinutes?: number;
      matrixSummary?: string;
      dueAt?: string | null;
      attachmentName?: string | null;
      attachmentMime?: string | null;
      attachmentSize?: number | null;
      attachmentDataUrl?: string | null;
      clearAttachment?: boolean;
      headerHexSample?: string;
      questions?: Array<{
        id: string;
        level: string;
        question: string;
        options: string[];
        correctIndex: number;
        points: number;
      }>;
    }
  ) {
    if (!EXAM_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền chỉnh sửa đề kiểm tra.");
    }
    const existing = await tx.query(
      `SELECT exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
              matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
              attachment_name, attachment_mime, attachment_size
       FROM public.exam_sessions WHERE exam_id = $1 LIMIT 1`,
      [examId]
    );
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy ca kiểm tra cần cập nhật.");
    }
    const cur = existing.rows[0];
    await this.assertCanManageExamClassSubject(tx, actor, cur.class_id, cur.subject_code);

    const validCols = ["tx1", "tx2", "tx3", "tx4", "midterm_score", "final_score"];
    const nextCol =
      params.targetGradebookCol && validCols.includes(params.targetGradebookCol)
        ? params.targetGradebookCol
        : cur.target_gradebook_col;
    const nextDuration =
      params.durationMinutes !== undefined
        ? Math.max(5, Math.min(180, Number(params.durationMinutes) || 30))
        : cur.duration_minutes;
    const nextQuestions =
      Array.isArray(params.questions) && params.questions.length > 0
        ? params.questions
        : parseQuestionsArray(cur.questions_json);
    const nextDueAt = params.dueAt ? new Date(params.dueAt).toISOString() : cur.due_at;
    const nextTitle = params.title?.trim() || cur.title;
    const nextMatrix = params.matrixSummary?.trim() || cur.matrix_summary;

    const hasNewAttachment = Boolean(params.attachmentName && String(params.attachmentName).trim());
    if (hasNewAttachment) {
      const safeName = String(params.attachmentName).trim();
      const safeMime = String(params.attachmentMime || "application/octet-stream").slice(0, 120);
      const scan = await fileQuarantineService.inspectAndQuarantineUpload(tx, {
        schoolId: actor.school_id,
        uploadedBy: actor.sub,
        filename: safeName,
        declaredMime: safeMime,
        headerHexSample: params.headerHexSample,
        sizeBytes: Number(params.attachmentSize) || 64_000,
      });
      if (scan.scan_status === "MALWARE_BLOCKED") {
        throw new Error(`SECURITY_QUARANTINE_BLOCKED (M7.4): ${scan.threat_reason}`);
      }
      const safeDataUrl =
        params.attachmentDataUrl && String(params.attachmentDataUrl).startsWith("data:")
          ? String(params.attachmentDataUrl)
          : null;
      const updated = await tx.query(
        `UPDATE public.exam_sessions
         SET title = $2,
             target_gradebook_col = $3,
             duration_minutes = $4,
             matrix_summary = $5,
             questions_json = ($6::text)::jsonb,
             due_at = $7,
             attachment_name = $8,
             attachment_mime = $9,
             attachment_size = $10,
             attachment_data_url = $11
         WHERE exam_id = $1
         RETURNING exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
                   matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
                   attachment_name, attachment_mime, attachment_size,
                   (attachment_data_url IS NOT NULL) AS has_attachment`,
        [
          examId,
          nextTitle,
          nextCol,
          nextDuration,
          nextMatrix,
          JSON.stringify(nextQuestions),
          nextDueAt,
          safeName,
          safeMime,
          Number(params.attachmentSize) > 0 ? Number(params.attachmentSize) : null,
          safeDataUrl,
        ]
      );
      return {
        ...updated.rows[0],
        questions_json: parseQuestionsArray(updated.rows[0].questions_json),
      };
    }

    if (params.clearAttachment) {
      const updated = await tx.query(
        `UPDATE public.exam_sessions
         SET title = $2,
             target_gradebook_col = $3,
             duration_minutes = $4,
             matrix_summary = $5,
             questions_json = ($6::text)::jsonb,
             due_at = $7,
             attachment_name = NULL,
             attachment_mime = NULL,
             attachment_size = NULL,
             attachment_data_url = NULL
         WHERE exam_id = $1
         RETURNING exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
                   matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
                   attachment_name, attachment_mime, attachment_size,
                   false AS has_attachment`,
        [examId, nextTitle, nextCol, nextDuration, nextMatrix, JSON.stringify(nextQuestions), nextDueAt]
      );
      return {
        ...updated.rows[0],
        questions_json: parseQuestionsArray(updated.rows[0].questions_json),
      };
    }

    const updated = await tx.query(
      `UPDATE public.exam_sessions
       SET title = $2,
           target_gradebook_col = $3,
           duration_minutes = $4,
           matrix_summary = $5,
           questions_json = ($6::text)::jsonb,
           due_at = $7
       WHERE exam_id = $1
       RETURNING exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes,
                 matrix_summary, questions_json, vlan_restriction, status, assigned_by_user_id, assigned_at, due_at,
                 attachment_name, attachment_mime, attachment_size,
                 (attachment_data_url IS NOT NULL) AS has_attachment`,
      [examId, nextTitle, nextCol, nextDuration, nextMatrix, JSON.stringify(nextQuestions), nextDueAt]
    );
    return {
      ...updated.rows[0],
      questions_json: parseQuestionsArray(updated.rows[0].questions_json),
    };
  }

  async deleteExamSession(tx: SqlClient, actor: AuthTokenPayload, examId: string) {
    if (!EXAM_AUTHOR_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền xóa ca kiểm tra.");
    }
    const existing = await tx.query(`SELECT * FROM public.exam_sessions WHERE exam_id = $1 LIMIT 1`, [examId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy ca kiểm tra cần xóa.");
    }
    const cur = existing.rows[0];
    await this.assertCanManageExamClassSubject(tx, actor, cur.class_id, cur.subject_code);

    await tx.query(`DELETE FROM public.gb_proposed_scores WHERE exam_id = $1`, [examId]);
    await tx.query(`DELETE FROM public.exam_attempts WHERE exam_id = $1`, [examId]);
    await tx.query(`DELETE FROM public.exam_sessions WHERE exam_id = $1`, [examId]);
    return { removedExamId: examId };
  }
}

export const examAndSmartClassroomService = new ExamAndSmartClassroomService();
