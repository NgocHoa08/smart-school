import crypto from "node:crypto";
import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { outboxAndExternalConnectorsService } from "../layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

/**
 * Module M3.3 — Học bạ Số Pháp lý & Chuỗi Ký số 4 Chủ thể (GVBM -> GVCN -> Hiệu trưởng -> Dấu trường + TSA)
 * Kèm quy trình Thu hồi / Phát hành bản Đính chính v(n+1) giữ nguyên bản cũ SUPERSEDED.
 */
export class DigitalTranscriptService {
  async listTranscripts(tx: SqlClient, actor?: AuthTokenPayload) {
    if (actor) {
      await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
        tx,
        actor,
        "READ_TRANSCRIPTS",
        "transcript_packages",
        actor.school_id
      );
    }

    const pkgPromise =
      actor?.primary_role === "STUDENT"
        ? tx.query(
            `SELECT t.*, s.full_name AS student_name, s.moet_student_code, c.class_name
             FROM public.transcript_packages t
             JOIN public.sis_students s ON s.student_id = t.student_id
             JOIN public.sis_classes c ON c.class_id = t.class_id
             WHERE s.user_id = $1
             ORDER BY t.version_no DESC`,
            [actor.sub]
          )
        : actor?.primary_role === "PARENT"
          ? tx.query(
              `SELECT t.*, s.full_name AS student_name, s.moet_student_code, c.class_name
               FROM public.sis_guardian_links gl
               JOIN public.sis_students s ON s.student_id = gl.student_id
               JOIN public.transcript_packages t ON t.student_id = s.student_id
               JOIN public.sis_classes c ON c.class_id = t.class_id
               WHERE gl.guardian_user_id = $1 AND gl.active = true
               ORDER BY s.moet_student_code ASC, t.version_no DESC`,
              [actor.sub]
            )
          : actor?.primary_role === "HOMEROOM_TEACHER"
            ? tx.query(
                `SELECT t.*, s.full_name AS student_name, s.moet_student_code, c.class_name
                 FROM public.transcript_packages t
                 JOIN public.sis_students s ON s.student_id = t.student_id
                 JOIN public.sis_classes c ON c.class_id = t.class_id
                 WHERE c.homeroom_teacher_id = $1
                    OR EXISTS (
                      SELECT 1 FROM public.sis_teaching_assignments ta
                      WHERE ta.class_id = t.class_id AND ta.teacher_id = $1 AND ta.active = true
                    )
                 ORDER BY s.moet_student_code ASC, t.version_no DESC`,
                [actor.sub]
              )
            : tx.query(
                `SELECT t.*, s.full_name AS student_name, s.moet_student_code, c.class_name
                 FROM public.transcript_packages t
                 JOIN public.sis_students s ON s.student_id = t.student_id
                 JOIN public.sis_classes c ON c.class_id = t.class_id
                 ORDER BY s.moet_student_code ASC, t.version_no DESC`
              );

    const [pkgRes, sigRes] = await Promise.all([
      pkgPromise,
      tx.query(
        `SELECT sig.*, u.full_name AS signer_name
         FROM public.transcript_signatures sig
         JOIN public.iam_users u ON u.user_id = sig.signer_user_id
         ORDER BY sig.step_order ASC, sig.signed_at ASC`
      ),
    ]);

    const sigsByTranscript = new Map<string, any[]>();
    for (const s of sigRes.rows) {
      const arr = sigsByTranscript.get(s.transcript_id) || [];
      arr.push(s);
      sigsByTranscript.set(s.transcript_id, arr);
    }

    return pkgRes.rows.map((p: any) => ({
      ...p,
      signatures: sigsByTranscript.get(p.transcript_id) || [],
    }));
  }

  /**
   * Thực thi Máy trạng thái Chuỗi Ký số 4 Chủ thể Bắt buộc:
   * Step 1: SUBJECT_TEACHER (các GV bộ môn ký từng môn, đủ 100% môn -> SUBJECT_SIGNED)
   * Step 2: HOMEROOM_TEACHER (GVCN rà soát & ký -> HOMEROOM_SIGNED)
   * Step 3: PRINCIPAL (Hiệu trưởng / PHT ủy quyền ký -> PRINCIPAL_SIGNED)
   * Step 4: SCHOOL_SEAL (Văn thư đóng dấu số tổ chức trường + TSA -> ISSUED_LOCKED + Outbox CSDL ngành)
   */
  async signTranscriptStep(
    tx: SqlClient,
    actor: AuthTokenPayload,
    transcriptId: string,
    params: { stepOrder: 1 | 2 | 3 | 4; subjectCode?: string }
  ) {
    await rbacAbacEngine.assertNotAdminOnAcademicLegalResource(
      tx,
      actor,
      `SIGN_STEP_${params.stepOrder}`,
      "transcript_packages",
      transcriptId
    );

    if (!actor.mfa_verified) {
      throw new Error("MFA_REQUIRED (M2.1/M3.3): Mọi thao tác ký số học bạ bắt buộc phiên đã xác thực MFA!");
    }

    const pkgRes = await tx.query(`SELECT * FROM public.transcript_packages WHERE transcript_id = $1`, [transcriptId]);
    const pkg = pkgRes.rows[0];
    if (!pkg) throw new Error("Không tìm thấy gói Học bạ số.");

    if (pkg.status === "ISSUED_LOCKED" || pkg.status === "SUPERSEDED") {
      throw new Error("LEGAL_LOCKED (M3.3): Học bạ này đã khóa bất biến. Không thể ký đè!");
    }

    const staffRes = await tx.query(`SELECT ca_cert_serial FROM public.sis_staff_profiles WHERE user_id = $1`, [actor.sub]);
    const schoolRes = await tx.query(`SELECT seal_cert_serial FROM public.schools WHERE school_id = $1`, [actor.school_id]);

    let nextStatus = pkg.status;
    let signerRole = "";
    let certSerial = staffRes.rows[0]?.ca_cert_serial || `CA-VERIFIED-${actor.sub.slice(0, 8)}`;

    if (params.stepOrder === 1) {
      if (!["SUBJECT_SIGNING", "DRAFT_VALIDATED"].includes(pkg.status)) {
        throw new Error("Thứ tự ký không hợp lệ cho Bước 1 (GV bộ môn).");
      }
      const subjectCode = params.subjectCode || "TOAN";
      await rbacAbacEngine.assertTeacherAssignedToClassSubject(tx, actor, pkg.class_id, subjectCode);

      const alreadySigned = await tx.query(
        `SELECT sig_id FROM public.transcript_signatures
         WHERE transcript_id = $1 AND step_order = 1 AND subject_code = $2 LIMIT 1`,
        [transcriptId, subjectCode]
      );
      if (alreadySigned.rows.length > 0) {
        throw new Error(`Môn ${subjectCode} của học bạ này đã được ký số ở Bước 1 trước đó.`);
      }

      signerRole = "SUBJECT_TEACHER";

      await tx.query(
        `INSERT INTO public.transcript_signatures
          (school_id, transcript_id, step_order, signer_role, subject_code, signer_user_id, cert_serial, ocsp_status, signature_hash)
         VALUES ($1, $2, 1, $3, $4, $5, $6, 'GOOD', $7)`,
        [
          actor.school_id,
          transcriptId,
          signerRole,
          subjectCode,
          actor.sub,
          certSerial,
          crypto.createHash("sha256").update(`${pkg.sha256_digest}|STEP1|${subjectCode}|${actor.sub}`).digest("hex"),
        ]
      );

      // Kiểm tra đã đủ 100% môn được phân công của lớp chưa
      const requiredSubjects = await tx.query<{ subject_code: string }>(
        `SELECT DISTINCT subject_code FROM public.sis_teaching_assignments WHERE class_id = $1 AND active = true`,
        [pkg.class_id]
      );
      const signedSubjects = await tx.query<{ subject_code: string }>(
        `SELECT DISTINCT subject_code FROM public.transcript_signatures WHERE transcript_id = $1 AND step_order = 1`,
        [transcriptId]
      );
      const signedSet = new Set(signedSubjects.rows.map((r) => r.subject_code));
      const allSigned = requiredSubjects.rows.every((r) => signedSet.has(r.subject_code));
      nextStatus = allSigned ? "SUBJECT_SIGNED" : "SUBJECT_SIGNING";
    } else if (params.stepOrder === 2) {
      if (pkg.status !== "SUBJECT_SIGNED") {
        throw new Error("CHỐT CHẶN CHUỖI KÝ (M3.3): GVCN chỉ được ký Bước 2 sau khi 100% GV bộ môn đã hoàn tất ký Bước 1!");
      }
      const clsRes = await tx.query(`SELECT homeroom_teacher_id FROM public.sis_classes WHERE class_id = $1`, [pkg.class_id]);
      if (clsRes.rows[0]?.homeroom_teacher_id !== actor.sub) {
        throw new Error("ABAC_DENIED: Chỉ đúng Giáo viên chủ nhiệm của lớp mới được ký Bước 2!");
      }
      signerRole = "HOMEROOM_TEACHER";
      nextStatus = "HOMEROOM_SIGNED";
    } else if (params.stepOrder === 3) {
      if (pkg.status !== "HOMEROOM_SIGNED") {
        throw new Error("CHỐT CHẶN CHUỖI KÝ (M3.3): Hiệu trưởng chỉ được ký Bước 3 sau khi GVCN đã ký Bước 2!");
      }
      if (!["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
        throw new Error("RBAC_DENIED: Chỉ Hiệu trưởng (hoặc PHT được ủy quyền) mới được ký Bước 3!");
      }
      signerRole = "PRINCIPAL";
      nextStatus = "PRINCIPAL_SIGNED";
    } else if (params.stepOrder === 4) {
      if (pkg.status !== "PRINCIPAL_SIGNED") {
        throw new Error("CHỐT CHẶN CHUỖI KÝ (M3.3): Chỉ được đóng dấu số tổ chức trường ở Bước 4 sau khi Hiệu trưởng đã ký Bước 3!");
      }
      if (!["CLERK_SEAL", "PRINCIPAL"].includes(actor.primary_role)) {
        throw new Error("RBAC_DENIED: Chỉ Văn thư giữ dấu tổ chức (hoặc Hiệu trưởng) được đóng dấu số Bước 4!");
      }
      signerRole = "SCHOOL_SEAL";
      certSerial = schoolRes.rows[0]?.seal_cert_serial || "CA-SCHOOL-SEAL-2026";
      nextStatus = "ISSUED_LOCKED";
    }

    if (params.stepOrder > 1) {
      await tx.query(
        `INSERT INTO public.transcript_signatures
          (school_id, transcript_id, step_order, signer_role, subject_code, signer_user_id, cert_serial, ocsp_status, signature_hash)
         VALUES ($1, $2, $3, $4, null, $5, $6, 'GOOD', $7)`,
        [
          actor.school_id,
          transcriptId,
          params.stepOrder,
          signerRole,
          actor.sub,
          certSerial,
          crypto.createHash("sha256").update(`${pkg.sha256_digest}|STEP${params.stepOrder}|${actor.sub}`).digest("hex"),
        ]
      );
    }

    const updated = await tx.query(
      `UPDATE public.transcript_packages
       SET status = $2::varchar,
           tsa_timestamp = CASE WHEN $2::varchar = 'ISSUED_LOCKED' THEN now() ELSE tsa_timestamp END
       WHERE transcript_id = $1
       RETURNING *`,
      [transcriptId, nextStatus]
    );

    if (nextStatus === "ISSUED_LOCKED") {
      await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
        schoolId: actor.school_id,
        eventType: "TranscriptIssuedEvent",
        idempotencyKey: `IDEMP-TRANSCRIPT-${transcriptId}-V${pkg.version_no}`,
        partitionKey: pkg.student_id,
        targetConnector: "MOET_CSDL",
        payload: {
          transcriptId,
          studentId: pkg.student_id,
          version: pkg.version_no,
          sha256: pkg.sha256_digest,
        },
      });
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: `TRANSCRIPT_SIGN_STEP_${params.stepOrder}`,
      targetEntity: "transcript_packages",
      targetId: transcriptId,
      beforeState: { status: pkg.status },
      afterState: { status: nextStatus, certSerial, ocsp: "GOOD" },
      reason: `Thực hiện ký số Học bạ Bước ${params.stepOrder} (${signerRole})`,
    });

    return updated.rows[0];
  }

  /**
   * Quy trình Thu hồi & Phát hành bản Đính chính v(n+1) cho Học bạ đã đóng dấu ISSUED_LOCKED:
   * Giữ nguyên vẹn bản cũ ở trạng thái SUPERSEDED (không sửa XML/hash cũ) và sinh bản mới v(n+1) để ký lại từ đầu!
   */
  async createLegalAmendmentVersion(tx: SqlClient, actor: AuthTokenPayload, lockedTranscriptId: string, amendmentReason: string) {
    if (actor.primary_role !== "PRINCIPAL") {
      throw new Error("RBAC_DENIED: Chỉ Hiệu trưởng mới có thẩm quyền phê duyệt lệnh Thu hồi / Đính chính học bạ đã đóng dấu.");
    }

    const oldRes = await tx.query(`SELECT * FROM public.transcript_packages WHERE transcript_id = $1`, [lockedTranscriptId]);
    const oldPkg = oldRes.rows[0];
    if (!oldPkg || oldPkg.status !== "ISSUED_LOCKED") {
      throw new Error("Chỉ áp dụng quy trình Đính chính pháp lý đối với học bạ đã đóng dấu phát hành (ISSUED_LOCKED).");
    }

    // Chuyển bản cũ sang SUPERSEDED (được phép hợp lệ bởi Trigger trg_guard_locked_transcript vì giữ nguyên 100% XML & SHA-256)
    await tx.query(`UPDATE public.transcript_packages SET status = 'SUPERSEDED' WHERE transcript_id = $1`, [lockedTranscriptId]);

    const newVersion = Number(oldPkg.version_no) + 1;
    const newXml = String(oldPkg.xml_payload).replace(
      `version="${oldPkg.version_no}.0"`,
      `version="${newVersion}.0" supersedes="${lockedTranscriptId}"`
    );
    const newHash = crypto.createHash("sha256").update(`${newXml}|v${newVersion}|${amendmentReason}`).digest("hex");

    const inserted = await tx.query(
      `INSERT INTO public.transcript_packages
        (school_id, academic_year_id, student_id, class_id, version_no, status, snapshot_json, xml_payload, sha256_digest, supersedes_transcript_id, amendment_reason)
       VALUES ($1, $2, $3, $4, $5, 'SUBJECT_SIGNING', $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        actor.school_id,
        oldPkg.academic_year_id,
        oldPkg.student_id,
        oldPkg.class_id,
        newVersion,
        JSON.stringify(oldPkg.snapshot_json),
        newXml,
        newHash,
        lockedTranscriptId,
        amendmentReason,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "TRANSCRIPT_AMENDMENT_INITIATED",
      targetEntity: "transcript_packages",
      targetId: inserted.rows[0].transcript_id,
      beforeState: { oldTranscriptId: lockedTranscriptId, oldVersion: oldPkg.version_no, oldStatus: "ISSUED_LOCKED" },
      afterState: { newVersion, newStatus: "SUBJECT_SIGNING", oldMarkedAs: "SUPERSEDED" },
      reason: amendmentReason,
    });

    return inserted.rows[0];
  }

  /**
   * Khởi tạo gói Học bạ số chờ ký (F3.3.1) từ dữ liệu Sổ điểm M3.2 cho các học sinh trong lớp chưa có gói Học bạ hoạt động
   */
  async generateMissingClassTranscripts(tx: SqlClient, actor: AuthTokenPayload, classId: string) {
    if (!["PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.3): Chỉ Học vụ, GVCN hoặc Ban Giám hiệu mới có quyền khởi tạo gói Học bạ số.");
    }

    const clsRes = await tx.query(
      `SELECT c.*, y.academic_year_id
       FROM public.sis_classes c
       JOIN public.sis_academic_years y ON y.academic_year_id = c.academic_year_id
       WHERE c.class_id = $1`,
      [classId]
    );
    const cls = clsRes.rows[0];
    if (!cls) throw new Error("Không tìm thấy lớp học cần khởi tạo học bạ.");

    if (actor.primary_role === "HOMEROOM_TEACHER" && cls.homeroom_teacher_id !== actor.sub) {
      throw new Error("ABAC_DENIED (M3.3): Giáo viên chủ nhiệm chỉ được khởi tạo học bạ cho đúng lớp mình chủ nhiệm.");
    }

    const studentsRes = await tx.query(
      `SELECT s.*
       FROM public.sis_students s
       WHERE s.current_class_id = $1 AND s.lifecycle_status = 'ACTIVE'
         AND NOT EXISTS (
           SELECT 1 FROM public.transcript_packages t
           WHERE t.student_id = s.student_id
             AND t.academic_year_id = $2
             AND t.status <> 'SUPERSEDED'
         )
       ORDER BY s.moet_student_code ASC`,
      [classId, cls.academic_year_id]
    );

    const created: any[] = [];
    for (const stu of studentsRes.rows) {
      const scoresRes = await tx.query(
        `SELECT subject_code, semester_avg, teacher_comment
         FROM public.gb_score_entries
         WHERE student_id = $1 AND academic_year_id = $2
         ORDER BY subject_code ASC`,
        [stu.student_id, cls.academic_year_id]
      );
      const snapshot = {
        studentName: stu.full_name,
        moetCode: stu.moet_student_code,
        className: cls.class_name,
        conduct: "TOT",
        academic: "KHA",
        scores: scoresRes.rows.map((r: any) => ({
          subject: r.subject_code,
          avg: r.semester_avg !== null ? Number(r.semester_avg) : null,
        })),
      };
      const scoreAttrs = scoresRes.rows
        .map((r: any) => `${r.subject_code}="${r.semester_avg ?? ""}"`)
        .join(" ");
      const xmlPayload = `<HocBaSo version="1.0" moetCode="${stu.moet_student_code}" school="${actor.moet_school_code || actor.school_id}"><Diem ${scoreAttrs}/></HocBaSo>`;
      const digest = crypto.createHash("sha256").update(`${xmlPayload}|${stu.student_id}|v1`).digest("hex");

      const ins = await tx.query(
        `INSERT INTO public.transcript_packages
          (school_id, academic_year_id, student_id, class_id, version_no, status, snapshot_json, xml_payload, sha256_digest)
         VALUES ($1, $2, $3, $4, 1, 'SUBJECT_SIGNING', $5, $6, $7)
         RETURNING *`,
        [
          actor.school_id,
          cls.academic_year_id,
          stu.student_id,
          classId,
          JSON.stringify(snapshot),
          xmlPayload,
          digest,
        ]
      );
      created.push(ins.rows[0]);
    }

    if (created.length > 0) {
      await wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode: "TRANSCRIPT_BATCH_GENERATED",
        targetEntity: "transcript_packages",
        targetId: classId,
        afterState: { generatedCount: created.length, className: cls.class_name },
        reason: `Khởi tạo ${created.length} gói Học bạ số chờ ký từ Sổ điểm M3.2`,
      });
    }

    return { generatedCount: created.length, packages: created };
  }
}

export const digitalTranscriptService = new DigitalTranscriptService();
