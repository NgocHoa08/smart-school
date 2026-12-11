import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

/**
 * Module M3.2 — Sổ điểm Điện tử (Electronic Gradebook — SSoT Điểm số & Nhận xét TT 22/2021)
 */
export class ElectronicGradebookService {
  /**
   * Tính điểm trung bình môn học kỳ chuẩn Thông tư 22/2021/TT-BGDĐT bằng số thập phân chính xác:
   * ĐTBmhk = (Tổng ĐĐGtx + 2 * ĐĐGgk + 3 * ĐĐGck) / (Số ĐĐGtx + 5)
   */
  computeTt22Average(scores: {
    tx1?: number | string | null;
    tx2?: number | string | null;
    tx3?: number | string | null;
    tx4?: number | string | null;
    midterm?: number | string | null;
    final?: number | string | null;
  }): number | null {
    const isPresentNum = (v: unknown): v is number | string =>
      v !== null && v !== undefined && String(v).trim() !== "" && !Number.isNaN(Number(v));

    const txList = [scores.tx1, scores.tx2, scores.tx3, scores.tx4]
      .filter(isPresentNum)
      .map((v) => Number(v));

    if (txList.length === 0 || !isPresentNum(scores.midterm) || !isPresentNum(scores.final)) {
      return null;
    }
    const txSumScaled = txList.reduce((acc, n) => acc + Math.round(n * 100), 0);
    const totalScaled =
      txSumScaled + Math.round(Number(scores.midterm) * 100) * 2 + Math.round(Number(scores.final) * 100) * 3;
    const divisor = txList.length + 5;
    return Math.round(totalScaled / divisor) / 100;
  }

  async getGradebookOverview(tx: SqlClient, actor: AuthTokenPayload, classId?: string, subjectCode?: string) {
    await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
      tx,
      actor,
      "READ_GRADEBOOK",
      "gb_score_entries",
      actor.school_id
    );

    if (actor.primary_role === "STUDENT") {
      const ownEntries = await tx.query(
        `SELECT g.*, s.full_name AS student_name, s.moet_student_code, c.class_name
         FROM public.gb_score_entries g
         JOIN public.sis_students s ON s.student_id = g.student_id
         JOIN public.sis_classes c ON c.class_id = g.class_id
         WHERE s.user_id = $1
           AND ($2::varchar IS NULL OR g.subject_code = $2)
         ORDER BY g.subject_code ASC`,
        [actor.sub, subjectCode || null]
      );
      return {
        entries: ownEntries.rows,
        proposedScores: [],
        unlockRequests: [],
      };
    }

    if (actor.primary_role === "PARENT") {
      const childEntries = await tx.query(
        `SELECT g.*, s.full_name AS student_name, s.moet_student_code, c.class_name
         FROM public.sis_guardian_links gl
         JOIN public.sis_students s ON s.student_id = gl.student_id
         JOIN public.gb_score_entries g ON g.student_id = s.student_id
         JOIN public.sis_classes c ON c.class_id = g.class_id
         WHERE gl.guardian_user_id = $1 AND gl.active = true
         ORDER BY s.moet_student_code, g.subject_code`,
        [actor.sub]
      );
      return {
        entries: childEntries.rows,
        proposedScores: [],
        unlockRequests: [],
      };
    }

    if (actor.primary_role === "HOMEROOM_TEACHER") {
      const [entries, proposals, unlockRequests] = await Promise.all([
        tx.query(
          `SELECT g.*, s.full_name AS student_name, s.moet_student_code, c.class_name
           FROM public.gb_score_entries g
           JOIN public.sis_students s ON s.student_id = g.student_id
           JOIN public.sis_classes c ON c.class_id = g.class_id
           WHERE s.lifecycle_status = 'ACTIVE'
             AND (
               c.homeroom_teacher_id = $1
               OR EXISTS (
                 SELECT 1 FROM public.sis_teaching_assignments ta
                 WHERE ta.class_id = g.class_id
                   AND ta.subject_code = g.subject_code
                   AND ta.teacher_id = $1
                   AND ta.active = true
               )
             )
             AND ($2::uuid IS NULL OR g.class_id = $2)
             AND ($3::varchar IS NULL OR g.subject_code = $3)
           ORDER BY s.moet_student_code, g.subject_code`,
          [actor.sub, classId || null, subjectCode || null]
        ),
        tx.query(
          `SELECT p.*, s.full_name AS student_name, s.moet_student_code,
                  COALESCE(e.title, la.title, 'Bài đánh giá trực tuyến') AS exam_title
           FROM public.gb_proposed_scores p
           JOIN public.sis_students s ON s.student_id = p.student_id
           JOIN public.sis_classes c ON c.class_id = p.class_id
           LEFT JOIN public.exam_sessions e ON e.exam_id = p.exam_id
           LEFT JOIN public.lms_assignments la ON la.assignment_id = p.exam_id
           WHERE c.homeroom_teacher_id = $1
              OR EXISTS (
                SELECT 1 FROM public.sis_teaching_assignments ta
                WHERE ta.class_id = p.class_id
                  AND ta.subject_code = p.subject_code
                  AND ta.teacher_id = $1
                  AND ta.active = true
              )
           ORDER BY p.submitted_at DESC`,
          [actor.sub]
        ),
        tx.query(
          `SELECT u.*, s.full_name AS student_name, g.subject_code, g.class_id, c.class_name, usr.full_name AS requester_name
           FROM public.gb_unlock_requests u
           JOIN public.gb_score_entries g ON g.entry_id = u.entry_id
           JOIN public.sis_students s ON s.student_id = g.student_id
           JOIN public.sis_classes c ON c.class_id = g.class_id
           JOIN public.iam_users usr ON usr.user_id = u.requested_by
           WHERE c.homeroom_teacher_id = $1 OR u.requested_by = $1
           ORDER BY u.created_at DESC`,
          [actor.sub]
        ),
      ]);

      return {
        entries: entries.rows,
        proposedScores: proposals.rows,
        unlockRequests: unlockRequests.rows,
      };
    }

    if (actor.primary_role === "SUBJECT_TEACHER") {
      const [entries, proposals, unlockRequests] = await Promise.all([
        tx.query(
          `SELECT g.*, s.full_name AS student_name, s.moet_student_code, c.class_name
           FROM public.gb_score_entries g
           JOIN public.sis_students s ON s.student_id = g.student_id
           JOIN public.sis_classes c ON c.class_id = g.class_id
           WHERE s.lifecycle_status = 'ACTIVE'
             AND EXISTS (
               SELECT 1 FROM public.sis_teaching_assignments ta
               WHERE ta.class_id = g.class_id
                 AND ta.subject_code = g.subject_code
                 AND ta.teacher_id = $1
                 AND ta.active = true
             )
             AND ($2::uuid IS NULL OR g.class_id = $2)
             AND ($3::varchar IS NULL OR g.subject_code = $3)
           ORDER BY s.moet_student_code, g.subject_code`,
          [actor.sub, classId || null, subjectCode || null]
        ),
        tx.query(
          `SELECT p.*, s.full_name AS student_name, s.moet_student_code,
                  COALESCE(e.title, la.title, 'Bài đánh giá trực tuyến') AS exam_title
           FROM public.gb_proposed_scores p
           JOIN public.sis_students s ON s.student_id = p.student_id
           LEFT JOIN public.exam_sessions e ON e.exam_id = p.exam_id
           LEFT JOIN public.lms_assignments la ON la.assignment_id = p.exam_id
           WHERE s.lifecycle_status = 'ACTIVE'
             AND EXISTS (
               SELECT 1 FROM public.sis_teaching_assignments ta
               WHERE ta.class_id = p.class_id
                 AND ta.subject_code = p.subject_code
                 AND ta.teacher_id = $1
                 AND ta.active = true
             )
           ORDER BY p.submitted_at DESC`,
          [actor.sub]
        ),
        tx.query(
          `SELECT u.*, s.full_name AS student_name, g.subject_code, g.class_id, c.class_name, usr.full_name AS requester_name
           FROM public.gb_unlock_requests u
           JOIN public.gb_score_entries g ON g.entry_id = u.entry_id
           JOIN public.sis_students s ON s.student_id = g.student_id
           JOIN public.sis_classes c ON c.class_id = g.class_id
           JOIN public.iam_users usr ON usr.user_id = u.requested_by
           WHERE s.lifecycle_status = 'ACTIVE' AND u.requested_by = $1
           ORDER BY u.created_at DESC`,
          [actor.sub]
        ),
      ]);
      return {
        entries: entries.rows,
        proposedScores: proposals.rows,
        unlockRequests: unlockRequests.rows,
      };
    }

    const [entries, proposals, unlockRequests] = await Promise.all([
      tx.query(
        `SELECT g.*, s.full_name AS student_name, s.moet_student_code, c.class_name
         FROM public.gb_score_entries g
         JOIN public.sis_students s ON s.student_id = g.student_id
         JOIN public.sis_classes c ON c.class_id = g.class_id
         WHERE s.lifecycle_status = 'ACTIVE'
           AND ($1::uuid IS NULL OR g.class_id = $1)
           AND ($2::varchar IS NULL OR g.subject_code = $2)
         ORDER BY s.moet_student_code, g.subject_code`,
        [classId || null, subjectCode || null]
      ),
      tx.query(
        `SELECT p.*, s.full_name AS student_name, s.moet_student_code,
                COALESCE(e.title, la.title, 'Bài đánh giá trực tuyến') AS exam_title
         FROM public.gb_proposed_scores p
         JOIN public.sis_students s ON s.student_id = p.student_id
         LEFT JOIN public.exam_sessions e ON e.exam_id = p.exam_id
         LEFT JOIN public.lms_assignments la ON la.assignment_id = p.exam_id
         WHERE s.lifecycle_status = 'ACTIVE'
         ORDER BY p.submitted_at DESC`
      ),
      tx.query(
        `SELECT u.*, s.full_name AS student_name, g.subject_code, g.class_id, c.class_name, usr.full_name AS requester_name
         FROM public.gb_unlock_requests u
         JOIN public.gb_score_entries g ON g.entry_id = u.entry_id
         JOIN public.sis_students s ON s.student_id = g.student_id
         JOIN public.sis_classes c ON c.class_id = g.class_id
         JOIN public.iam_users usr ON usr.user_id = u.requested_by
         WHERE s.lifecycle_status = 'ACTIVE'
         ORDER BY u.created_at DESC`
      ),
    ]);

    return {
      entries: entries.rows,
      proposedScores: proposals.rows,
      unlockRequests: unlockRequests.rows,
    };
  }

  async updateScoreEntry(
    tx: SqlClient,
    actor: AuthTokenPayload,
    entryId: string,
    patch: {
      tx1?: number | null;
      tx2?: number | null;
      tx3?: number | null;
      tx4?: number | null;
      midterm_score?: number | null;
      final_score?: number | null;
      teacher_comment?: string | null;
      reason?: string;
    }
  ) {
    const existingRes = await tx.query(`SELECT * FROM public.gb_score_entries WHERE entry_id = $1`, [entryId]);
    const existing = existingRes.rows[0];
    if (!existing) throw new Error("Không tìm thấy dòng điểm.");

    // Kiểm tra ABAC nghiêm ngặt (M2.4): Chặn SCHOOL_ADMIN & kiểm tra đúng GVBM dạy lớp-môn đó!
    await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, existing.class_id, existing.subject_code);

    if (existing.lock_status !== "OPEN") {
      throw new Error(
        "GRADEBOOK_LOCKED (M3.2): Sổ điểm đã khóa! Bắt buộc gửi 'Phiếu đề nghị mở khóa sửa điểm' trình Hiệu trưởng phê duyệt."
      );
    }

    const normalizeScore = (k: string, val: number | null | undefined, fallback: any) => {
      if (val === undefined) return fallback;
      if (val === null || String(val).trim() === "") return null;
      const num = Number(val);
      if (Number.isNaN(num) || num < 0 || num > 10) {
        throw new Error(`Điểm số cột ${k} phải nằm trong thang điểm từ 0.0 đến 10.0.`);
      }
      return Math.round(num * 100) / 100;
    };

    const nextScores = {
      tx1: normalizeScore("tx1", patch.tx1, existing.tx1),
      tx2: normalizeScore("tx2", patch.tx2, existing.tx2),
      tx3: normalizeScore("tx3", patch.tx3, existing.tx3),
      tx4: normalizeScore("tx4", patch.tx4, existing.tx4),
      midterm: normalizeScore("midterm_score", patch.midterm_score, existing.midterm_score),
      final: normalizeScore("final_score", patch.final_score, existing.final_score),
    };
    const avg = this.computeTt22Average(nextScores);
    const nextComment = patch.teacher_comment !== undefined ? patch.teacher_comment : existing.teacher_comment;

    const updatedRes = await tx.query(
      `UPDATE public.gb_score_entries
       SET tx1 = $2, tx2 = $3, tx3 = $4, tx4 = $5,
           midterm_score = $6, final_score = $7, semester_avg = $8,
           teacher_comment = $9,
           version_no = version_no + 1,
           updated_by = $10,
           updated_at = now()
       WHERE entry_id = $1
       RETURNING *`,
      [
        entryId,
        nextScores.tx1,
        nextScores.tx2,
        nextScores.tx3,
        nextScores.tx4,
        nextScores.midterm,
        nextScores.final,
        avg,
        nextComment,
        actor.sub,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "GRADEBOOK_SCORE_UPDATED",
      targetEntity: "gb_score_entries",
      targetId: entryId,
      beforeState: {
        tx4: existing.tx4,
        midterm: existing.midterm_score,
        final: existing.final_score,
        avg: existing.semester_avg,
      },
      afterState: {
        tx4: nextScores.tx4,
        midterm: nextScores.midterm,
        final: nextScores.final,
        avg,
      },
      reason: patch.reason || "Cập nhật điểm đánh giá thường xuyên/định kỳ theo quy chế TT 22/2021",
    });

    return updatedRes.rows[0];
  }

  /**
   * GVBM rà soát và chấp nhận "Điểm đề xuất" từ Khảo thí M4.3 vào Sổ điểm chính thức
   */
  async acceptProposedScore(tx: SqlClient, actor: AuthTokenPayload, proposalId: string) {
    const propRes = await tx.query(`SELECT * FROM public.gb_proposed_scores WHERE proposal_id = $1`, [proposalId]);
    const prop = propRes.rows[0];
    if (!prop) throw new Error("Không tìm thấy Điểm đề xuất.");
    if (prop.status !== "PENDING_TEACHER") {
      throw new Error("Điểm đề xuất này đã được xử lý trước đó.");
    }

    await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, prop.class_id, prop.subject_code);

    const entryRes = await tx.query(
      `SELECT entry_id FROM public.gb_score_entries
       WHERE class_id = $1 AND student_id = $2 AND subject_code = $3 LIMIT 1`,
      [prop.class_id, prop.student_id, prop.subject_code]
    );
    if (!entryRes.rows[0]) throw new Error("Chưa khởi tạo dòng sổ điểm cho học sinh này.");

    await tx.query(
      `UPDATE public.gb_proposed_scores
       SET status = 'ACCEPTED', reviewed_by = $2, reviewed_at = now()
       WHERE proposal_id = $1`,
      [proposalId, actor.sub]
    );

    const dynamicPatch: Record<string, any> = {
      [prop.target_column]: Number(prop.proposed_score),
      reason: `Chấp nhận Điểm đề xuất (${prop.proposed_score}) từ bài đánh giá vào cột ${prop.target_column}`,
    };

    return this.updateScoreEntry(tx, actor, entryRes.rows[0].entry_id, dynamicPatch);
  }

  async rejectProposedScore(tx: SqlClient, actor: AuthTokenPayload, proposalId: string) {
    const propRes = await tx.query(`SELECT * FROM public.gb_proposed_scores WHERE proposal_id = $1`, [proposalId]);
    const prop = propRes.rows[0];
    if (!prop) throw new Error("Không tìm thấy Điểm đề xuất.");
    if (prop.status !== "PENDING_TEACHER") {
      throw new Error("Điểm đề xuất này đã được xử lý trước đó.");
    }

    await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, prop.class_id, prop.subject_code);

    const res = await tx.query(
      `UPDATE public.gb_proposed_scores
       SET status = 'REJECTED', reviewed_by = $2, reviewed_at = now()
       WHERE proposal_id = $1
       RETURNING *`,
      [proposalId, actor.sub]
    );
    return res.rows[0];
  }

  async requestUnlockScoreEntry(
    tx: SqlClient,
    actor: AuthTokenPayload,
    entryId: string,
    params: { newScore?: number; reason: string }
  ) {
    const existingRes = await tx.query(`SELECT * FROM public.gb_score_entries WHERE entry_id = $1`, [entryId]);
    const existing = existingRes.rows[0];
    if (!existing) throw new Error("Không tìm thấy dòng điểm cần xin mở khóa.");
    if (existing.lock_status === "OPEN") {
      throw new Error("Dòng sổ điểm này đang mở, giáo viên có thể cập nhật trực tiếp.");
    }
    if (!params.reason?.trim()) {
      throw new Error("Vui lòng nêu rõ lý do đề nghị mở khóa sửa điểm.");
    }

    await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, existing.class_id, existing.subject_code);

    const res = await tx.query(
      `INSERT INTO public.gb_unlock_requests
        (school_id, entry_id, requested_by, old_score, new_score, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
       RETURNING *`,
      [
        actor.school_id,
        entryId,
        actor.sub,
        existing.semester_avg ?? existing.tx4 ?? null,
        params.newScore ?? null,
        params.reason.trim(),
      ]
    );
    return res.rows[0];
  }

  async reviewUnlockRequest(
    tx: SqlClient,
    actor: AuthTokenPayload,
    unlockId: string,
    decision: "APPROVED" | "REJECTED"
  ) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.2): Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng mới được duyệt mở khóa sổ điểm.");
    }
    const reqRes = await tx.query(`SELECT * FROM public.gb_unlock_requests WHERE unlock_id = $1`, [unlockId]);
    const reqRow = reqRes.rows[0];
    if (!reqRow) throw new Error("Không tìm thấy phiếu đề nghị mở khóa sổ điểm.");
    if (reqRow.status !== "PENDING") {
      throw new Error("Phiếu đề nghị mở khóa này đã được xử lý trước đó.");
    }

    const updatedReq = await tx.query(
      `UPDATE public.gb_unlock_requests
       SET status = $2, approved_by = $3
       WHERE unlock_id = $1
       RETURNING *`,
      [unlockId, decision, actor.sub]
    );

    if (decision === "APPROVED") {
      await tx.query(`UPDATE public.gb_score_entries SET lock_status = 'OPEN' WHERE entry_id = $1`, [reqRow.entry_id]);
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: `GRADEBOOK_UNLOCK_${decision}`,
      targetEntity: "gb_unlock_requests",
      targetId: unlockId,
      afterState: { entryId: reqRow.entry_id, decision },
      reason: reqRow.reason,
    });

    return updatedReq.rows[0];
  }

  async lockClassTerm(tx: SqlClient, actor: AuthTokenPayload, classId: string) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Ban Giám hiệu mới có thẩm quyền khóa sổ điểm học kỳ cấp trường.");
    }
    await tx.query(`UPDATE public.gb_score_entries SET lock_status = 'TERM_LOCKED' WHERE class_id = $1`, [classId]);
    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "GRADEBOOK_TERM_LOCKED",
      targetEntity: "sis_classes",
      targetId: classId,
      afterState: { lockStatus: "TERM_LOCKED" },
      reason: "Khóa sổ điểm học kỳ — chuyển sang quy trình ký số Học bạ 4 chủ thể M3.3",
    });
    return { locked: true };
  }
}

export const electronicGradebookService = new ElectronicGradebookService();
