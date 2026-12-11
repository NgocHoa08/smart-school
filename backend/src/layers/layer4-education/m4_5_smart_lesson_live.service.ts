import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import type { SmartLessonSlide, SmartSlideType } from "../layer5-governed-ai-bi/m5_1_2_governed_ai.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const TEACHER_DECK_ROLES = [
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
];

function parseSlidesJson(raw: unknown): SmartLessonSlide[] {
  if (Array.isArray(raw)) return raw as SmartLessonSlide[];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as SmartLessonSlide[];
    } catch {
      return [];
    }
  }
  return [];
}

function isQuizSlide(slide: SmartLessonSlide | undefined | null): boolean {
  if (!slide) return false;
  return slide.type === "QUIZ_MCQ" || slide.type === "QUIZ_TRUE_FALSE" || slide.type === "POLL";
}

function normalizeSlides(rawSlides: any[]): SmartLessonSlide[] {
  if (!Array.isArray(rawSlides)) return [];
  return rawSlides.map((raw, idx): SmartLessonSlide => {
    const type: SmartSlideType = ["CONTENT", "QUIZ_MCQ", "QUIZ_TRUE_FALSE", "POLL"].includes(raw?.type)
      ? raw.type
      : "CONTENT";
    const slideId = String(raw?.slideId || `slide-${idx + 1}`).trim().slice(0, 60);
    const title = String(raw?.title || `Slide ${idx + 1}`).trim();

    if (type === "CONTENT") {
      return {
        slideId,
        orderIndex: idx,
        type,
        title,
        subtitle: raw?.subtitle ? String(raw.subtitle).trim() : "",
        bulletPoints: Array.isArray(raw?.bulletPoints)
          ? raw.bulletPoints.map((b: any) => String(b || "").trim()).filter(Boolean)
          : [],
        exampleBox: raw?.exampleBox ? String(raw.exampleBox).trim() : "",
        teacherNotes: raw?.teacherNotes ? String(raw.teacherNotes).trim() : "",
        imageDataUrl: typeof raw?.imageDataUrl === "string" && raw.imageDataUrl.trim() ? raw.imageDataUrl.trim() : null,
      };
    }

    const defaultOpts =
      type === "QUIZ_TRUE_FALSE"
        ? ["Đúng", "Sai"]
        : ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"];
    const options = Array.isArray(raw?.options)
      ? raw.options.map((o: any) => String(o || "").trim()).filter(Boolean).slice(0, 4)
      : defaultOpts;
    const finalOptions = options.length >= 2 ? options : defaultOpts;
    const correctIdx =
      type === "POLL"
        ? null
        : Math.max(0, Math.min(finalOptions.length - 1, Number(raw?.correctOptionIndex ?? 0) || 0));

    return {
      slideId,
      orderIndex: idx,
      type,
      title,
      questionPrompt: String(raw?.questionPrompt || title).trim(),
      options: finalOptions,
      correctOptionIndex: correctIdx,
      explanation: raw?.explanation ? String(raw.explanation).trim() : "",
      teacherNotes: raw?.teacherNotes ? String(raw.teacherNotes).trim() : "",
      imageDataUrl: typeof raw?.imageDataUrl === "string" && raw.imageDataUrl.trim() ? raw.imageDataUrl.trim() : null,
      timeLimitSeconds: Math.max(10, Math.min(90, Number(raw?.timeLimitSeconds) || 20)),
      basePoints: Math.max(100, Math.min(2000, Number(raw?.basePoints) || 1000)),
    };
  });
}

function generateJoinCode(): string {
  const digits = Math.floor(100 + Math.random() * 900);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const c1 = chars[Math.floor(Math.random() * chars.length)];
  const c2 = chars[Math.floor(Math.random() * chars.length)];
  return `THS-${c1}${c2}${digits}`;
}

/**
 * Module M4.5 — Bài giảng Thông minh AI, Trình chiếu TV/Máy chiếu & Mini-game Tương tác kiểu Quizizz
 */
export class SmartLessonLiveService {
  private assertTeacherCanManage(actor: AuthTokenPayload, actionLabel: string) {
    if (!TEACHER_DECK_ROLES.includes(actor.primary_role)) {
      throw new Error(
        `RBAC_DENIED (M4.5): Chỉ Giáo viên, Tổ trưởng, Ban Giám hiệu hoặc Admin mới có quyền ${actionLabel}.`
      );
    }
  }

  async listWorkspaceDecksAndSessions(tx: SqlClient, actor: AuthTokenPayload) {
    const role = actor.primary_role;

    if (role === "STUDENT") {
      const stuRes = await tx.query<{ student_id: string; current_class_id: string | null }>(
        `SELECT student_id, current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      );
      const student = stuRes.rows[0];
      if (!student?.current_class_id) {
        return { decks: [], activeSessions: [], recentSessions: [] };
      }

      const [activeRes, recentRes, decksRes] = await Promise.all([
        tx.query(
          `SELECT s.*, d.title AS deck_title, d.subject_code, d.topic_gdpt2018,
                  CASE WHEN jsonb_typeof(d.slides_json) = 'array' THEN jsonb_array_length(d.slides_json) ELSE 0 END AS slide_count,
                  c.class_name, u.full_name AS teacher_name,
                  ts.day_of_week, ts.period_no, ts.room_code
           FROM public.smart_lesson_sessions s
           JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
           JOIN public.sis_classes c ON c.class_id = s.class_id
           JOIN public.iam_users u ON u.user_id = s.teacher_id
           LEFT JOIN public.sis_timetable_slots ts ON ts.slot_id = s.timetable_slot_id
           WHERE s.class_id = $1 AND s.status = 'LIVE'
           ORDER BY s.started_at DESC`,
          [student.current_class_id]
        ),
        tx.query(
          `SELECT s.*, d.title AS deck_title, d.subject_code,
                  c.class_name, u.full_name AS teacher_name,
                  (SELECT COALESCE(SUM(r.points_earned), 0)::int FROM public.smart_lesson_responses r
                   WHERE r.session_id = s.session_id AND r.student_id = $2) AS my_total_points,
                  (SELECT COUNT(*)::int FROM public.smart_lesson_responses r
                   WHERE r.session_id = s.session_id AND r.student_id = $2 AND r.is_correct = true) AS my_correct_count
           FROM public.smart_lesson_sessions s
           JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
           JOIN public.sis_classes c ON c.class_id = s.class_id
           JOIN public.iam_users u ON u.user_id = s.teacher_id
           WHERE s.class_id = $1 AND s.status = 'ENDED'
           ORDER BY s.ended_at DESC NULLS LAST
           LIMIT 12`,
          [student.current_class_id, student.student_id]
        ),
        tx.query(
          `SELECT d.deck_id, d.class_id, d.subject_code, d.timetable_slot_id, d.title, d.topic_gdpt2018,
                  d.objectives, d.ai_generated, d.updated_at, c.class_name, u.full_name AS author_name,
                  CASE WHEN jsonb_typeof(d.slides_json) = 'array' THEN jsonb_array_length(d.slides_json) ELSE 0 END AS slide_count
           FROM public.smart_lesson_decks d
           JOIN public.sis_classes c ON c.class_id = d.class_id
           JOIN public.iam_users u ON u.user_id = d.author_id
           WHERE d.class_id = $1 AND d.status = 'READY'
           ORDER BY d.updated_at DESC
           LIMIT 20`,
          [student.current_class_id]
        ),
      ]);

      return {
        decks: decksRes.rows,
        activeSessions: activeRes.rows,
        recentSessions: recentRes.rows,
      };
    }

    const isSchoolWide = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(role);
    const isHomeroomOnly = role === "HOMEROOM_TEACHER";

    const decksQuery = isSchoolWide
      ? tx.query(
          `SELECT d.*, c.class_name, c.grade_level, u.full_name AS author_name,
                  ts.day_of_week, ts.period_no, ts.room_code,
                  (SELECT s.session_id FROM public.smart_lesson_sessions s
                   WHERE s.deck_id = d.deck_id AND s.status = 'LIVE' ORDER BY s.started_at DESC LIMIT 1) AS active_session_id
           FROM public.smart_lesson_decks d
           JOIN public.sis_classes c ON c.class_id = d.class_id
           JOIN public.iam_users u ON u.user_id = d.author_id
           LEFT JOIN public.sis_timetable_slots ts ON ts.slot_id = d.timetable_slot_id
           WHERE d.status <> 'ARCHIVED'
           ORDER BY d.updated_at DESC
           LIMIT 60`
        )
      : isHomeroomOnly
        ? tx.query(
            `SELECT d.*, c.class_name, c.grade_level, u.full_name AS author_name,
                    ts.day_of_week, ts.period_no, ts.room_code,
                    (SELECT s.session_id FROM public.smart_lesson_sessions s
                     WHERE s.deck_id = d.deck_id AND s.status = 'LIVE' ORDER BY s.started_at DESC LIMIT 1) AS active_session_id
             FROM public.smart_lesson_decks d
             JOIN public.sis_classes c ON c.class_id = d.class_id
             JOIN public.iam_users u ON u.user_id = d.author_id
             LEFT JOIN public.sis_timetable_slots ts ON ts.slot_id = d.timetable_slot_id
             WHERE d.status <> 'ARCHIVED'
               AND (d.author_id = $1 OR c.homeroom_teacher_id = $1)
             ORDER BY d.updated_at DESC
             LIMIT 60`,
            [actor.sub]
          )
        : tx.query(
            `SELECT d.*, c.class_name, c.grade_level, u.full_name AS author_name,
                    ts.day_of_week, ts.period_no, ts.room_code,
                    (SELECT s.session_id FROM public.smart_lesson_sessions s
                     WHERE s.deck_id = d.deck_id AND s.status = 'LIVE' ORDER BY s.started_at DESC LIMIT 1) AS active_session_id
             FROM public.smart_lesson_decks d
             JOIN public.sis_classes c ON c.class_id = d.class_id
             JOIN public.iam_users u ON u.user_id = d.author_id
             LEFT JOIN public.sis_timetable_slots ts ON ts.slot_id = d.timetable_slot_id
             WHERE d.status <> 'ARCHIVED'
               AND (
                 d.author_id = $1
                 OR d.class_id IN (SELECT ta.class_id FROM public.sis_teaching_assignments ta WHERE ta.teacher_id = $1 AND ta.active = true)
               )
             ORDER BY d.updated_at DESC
             LIMIT 60`,
            [actor.sub]
          );

    const sessionsQuery = isSchoolWide
      ? tx.query(
          `SELECT s.*, d.title AS deck_title, d.subject_code, c.class_name, u.full_name AS teacher_name,
                  (SELECT COUNT(DISTINCT r.student_id)::int FROM public.smart_lesson_responses r WHERE r.session_id = s.session_id) AS participant_count,
                  (SELECT COUNT(*)::int FROM public.smart_lesson_responses r WHERE r.session_id = s.session_id) AS response_count
           FROM public.smart_lesson_sessions s
           JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
           JOIN public.sis_classes c ON c.class_id = s.class_id
           JOIN public.iam_users u ON u.user_id = s.teacher_id
           ORDER BY s.started_at DESC
           LIMIT 30`
        )
      : tx.query(
          `SELECT s.*, d.title AS deck_title, d.subject_code, c.class_name, u.full_name AS teacher_name,
                  (SELECT COUNT(DISTINCT r.student_id)::int FROM public.smart_lesson_responses r WHERE r.session_id = s.session_id) AS participant_count,
                  (SELECT COUNT(*)::int FROM public.smart_lesson_responses r WHERE r.session_id = s.session_id) AS response_count
           FROM public.smart_lesson_sessions s
           JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
           JOIN public.sis_classes c ON c.class_id = s.class_id
           JOIN public.iam_users u ON u.user_id = s.teacher_id
           WHERE s.teacher_id = $1
              OR c.homeroom_teacher_id = $1
           ORDER BY s.started_at DESC
           LIMIT 30`,
          [actor.sub]
        );

    const [decksRes, sessionsRes] = await Promise.all([decksQuery, sessionsQuery]);
    const activeSessions = sessionsRes.rows.filter((s) => s.status === "LIVE");
    const recentSessions = sessionsRes.rows.filter((s) => s.status === "ENDED");

    return {
      decks: decksRes.rows.map((d) => ({ ...d, slides_json: parseSlidesJson(d.slides_json) })),
      activeSessions,
      recentSessions,
    };
  }

  async createDeck(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      classId: string;
      subjectCode: string;
      timetableSlotId?: string | null;
      title: string;
      topicGdpt2018?: string;
      objectives?: string;
      aiGenerated?: boolean;
      aiModelUsed?: string | null;
      slides: SmartLessonSlide[];
      status?: "DRAFT" | "READY";
      attachmentName?: string | null;
      attachmentMime?: string | null;
      attachmentSizeBytes?: number | null;
      attachmentDataUrl?: string | null;
      sourceDocumentExcerpt?: string | null;
    }
  ) {
    this.assertTeacherCanManage(actor, "soạn bài giảng thông minh");
    const classId = (params.classId || "").trim();
    const title = (params.title || "").trim();
    if (!classId || !title) {
      throw new Error("Vui lòng chọn Lớp học và nhập Tên bài giảng.");
    }
    const slides = normalizeSlides(params.slides || []);
    if (slides.length === 0) {
      throw new Error("Bài giảng cần có ít nhất 1 slide kiến thức hoặc câu hỏi Mini-game.");
    }

    const inserted = await tx.query(
      `INSERT INTO public.smart_lesson_decks
        (school_id, class_id, subject_code, timetable_slot_id, author_id, title, topic_gdpt2018, objectives,
         ai_generated, ai_model_used, slides_json, status,
         attachment_name, attachment_mime, attachment_size_bytes, attachment_data_url, source_document_excerpt)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING *`,
      [
        actor.school_id,
        classId,
        (params.subjectCode || "TOAN").trim().toUpperCase(),
        params.timetableSlotId ? String(params.timetableSlotId).trim() : null,
        actor.sub,
        title,
        (params.topicGdpt2018 || title).trim(),
        (params.objectives || "").trim() || null,
        Boolean(params.aiGenerated),
        params.aiModelUsed || null,
        JSON.stringify(slides),
        params.status === "DRAFT" ? "DRAFT" : "READY",
        params.attachmentName ? String(params.attachmentName).trim().slice(0, 240) : null,
        params.attachmentMime ? String(params.attachmentMime).trim().slice(0, 120) : null,
        params.attachmentSizeBytes ? Math.max(0, Number(params.attachmentSizeBytes) || 0) : null,
        params.attachmentDataUrl && typeof params.attachmentDataUrl === "string" ? params.attachmentDataUrl : null,
        params.sourceDocumentExcerpt ? String(params.sourceDocumentExcerpt).trim().slice(0, 4000) : null,
      ]
    );
    const deck = inserted.rows[0];

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SMART_LESSON_DECK_CREATED",
      targetEntity: "smart_lesson_decks",
      targetId: deck.deck_id,
      afterState: {
        title: deck.title,
        classId,
        subjectCode: deck.subject_code,
        slideCount: slides.length,
        aiGenerated: deck.ai_generated,
        timetableSlotId: deck.timetable_slot_id,
      },
      reason: `Tạo bộ bài giảng thông minh & mini-game "${deck.title}"`,
    });

    return { ...deck, slides_json: parseSlidesJson(deck.slides_json) };
  }

  async updateDeck(
    tx: SqlClient,
    actor: AuthTokenPayload,
    deckId: string,
    params: {
      classId?: string;
      subjectCode?: string;
      timetableSlotId?: string | null;
      title?: string;
      topicGdpt2018?: string;
      objectives?: string;
      slides?: SmartLessonSlide[];
      status?: "DRAFT" | "READY" | "ARCHIVED";
      attachmentName?: string | null;
      attachmentMime?: string | null;
      attachmentSizeBytes?: number | null;
      attachmentDataUrl?: string | null;
      sourceDocumentExcerpt?: string | null;
    }
  ) {
    this.assertTeacherCanManage(actor, "chỉnh sửa bài giảng thông minh");
    const curRes = await tx.query(`SELECT * FROM public.smart_lesson_decks WHERE deck_id = $1 LIMIT 1`, [deckId]);
    const cur = curRes.rows[0];
    if (!cur) throw new Error("Không tìm thấy bộ bài giảng cần cập nhật.");

    const isSchoolWide = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role);
    if (!isSchoolWide && cur.author_id !== actor.sub) {
      throw new Error("ABAC_DENIED (M4.5): Chỉ tác giả bài giảng hoặc Ban Giám hiệu mới được chỉnh sửa bài giảng này.");
    }

    const nextSlides = params.slides !== undefined ? normalizeSlides(params.slides) : parseSlidesJson(cur.slides_json);
    const nextAttachmentName =
      params.attachmentName !== undefined
        ? params.attachmentName
          ? String(params.attachmentName).trim().slice(0, 240)
          : null
        : cur.attachment_name;
    const nextAttachmentMime =
      params.attachmentMime !== undefined
        ? params.attachmentMime
          ? String(params.attachmentMime).trim().slice(0, 120)
          : null
        : cur.attachment_mime;
    const nextAttachmentSize =
      params.attachmentSizeBytes !== undefined
        ? params.attachmentSizeBytes
          ? Math.max(0, Number(params.attachmentSizeBytes) || 0)
          : null
        : cur.attachment_size_bytes;
    const nextAttachmentDataUrl =
      params.attachmentDataUrl !== undefined
        ? params.attachmentDataUrl && typeof params.attachmentDataUrl === "string"
          ? params.attachmentDataUrl
          : null
        : cur.attachment_data_url;
    const nextSourceExcerpt =
      params.sourceDocumentExcerpt !== undefined
        ? params.sourceDocumentExcerpt
          ? String(params.sourceDocumentExcerpt).trim().slice(0, 4000)
          : null
        : cur.source_document_excerpt;

    const updated = await tx.query(
      `UPDATE public.smart_lesson_decks
       SET class_id = COALESCE(NULLIF($2, '')::uuid, class_id),
           subject_code = COALESCE(NULLIF($3, ''), subject_code),
           timetable_slot_id = $4,
           title = COALESCE(NULLIF($5, ''), title),
           topic_gdpt2018 = COALESCE($6, topic_gdpt2018),
           objectives = COALESCE($7, objectives),
           slides_json = $8,
           status = COALESCE(NULLIF($9, ''), status),
           attachment_name = $10,
           attachment_mime = $11,
           attachment_size_bytes = $12,
           attachment_data_url = $13,
           source_document_excerpt = $14,
           updated_at = now()
       WHERE deck_id = $1
       RETURNING *`,
      [
        deckId,
        params.classId ? String(params.classId).trim() : "",
        params.subjectCode ? String(params.subjectCode).trim().toUpperCase() : "",
        params.timetableSlotId !== undefined
          ? params.timetableSlotId
            ? String(params.timetableSlotId).trim()
            : null
          : cur.timetable_slot_id,
        params.title ? String(params.title).trim() : "",
        params.topicGdpt2018 !== undefined ? String(params.topicGdpt2018).trim() : cur.topic_gdpt2018,
        params.objectives !== undefined ? String(params.objectives).trim() : cur.objectives,
        JSON.stringify(nextSlides),
        params.status || cur.status,
        nextAttachmentName,
        nextAttachmentMime,
        nextAttachmentSize,
        nextAttachmentDataUrl,
        nextSourceExcerpt,
      ]
    );

    return { ...updated.rows[0], slides_json: parseSlidesJson(updated.rows[0].slides_json) };
  }

  async deleteDeck(tx: SqlClient, actor: AuthTokenPayload, deckId: string) {
    this.assertTeacherCanManage(actor, "xóa bài giảng thông minh");
    const curRes = await tx.query(`SELECT * FROM public.smart_lesson_decks WHERE deck_id = $1 LIMIT 1`, [deckId]);
    const cur = curRes.rows[0];
    if (!cur) throw new Error("Không tìm thấy bài giảng cần xóa.");
    const isSchoolWide = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(actor.primary_role);
    if (!isSchoolWide && cur.author_id !== actor.sub) {
      throw new Error("ABAC_DENIED (M4.5): Bạn chỉ có thể xóa bài giảng do mình biên soạn.");
    }

    await tx.query(`DELETE FROM public.smart_lesson_decks WHERE deck_id = $1`, [deckId]);
    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SMART_LESSON_DECK_DELETED",
      targetEntity: "smart_lesson_decks",
      targetId: deckId,
      beforeState: { title: cur.title },
      reason: `Xóa bộ bài giảng thông minh "${cur.title}"`,
    });
    return { removedDeckId: deckId };
  }

  /**
   * Bắt đầu phiên trình chiếu trực tiếp TV/Máy chiếu (LIVE) và tự đồng bộ cho học sinh lớp đó
   */
  async startLiveSession(
    tx: SqlClient,
    actor: AuthTokenPayload,
    deckId: string,
    params?: { classId?: string; timetableSlotId?: string | null }
  ) {
    this.assertTeacherCanManage(actor, "trình chiếu bài giảng trực tiếp");
    const deckRes = await tx.query(`SELECT * FROM public.smart_lesson_decks WHERE deck_id = $1 LIMIT 1`, [deckId]);
    const deck = deckRes.rows[0];
    if (!deck) throw new Error("Không tìm thấy bộ bài giảng để trình chiếu.");

    const classId = (params?.classId || deck.class_id || "").trim();
    const slotId = params?.timetableSlotId !== undefined ? params.timetableSlotId : deck.timetable_slot_id;

    // Tự động kết thúc phiên LIVE cũ của cùng lớp nếu đang mở
    await tx.query(
      `UPDATE public.smart_lesson_sessions
       SET status = 'ENDED', ended_at = now(), question_state = 'IDLE'
       WHERE class_id = $1 AND status = 'LIVE'`,
      [classId]
    );

    const joinCode = generateJoinCode();
    const created = await tx.query(
      `INSERT INTO public.smart_lesson_sessions
        (school_id, deck_id, class_id, timetable_slot_id, teacher_id, join_code, status, current_slide_index, question_state)
       VALUES ($1, $2, $3, $4, $5, $6, 'LIVE', 0, 'IDLE')
       RETURNING *`,
      [actor.school_id, deckId, classId, slotId || null, actor.sub, joinCode]
    );
    const session = created.rows[0];

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SMART_LESSON_LIVE_STARTED",
      targetEntity: "smart_lesson_sessions",
      targetId: session.session_id,
      afterState: { deckTitle: deck.title, classId, joinCode },
      reason: `Bắt đầu trình chiếu trực tiếp bài giảng "${deck.title}" (Mã phòng: ${joinCode})`,
    });

    return this.getLiveSessionState(tx, actor, session.session_id);
  }

  /**
   * Điều khiển phiên trình chiếu: chuyển slide, mở câu hỏi mini-game, khóa & hiện đáp án, kết thúc buổi học
   */
  async controlLiveSession(
    tx: SqlClient,
    actor: AuthTokenPayload,
    sessionId: string,
    params: {
      action: "SET_SLIDE" | "OPEN_QUESTION" | "REVEAL_ANSWER" | "END_SESSION";
      slideIndex?: number;
    }
  ) {
    this.assertTeacherCanManage(actor, "điều khiển phiên trình chiếu");
    const sessRes = await tx.query(
      `SELECT s.*, d.slides_json
       FROM public.smart_lesson_sessions s
       JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
       WHERE s.session_id = $1 LIMIT 1`,
      [sessionId]
    );
    const sess = sessRes.rows[0];
    if (!sess) throw new Error("Không tìm thấy phiên trình chiếu.");

    const slides: SmartLessonSlide[] = parseSlidesJson(sess.slides_json);
    const maxIdx = Math.max(0, slides.length - 1);

    if (params.action === "SET_SLIDE") {
      const nextIdx = Math.max(0, Math.min(maxIdx, Number(params.slideIndex ?? 0) || 0));
      const nextSlide = slides[nextIdx];
      const autoOpen = isQuizSlide(nextSlide);
      await tx.query(
        `UPDATE public.smart_lesson_sessions
         SET current_slide_index = $2::int,
             question_state = $3::varchar,
             question_opened_at = CASE WHEN $4::boolean THEN now() ELSE NULL END
         WHERE session_id = $1`,
        [sessionId, nextIdx, autoOpen ? "OPEN" : "IDLE", autoOpen]
      );
    } else if (params.action === "OPEN_QUESTION") {
      const curSlide = slides[sess.current_slide_index];
      if (!isQuizSlide(curSlide)) {
        throw new Error("Slide hiện tại không phải là câu hỏi Mini-game.");
      }
      await tx.query(
        `UPDATE public.smart_lesson_sessions
         SET question_state = 'OPEN',
             question_opened_at = now()
         WHERE session_id = $1`,
        [sessionId]
      );
    } else if (params.action === "REVEAL_ANSWER") {
      await tx.query(
        `UPDATE public.smart_lesson_sessions
         SET question_state = 'REVEALED'
         WHERE session_id = $1`,
        [sessionId]
      );
    } else if (params.action === "END_SESSION") {
      await tx.query(
        `UPDATE public.smart_lesson_sessions
         SET status = 'ENDED',
             question_state = 'REVEALED',
             ended_at = now()
         WHERE session_id = $1`,
        [sessionId]
      );
    } else {
      throw new Error("Lệnh điều khiển phiên trình chiếu không hợp lệ.");
    }

    return this.getLiveSessionState(tx, actor, sessionId);
  }

  /**
   * Lấy trạng thái đồng bộ Realtime cho cả Giáo viên (TV/Máy chiếu) và Học sinh (Điện thoại/Tablet)
   * + Chống gian lận (ẩn đáp án đúng khỏi HS khi chưa REVEALED) + Báo cáo Tổng kết đầy đủ!
   */
  async getLiveSessionState(tx: SqlClient, actor: AuthTokenPayload, sessionId: string) {
    const sessRes = await tx.query(
      `SELECT s.*, d.title AS deck_title, d.subject_code, d.topic_gdpt2018, d.objectives, d.slides_json,
              d.attachment_name, d.attachment_mime, d.attachment_size_bytes, d.attachment_data_url,
              c.class_name, c.grade_level, c.room_code,
              u.full_name AS teacher_name,
              ts.day_of_week, ts.period_no
       FROM public.smart_lesson_sessions s
       JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
       JOIN public.sis_classes c ON c.class_id = s.class_id
       JOIN public.iam_users u ON u.user_id = s.teacher_id
       LEFT JOIN public.sis_timetable_slots ts ON ts.slot_id = s.timetable_slot_id
       WHERE s.session_id = $1
       LIMIT 1`,
      [sessionId]
    );
    const sess = sessRes.rows[0];
    if (!sess) throw new Error("Không tìm thấy phiên học tương tác.");

    const isStudent = actor.primary_role === "STUDENT";
    let currentStudentId: string | null = null;
    if (isStudent) {
      const stuCheck = await tx.query<{ student_id: string; current_class_id: string | null }>(
        `SELECT student_id, current_class_id FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      );
      const stu = stuCheck.rows[0];
      if (!stu || stu.current_class_id !== sess.class_id) {
        throw new Error(
          `ABAC_DENIED (M4.5): Phiên bài giảng này thuộc Lớp ${sess.class_name}. Học sinh chỉ được tham gia phiên học của đúng lớp mình.`
        );
      }
      currentStudentId = stu.student_id;
    }

    const rawSlides: SmartLessonSlide[] = parseSlidesJson(sess.slides_json);
    const curIndex = Math.max(0, Math.min(Math.max(0, rawSlides.length - 1), Number(sess.current_slide_index) || 0));
    const currentSlideRaw = rawSlides[curIndex] || null;

    const [classCountRes, responsesRes] = await Promise.all([
      tx.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM public.sis_students WHERE current_class_id = $1 AND lifecycle_status = 'ACTIVE'`,
        [sess.class_id]
      ),
      tx.query<{
        response_id: string;
        slide_id: string;
        student_id: string;
        student_name: string;
        moet_student_code: string;
        selected_option_index: number;
        is_correct: boolean;
        response_time_ms: number;
        streak_count: number;
        points_earned: number;
        answered_at: string;
      }>(
        `SELECT r.*, st.full_name AS student_name, st.moet_student_code
         FROM public.smart_lesson_responses r
         JOIN public.sis_students st ON st.student_id = r.student_id
         WHERE r.session_id = $1
         ORDER BY r.answered_at ASC`,
        [sessionId]
      ),
    ]);

    const totalClassStudents = Number(classCountRes.rows[0]?.cnt || 0);
    const allResponses = responsesRes.rows;

    // 1. Thống kê câu hỏi hiện tại
    const currentSlideResponses = currentSlideRaw
      ? allResponses.filter((r) => r.slide_id === currentSlideRaw.slideId)
      : [];
    const optionCount = currentSlideRaw?.options?.length || 4;
    const optionDistribution = Array.from({ length: optionCount }, (_, idx) => {
      const count = currentSlideResponses.filter((r) => Number(r.selected_option_index) === idx).length;
      return {
        optionIndex: idx,
        count,
        pct: currentSlideResponses.length > 0 ? Math.round((count / currentSlideResponses.length) * 100) : 0,
      };
    });

    const myCurrentResponse = currentStudentId
      ? currentSlideResponses.find((r) => r.student_id === currentStudentId) || null
      : null;

    const myResponsesBySlideId: Record<string, any> = {};
    if (currentStudentId) {
      for (const r of allResponses) {
        if (r.student_id === currentStudentId) {
          myResponsesBySlideId[r.slide_id] = r;
        }
      }
    }

    // 2. Bảng xếp hạng trực tiếp + Thống kê chi tiết từng học sinh
    const quizSlides = rawSlides.filter((s) => s.type === "QUIZ_MCQ" || s.type === "QUIZ_TRUE_FALSE");
    const totalQuizQuestions = quizSlides.length;

    const byStudent = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        moetStudentCode: string;
        totalPoints: number;
        correctCount: number;
        answeredCount: number;
        correctTimeSumMs: number;
        bestStreak: number;
      }
    >();

    for (const r of allResponses) {
      const entry = byStudent.get(r.student_id) || {
        studentId: r.student_id,
        studentName: r.student_name,
        moetStudentCode: r.moet_student_code,
        totalPoints: 0,
        correctCount: 0,
        answeredCount: 0,
        correctTimeSumMs: 0,
        bestStreak: 0,
      };
      entry.totalPoints += Number(r.points_earned || 0);
      entry.answeredCount += 1;
      if (r.is_correct) {
        entry.correctCount += 1;
        entry.correctTimeSumMs += Number(r.response_time_ms || 0);
      }
      if (Number(r.streak_count || 0) > entry.bestStreak) {
        entry.bestStreak = Number(r.streak_count || 0);
      }
      byStudent.set(r.student_id, entry);
    }

    const leaderboard = Array.from(byStudent.values())
      .map((s) => ({
        studentId: s.studentId,
        studentName: s.studentName,
        moetStudentCode: s.moetStudentCode,
        totalPoints: s.totalPoints,
        correctCount: s.correctCount,
        answeredCount: s.answeredCount,
        accuracyPct:
          totalQuizQuestions > 0
            ? Math.min(100, Math.round((s.correctCount / totalQuizQuestions) * 100))
            : s.answeredCount > 0
              ? Math.round((s.correctCount / s.answeredCount) * 100)
              : 0,
        avgCorrectResponseMs: s.correctCount > 0 ? Math.round(s.correctTimeSumMs / s.correctCount) : null,
        bestStreak: s.bestStreak,
      }))
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        return (a.avgCorrectResponseMs ?? 999999) - (b.avgCorrectResponseMs ?? 999999);
      })
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    // 3. Các danh hiệu tổng kết nổi bật: Đúng nhiều nhất, Nhanh nhất, Chuỗi đúng dài nhất
    const mostAccurate =
      leaderboard.length > 0
        ? [...leaderboard].sort((a, b) => b.correctCount - a.correctCount || b.totalPoints - a.totalPoints)[0]
        : null;

    const fastestCandidates = leaderboard.filter((s) => s.correctCount > 0 && s.avgCorrectResponseMs !== null);
    const fastestResponder =
      fastestCandidates.length > 0
        ? [...fastestCandidates].sort(
            (a, b) => (a.avgCorrectResponseMs ?? 999999) - (b.avgCorrectResponseMs ?? 999999)
          )[0]
        : null;

    const bestStreakStudent =
      leaderboard.length > 0
        ? [...leaderboard].sort((a, b) => b.bestStreak - a.bestStreak || b.totalPoints - a.totalPoints)[0]
        : null;

    // 4. Phân tích từng câu hỏi (tìm câu lớp sai nhiều nhất để GV giảng lại)
    const questionBreakdown = rawSlides
      .filter((s) => isQuizSlide(s))
      .map((q) => {
        const qRes = allResponses.filter((r) => r.slide_id === q.slideId);
        const correctCnt = qRes.filter((r) => r.is_correct).length;
        const wrongCnt = qRes.length - correctCnt;
        const avgMs =
          qRes.length > 0
            ? Math.round(qRes.reduce((acc, r) => acc + Number(r.response_time_ms || 0), 0) / qRes.length)
            : 0;
        const correctPct = qRes.length > 0 ? Math.round((correctCnt / qRes.length) * 100) : 0;
        return {
          slideId: q.slideId,
          orderIndex: q.orderIndex,
          type: q.type,
          title: q.title,
          questionPrompt: q.questionPrompt || q.title,
          totalAnswers: qRes.length,
          correctCount: correctCnt,
          wrongCount: wrongCnt,
          correctPct,
          avgResponseMs: avgMs,
        };
      });

    const gradedQuestions = questionBreakdown.filter((q) => q.type !== "POLL" && q.totalAnswers > 0);
    const hardestQuestion =
      gradedQuestions.length > 0
        ? [...gradedQuestions].sort((a, b) => a.correctPct - b.correctPct || b.wrongCount - a.wrongCount)[0]
        : null;

    // 5. Ẩn đáp án đúng & giải thích với Học sinh khi câu hỏi CHƯA REVEALED và học sinh CHƯA nộp câu đó (Chống gian lận!)
    const shouldHideAnswer = isStudent && sess.status === "LIVE" && sess.question_state !== "REVEALED";
    const sanitizeSlideForClient = (slide: SmartLessonSlide | null): SmartLessonSlide | null => {
      if (!slide) return null;
      if (!isStudent) return slide;
      const alreadyAnswered = Boolean(myResponsesBySlideId[slide.slideId]);
      const isCurrentRevealed =
        sess.status === "ENDED" ||
        (sess.question_state === "REVEALED" && currentSlideRaw && slide.slideId === currentSlideRaw.slideId);
      const cloned: SmartLessonSlide = {
        ...slide,
        teacherNotes: undefined, // Học sinh không xem giáo trình riêng của giáo viên
      };
      if (isQuizSlide(cloned) && !alreadyAnswered && !isCurrentRevealed) {
        cloned.correctOptionIndex = null;
        cloned.explanation = undefined;
      }
      return cloned;
    };

    const sanitizedQuizSlides = rawSlides
      .filter((s) => isQuizSlide(s))
      .map((s) => sanitizeSlideForClient(s))
      .filter(Boolean);

    const serverNowMs = Date.now();
    const openedAtMs = sess.question_opened_at ? new Date(sess.question_opened_at).getTime() : null;
    const timeLimitSec = Number(currentSlideRaw?.timeLimitSeconds || 20);
    const remainingSeconds =
      sess.question_state === "OPEN" && openedAtMs
        ? Math.max(0, Math.ceil((openedAtMs + timeLimitSec * 1000 - serverNowMs) / 1000))
        : 0;

    return {
      session: {
        session_id: sess.session_id,
        deck_id: sess.deck_id,
        deck_title: sess.deck_title,
        subject_code: sess.subject_code,
        topic_gdpt2018: sess.topic_gdpt2018,
        class_id: sess.class_id,
        class_name: sess.class_name,
        grade_level: sess.grade_level,
        room_code: sess.room_code,
        teacher_name: sess.teacher_name,
        day_of_week: sess.day_of_week,
        period_no: sess.period_no,
        join_code: sess.join_code,
        status: sess.status,
        current_slide_index: curIndex,
        total_slides: rawSlides.length,
        question_state: sess.question_state,
        question_opened_at: sess.question_opened_at,
        started_at: sess.started_at,
        ended_at: sess.ended_at,
        attachment_name: sess.attachment_name || null,
        attachment_mime: sess.attachment_mime || null,
        attachment_size_bytes: sess.attachment_size_bytes || null,
        attachment_data_url: sess.attachment_data_url || null,
      },
      serverNowMs,
      remainingSeconds,
      currentSlide: sanitizeSlideForClient(currentSlideRaw),
      quizSlides: sanitizedQuizSlides,
      slidesOutline: rawSlides.map((s) => ({
        slideId: s.slideId,
        orderIndex: s.orderIndex,
        type: s.type,
        title: s.title,
      })),
      liveStats: {
        totalClassStudents,
        participantCount: byStudent.size,
        currentAnsweredCount: currentSlideResponses.length,
        optionDistribution:
          isStudent && shouldHideAnswer ? [] : optionDistribution,
      },
      myCurrentResponse,
      myResponsesBySlideId,
      mySummary: currentStudentId ? leaderboard.find((l) => l.studentId === currentStudentId) || null : null,
      leaderboard,
      summary: {
        totalQuizQuestions,
        podiumTop3: leaderboard.slice(0, 3),
        mostAccurate,
        fastestResponder,
        bestStreakStudent,
        hardestQuestion,
        questionBreakdown,
      },
    };
  }

  /**
   * Học sinh nộp câu trả lời Mini-game kiểu Quizizz -> Tính tốc độ (ms), streak và điểm thưởng trên Server
   */
  async submitStudentAnswer(
    tx: SqlClient,
    actor: AuthTokenPayload,
    sessionId: string,
    params: { slideId?: string; selectedOptionIndex: number; clientElapsedMs?: number }
  ) {
    if (actor.primary_role !== "STUDENT") {
      throw new Error("RBAC_DENIED (M4.5): Chỉ tài khoản Học sinh mới có thể gửi câu trả lời Mini-game.");
    }

    const [stuRes, sessRes] = await Promise.all([
      tx.query<{ student_id: string; current_class_id: string | null; full_name: string }>(
        `SELECT student_id, current_class_id, full_name FROM public.sis_students WHERE user_id = $1 LIMIT 1`,
        [actor.sub]
      ),
      tx.query(
        `SELECT s.*, d.slides_json
         FROM public.smart_lesson_sessions s
         JOIN public.smart_lesson_decks d ON d.deck_id = s.deck_id
         WHERE s.session_id = $1 LIMIT 1`,
        [sessionId]
      ),
    ]);

    const stu = stuRes.rows[0];
    const sess = sessRes.rows[0];
    if (!stu) throw new Error("Không tìm thấy hồ sơ học sinh cho tài khoản đang đăng nhập.");
    if (!sess) throw new Error("Không tìm thấy phiên học trực tiếp.");
    if (stu.current_class_id !== sess.class_id) {
      throw new Error("ABAC_DENIED (M4.5): Bạn chỉ có thể tham gia Mini-game của đúng lớp mình đang học.");
    }
    if (sess.status !== "LIVE") {
      throw new Error("Phiên bài giảng đã kết thúc — không thể gửi thêm câu trả lời.");
    }

    const slides: SmartLessonSlide[] = parseSlidesJson(sess.slides_json);
    const currentSlide = slides[Number(sess.current_slide_index) || 0];
    const targetSlide = params.slideId
      ? slides.find((s) => s.slideId === params.slideId)
      : currentSlide;

    if (!targetSlide || !isQuizSlide(targetSlide)) {
      throw new Error("Slide được chọn không phải là câu hỏi Mini-game.");
    }

    const isOnCurrentTeacherQuiz = currentSlide && targetSlide.slideId === currentSlide.slideId;
    if (isOnCurrentTeacherQuiz && sess.question_state === "REVEALED") {
      throw new Error("Giáo viên đã khóa và công bố đáp án cho câu hỏi này.");
    }

    const selectedIdx = Number(params.selectedOptionIndex);
    const maxOptIdx = (targetSlide.options?.length || 4) - 1;
    if (!Number.isInteger(selectedIdx) || selectedIdx < 0 || selectedIdx > maxOptIdx) {
      throw new Error("Đáp án chọn không hợp lệ.");
    }

    // Kiểm tra đã trả lời câu này chưa
    const dupCheck = await tx.query(
      `SELECT response_id FROM public.smart_lesson_responses
       WHERE session_id = $1 AND slide_id = $2 AND student_id = $3 LIMIT 1`,
      [sessionId, targetSlide.slideId, stu.student_id]
    );
    if (dupCheck.rows[0]) {
      throw new Error("Bạn đã gửi đáp án cho câu hỏi này rồi.");
    }

    const timeLimitMs = Math.max(10, Number(targetSlide.timeLimitSeconds || 20)) * 1000;
    let responseTimeMs = 1500;
    if (isOnCurrentTeacherQuiz && sess.question_state === "OPEN" && sess.question_opened_at) {
      const openedAtMs = new Date(sess.question_opened_at).getTime();
      responseTimeMs = Math.max(150, Date.now() - openedAtMs);
    } else if (params.clientElapsedMs !== undefined && Number.isFinite(Number(params.clientElapsedMs))) {
      responseTimeMs = Math.max(400, Math.min(timeLimitMs, Math.round(Number(params.clientElapsedMs))));
    }
    const withinTime =
      !(isOnCurrentTeacherQuiz && sess.question_state === "OPEN") || responseTimeMs <= timeLimitMs + 2500;

    // Tính streak hiện tại của học sinh trong phiên này
    const prevRes = await tx.query<{ is_correct: boolean; streak_count: number }>(
      `SELECT is_correct, streak_count
       FROM public.smart_lesson_responses
       WHERE session_id = $1 AND student_id = $2
       ORDER BY answered_at DESC
       LIMIT 1`,
      [sessionId, stu.student_id]
    );
    const prevStreak = prevRes.rows[0]?.is_correct ? Number(prevRes.rows[0].streak_count || 0) : 0;

    let isCorrect = false;
    let streakCount = 0;
    let pointsEarned = 0;

    if (targetSlide.type === "POLL") {
      isCorrect = true;
      streakCount = prevStreak;
      pointsEarned = 500;
    } else {
      isCorrect = withinTime && selectedIdx === Number(targetSlide.correctOptionIndex);
      if (isCorrect) {
        streakCount = prevStreak + 1;
        const speedRatio = Math.max(0, Math.min(1, 1 - responseTimeMs / timeLimitMs));
        const speedBonus = Math.round(speedRatio * 500);
        const streakBonus = Math.min(Math.max(0, streakCount - 1), 5) * 100;
        pointsEarned = 500 + speedBonus + streakBonus;
      } else {
        streakCount = 0;
        pointsEarned = 0;
      }
    }

    const saved = await tx.query(
      `INSERT INTO public.smart_lesson_responses
        (school_id, session_id, slide_id, student_id, selected_option_index, is_correct,
         response_time_ms, streak_count, points_earned)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        actor.school_id,
        sessionId,
        targetSlide.slideId,
        stu.student_id,
        selectedIdx,
        isCorrect,
        responseTimeMs,
        streakCount,
        pointsEarned,
      ]
    );

    return {
      response: saved.rows[0],
      correctOptionIndex: targetSlide.type === "POLL" ? null : targetSlide.correctOptionIndex,
      explanation: targetSlide.explanation || "",
      feedback:
        targetSlide.type === "POLL"
          ? `Đã ghi nhận ý kiến bình chọn! +${pointsEarned} điểm tham gia`
          : isCorrect
            ? `Chính xác! +${pointsEarned} điểm · ${(responseTimeMs / 1000).toFixed(1)}s${streakCount >= 2 ? ` · Chuỗi x${streakCount}` : ""}`
            : !withinTime
              ? "Hết thời gian trả lời (0 điểm)"
              : "Chưa chính xác (0 điểm) — Cố gắng ở câu tiếp theo nhé!",
    };
  }

  /**
   * Tùy chọn: Đẩy điểm thưởng Mini-game cho Top học sinh sang Điểm đề xuất (M3.2 gb_proposed_scores)
   */
  async pushTopScoresToGradebook(
    tx: SqlClient,
    actor: AuthTokenPayload,
    sessionId: string,
    params?: { topN?: number; targetColumn?: "tx1" | "tx2" | "tx3" }
  ) {
    this.assertTeacherCanManage(actor, "đẩy điểm Mini-game sang Điểm đề xuất");
    const state = await this.getLiveSessionState(tx, actor, sessionId);
    const topN = Math.max(1, Math.min(50, Number(params?.topN) || 5));
    const targetCol = ["tx1", "tx2", "tx3"].includes(String(params?.targetColumn || ""))
      ? String(params?.targetColumn)
      : "tx1";
    const candidates = state.leaderboard.slice(0, topN);
    if (candidates.length === 0) {
      throw new Error("Chưa có học sinh nào tham gia trả lời Mini-game để đẩy điểm.");
    }

    let pushedCount = 0;
    for (const item of candidates) {
      // Quy đổi điểm đề xuất thang 10 (tối thiểu 8.0 cho Top tham gia xuất sắc, tối đa 10.0)
      const proposedScore = Number(Math.min(10, Math.max(8, 7.5 + (item.accuracyPct / 100) * 2.5)).toFixed(1));
      const existing = await tx.query<{ proposal_id: string }>(
        `SELECT proposal_id FROM public.gb_proposed_scores
         WHERE exam_id = $1 AND student_id = $2 AND status = 'PENDING_TEACHER'
         LIMIT 1`,
        [sessionId, item.studentId]
      );
      if (existing.rows[0]) {
        await tx.query(
          `UPDATE public.gb_proposed_scores
           SET proposed_score = $2, target_column = $3, submitted_at = now()
           WHERE proposal_id = $1`,
          [existing.rows[0].proposal_id, proposedScore, targetCol]
        );
      } else {
        await tx.query(
          `INSERT INTO public.gb_proposed_scores
            (school_id, exam_id, class_id, student_id, subject_code, target_column, proposed_score, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_TEACHER')`,
          [
            actor.school_id,
            sessionId,
            state.session.class_id,
            item.studentId,
            state.session.subject_code,
            targetCol,
            proposedScore,
          ]
        );
      }
      pushedCount++;
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "SMART_LESSON_SCORES_PROPOSED",
      targetEntity: "smart_lesson_sessions",
      targetId: sessionId,
      afterState: { pushedCount, targetCol, deckTitle: state.session.deck_title },
      reason: `Đẩy ${pushedCount} điểm thưởng Mini-game sang hàng chờ Điểm đề xuất (M3.2 · cột ${targetCol.toUpperCase()})`,
    });

    return {
      pushedCount,
      targetColumn: targetCol,
      message: `Đã gửi ${pushedCount} điểm thưởng Mini-game (cột ${targetCol.toUpperCase()}) sang hàng chờ "Điểm đề xuất (M3.2)" để giáo viên duyệt vào Sổ điểm.`,
    };
  }
}

export const smartLessonLiveService = new SmartLessonLiveService();
