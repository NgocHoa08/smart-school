import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine, throwDeniedWithWormAudit } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const EXAM_AUTHOR_ROLES = [
  "SUBJECT_TEACHER",
  "HOMEROOM_TEACHER",
  "HEAD_OF_DEPT",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
];

const ATTENDANCE_STAFF_ROLES = [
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
 * Module M4.3 — Khảo thí Trực tuyến (Ma trận năng lực, Chống gian lận & Chỉ đẩy Điểm đề xuất sang M3.2)
 * Module M4.4 — Điều khiển Lớp học Thông minh & Bộ đệm Offline LAN (School Edge Continuity)
 */
export class ExamAndSmartClassroomService {
  async getExamsAndClassroomState(tx: SqlClient, actor?: AuthTokenPayload) {
    const isStudent = actor?.primary_role === "STUDENT";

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

    const examsQuery = isStudent
      ? tx.query(
          `SELECT e.*, c.class_name
           FROM public.exam_sessions e
           JOIN public.sis_classes c ON c.class_id = e.class_id
           JOIN public.sis_students s ON s.current_class_id = e.class_id
           WHERE s.user_id = $1
           ORDER BY e.title`,
          [actor.sub]
        )
      : tx.query(
          `SELECT e.*, c.class_name
           FROM public.exam_sessions e
           JOIN public.sis_classes c ON c.class_id = e.class_id
           ORDER BY e.title`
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
      exams: exams.rows,
      attempts: attempts.rows,
      attendanceRecords: attendance.rows,
    };
  }

  /**
   * M4.3 — Giáo viên tạo đề kiểm tra trực tuyến mới theo ma trận năng lực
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
      throw new Error("RBAC_DENIED (M4.3): Chỉ Giáo viên bộ môn hoặc Ban Giám hiệu mới có quyền tạo ca kiểm tra trực tuyến!");
    }
    if (!params.classId || !params.title?.trim()) {
      throw new Error("Vui lòng chọn lớp học và nhập tên đề kiểm tra.");
    }

    const subjectCode = params.subjectCode || "TOAN";
    const targetCol = params.targetGradebookCol || "tx4";
    if (!["tx1", "tx2", "tx3", "tx4", "midterm_score", "final_score"].includes(targetCol)) {
      throw new Error("Cột điểm đích trên Sổ điểm không hợp lệ.");
    }

    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      const clsCheck = await tx.query<{ homeroom_teacher_id: string | null }>(
        `SELECT homeroom_teacher_id FROM public.sis_classes WHERE class_id = $1`,
        [params.classId]
      );
      const assignCount = await tx.query<{ c: number }>(
        `SELECT count(*)::int AS c FROM public.sis_teaching_assignments WHERE class_id = $1 AND subject_code = $2 AND active = true`,
        [params.classId, subjectCode]
      );
      const isHomeroomFallback =
        actor.primary_role === "HOMEROOM_TEACHER" &&
        clsCheck.rows[0]?.homeroom_teacher_id === actor.sub &&
        Number(assignCount.rows[0]?.c ?? 0) === 0;
      if (!isHomeroomFallback) {
        await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, params.classId, subjectCode);
      }
    }

    const questions = Array.isArray(params.questions) && params.questions.length > 0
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

    const duration = Math.max(5, Math.min(180, Number(params.durationMinutes || 30)));
    const matrixSummary =
      params.matrixSummary?.trim() || "Nhận biết: 40% · Thông hiểu: 30% · Vận dụng: 30% (Chuẩn GDPT 2018)";

    const inserted = await tx.query(
      `INSERT INTO public.exam_sessions
        (school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes, matrix_summary, questions_json, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'OPEN')
       RETURNING *`,
      [
        actor.school_id,
        params.classId,
        subjectCode,
        params.title.trim(),
        targetCol,
        duration,
        matrixSummary,
        JSON.stringify(questions),
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "EXAM_SESSION_CREATED",
      targetEntity: "exam_sessions",
      targetId: inserted.rows[0].exam_id,
      afterState: { title: params.title.trim(), subjectCode, targetCol, questionCount: questions.length },
      reason: "Khởi tạo ca kiểm tra trực tuyến theo ma trận năng lực (M4.3)",
    });

    return inserted.rows[0];
  }

  /**
   * Học sinh nộp bài kiểm tra trực tuyến -> Khóa chặt chỉ nộp cho chính student_id của mình & đẩy Điểm đề xuất sang M3.2!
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

    const examRes = await tx.query(`SELECT * FROM public.exam_sessions WHERE exam_id = $1`, [examId]);
    const exam = examRes.rows[0];
    if (!exam) throw new Error("Không tìm thấy ca thi trực tuyến.");
    if (exam.status !== "OPEN") {
      throw new Error("Ca kiểm tra này hiện không mở nhận bài nộp.");
    }

    let effectiveStudentId = studentId;
    if (actor.primary_role === "STUDENT") {
      const ownStu = await tx.query<{ student_id: string; current_class_id: string | null }>(
        `SELECT student_id, current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      );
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

    const questions: Array<{ id: string; correctIndex: number; points: number }> = exam.questions_json || [];
    let totalScore = 0;
    for (const q of questions) {
      if (Number(selectedIndices[q.id]) === Number(q.correctIndex)) {
        totalScore += Number(q.points);
      }
    }
    const roundedScore = Math.round(totalScore * 100) / 100;

    const attemptRes = await tx.query(
      `INSERT INTO public.exam_attempts
        (school_id, exam_id, student_id, answers_json, tab_blur_count, auto_score, status, last_autosaved_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'SUBMITTED', now())
       ON CONFLICT (exam_id, student_id)
       DO UPDATE SET answers_json = EXCLUDED.answers_json,
                     tab_blur_count = EXCLUDED.tab_blur_count,
                     auto_score = EXCLUDED.auto_score,
                     status = 'SUBMITTED',
                     last_autosaved_at = now()
       RETURNING *`,
      [actor.school_id, examId, effectiveStudentId, JSON.stringify(selectedIndices), tabBlurCount, roundedScore]
    );

    // Cập nhật Điểm đề xuất đang chờ duyệt của cùng ca thi - học sinh (tránh sinh bản ghi trùng lặp khi nộp lại)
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
   * M4.4 — Điểm danh tại lớp học thông minh: CHẶN TUYỆT ĐỐI Học sinh / Phụ huynh / Admin CNTT tự điểm danh!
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

    const todayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const hasExplicitPeriod = params.periodNo !== undefined && params.periodNo !== null;
    const period = params.periodNo || 1;
    const idempKey = `ATT-${actor.school_id}-${params.studentId}-${todayVn}-P${period}`;

    // Gộp đọc wan_status + dọn dòng trùng trong ngày + Upsert điểm danh vào DUY NHẤT 1 câu SQL CTE (giảm 3-4 vòng mạng xuống 1 vòng!)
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
   * M4.4 — Hoàn tác điểm danh hôm nay của học sinh (đưa học sinh quay lại danh sách Chờ điểm danh bên trái)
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
    }
  ) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền chỉnh sửa đề kiểm tra.");
    }
    const existing = await tx.query(`SELECT * FROM public.exam_sessions WHERE exam_id = $1 LIMIT 1`, [examId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy ca kiểm tra cần cập nhật.");
    }
    const cur = existing.rows[0];
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, cur.class_id, cur.subject_code);
    }

    const validCols = ["tx1", "tx2", "tx3", "tx4", "midterm_score", "final_score"];
    const nextCol =
      params.targetGradebookCol && validCols.includes(params.targetGradebookCol)
        ? params.targetGradebookCol
        : cur.target_gradebook_col;
    const nextDuration =
      params.durationMinutes !== undefined
        ? Math.max(5, Math.min(180, Number(params.durationMinutes) || 30))
        : cur.duration_minutes;

    const updated = await tx.query(
      `UPDATE public.exam_sessions
       SET title = $2,
           target_gradebook_col = $3,
           duration_minutes = $4,
           matrix_summary = $5
       WHERE exam_id = $1
       RETURNING *`,
      [
        examId,
        params.title?.trim() || cur.title,
        nextCol,
        nextDuration,
        params.matrixSummary?.trim() || cur.matrix_summary,
      ]
    );
    return updated.rows[0];
  }

  async deleteExamSession(tx: SqlClient, actor: AuthTokenPayload, examId: string) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền xóa ca kiểm tra.");
    }
    const existing = await tx.query(`SELECT * FROM public.exam_sessions WHERE exam_id = $1 LIMIT 1`, [examId]);
    if (!existing.rows[0]) {
      throw new Error("Không tìm thấy ca kiểm tra cần xóa.");
    }
    const cur = existing.rows[0];
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, cur.class_id, cur.subject_code);
    }

    await tx.query(`DELETE FROM public.gb_proposed_scores WHERE exam_id = $1`, [examId]);
    await tx.query(`DELETE FROM public.exam_attempts WHERE exam_id = $1`, [examId]);
    await tx.query(`DELETE FROM public.exam_sessions WHERE exam_id = $1`, [examId]);
    return { removedExamId: examId };
  }
}

export const examAndSmartClassroomService = new ExamAndSmartClassroomService();
