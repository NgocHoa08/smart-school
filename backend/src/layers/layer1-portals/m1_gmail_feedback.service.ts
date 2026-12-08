import nodemailer from "nodemailer";
import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { kmsCryptoService } from "../layer7-security-compliance/m7_1_kms_crypto.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const STAFF_GMAIL_SETUP_ROLES = [
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
  "REGISTRAR",
];

const FEEDBACK_SENDER_ROLES = ["STUDENT", "PARENT"];

const ROLE_VI_MAP: Record<string, string> = {
  PRINCIPAL: "Hiệu trưởng",
  VICE_PRINCIPAL: "Phó Hiệu trưởng",
  HEAD_OF_DEPT: "Tổ trưởng chuyên môn",
  HOMEROOM_TEACHER: "Giáo viên chủ nhiệm",
  SUBJECT_TEACHER: "Giáo viên bộ môn",
  REGISTRAR: "Giáo vụ nhà trường",
  STUDENT: "Học sinh",
  PARENT: "Phụ huynh",
};

const CATEGORY_VI_MAP: Record<string, string> = {
  HOC_TAP_GIANG_DAY: "Học tập, bài giảng & lịch học",
  CHUYEN_CAN_NE_NEP: "Chuyên cần, nề nếp & tâm lý học đường",
  CO_SO_VAT_CHAT_BAN_TRU: "Phòng học thông minh, bán trú & y tế",
  GOP_Y_DIEU_HANH_BGH: "Góp ý & kiến nghị tới Ban Giám hiệu",
};

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function validateEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface SmtpCredentials {
  smtpUser: string;
  smtpAppPassword: string;
}

export class GmailFeedbackPortalService {
  private resolveSmtpCredentials(
    schoolId: string,
    configRow?: { gmail_address?: string | null; encrypted_app_password?: string | null } | null
  ): SmtpCredentials | null {
    if (configRow?.gmail_address && configRow?.encrypted_app_password) {
      try {
        const decrypted = kmsCryptoService.decryptField(schoolId, configRow.encrypted_app_password).replace(/\s+/g, "");
        if (decrypted) {
          return {
            smtpUser: configRow.gmail_address.trim(),
            smtpAppPassword: decrypted,
          };
        }
      } catch {
        // Fallback sang cấu hình môi trường nếu có
      }
    }
    const envUser = (process.env.SMTP_GMAIL_USER || "").trim();
    const envPass = (process.env.SMTP_GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
    if (envUser && envPass) {
      return { smtpUser: envUser, smtpAppPassword: envPass };
    }
    return null;
  }

  private async dispatchGmailSmtp(params: {
    creds: SmtpCredentials;
    fromDisplayName: string;
    replyTo: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    try {
      const transporter = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: {
          user: params.creds.smtpUser,
          pass: params.creds.smtpAppPassword,
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });

      const info = await transporter.sendMail({
        from: `"${params.fromDisplayName.replace(/"/g, "")}" <${params.creds.smtpUser}>`,
        replyTo: params.replyTo,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });

      return { ok: true, messageId: info.messageId };
    } catch (err: any) {
      return { ok: false, error: err?.message || "Không thể kết nối SMTP Gmail" };
    }
  }

  /**
   * Tổng hợp dữ liệu Hộp thư Gmail & Phản ánh theo đúng vai trò đang đăng nhập
   */
  async getMailFeedbackWorkspace(tx: SqlClient, actor: AuthTokenPayload) {
    const canSetupGmail = STAFF_GMAIL_SETUP_ROLES.includes(actor.primary_role);
    const isLeadership = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role);
    const isParent = actor.primary_role === "PARENT";
    const isStudent = actor.primary_role === "STUDENT";

    const myConfigPromise = canSetupGmail
      ? tx.query(
          `SELECT config_id, user_id, gmail_address, display_title, is_active, auto_send_ack, updated_at,
                  (encrypted_app_password IS NOT NULL AND length(encrypted_app_password) > 0) AS has_app_password
           FROM public.portal_mail_configs
           WHERE user_id = $1
           LIMIT 1`,
          [actor.sub]
        )
      : Promise.resolve({ rows: [] as any[], rowCount: 0 });

    // Danh sách Giáo viên & Hiệu trưởng ĐÃ SETUP GMAIL và đang bật tiếp nhận
    const recipientsPromise = tx.query(
      `SELECT mc.config_id,
              mc.user_id,
              mc.gmail_address,
              mc.display_title,
              mc.is_active,
              (mc.encrypted_app_password IS NOT NULL AND length(mc.encrypted_app_password) > 0) AS has_smtp_app_password,
              u.full_name,
              u.primary_role,
              sp.department_name,
              (
                SELECT string_agg('Lớp ' || c.class_name, ', ' ORDER BY c.class_name)
                FROM public.sis_classes c
                WHERE c.homeroom_teacher_id = u.user_id
              ) AS homeroom_classes
       FROM public.portal_mail_configs mc
       JOIN public.iam_users u ON u.user_id = mc.user_id
       LEFT JOIN public.sis_staff_profiles sp ON sp.user_id = u.user_id
       WHERE mc.is_active = true
         AND u.status = 'ACTIVE'
         AND trim(mc.gmail_address) <> ''
       ORDER BY
         CASE u.primary_role
           WHEN 'PRINCIPAL' THEN 1
           WHEN 'VICE_PRINCIPAL' THEN 2
           WHEN 'HOMEROOM_TEACHER' THEN 3
           WHEN 'HEAD_OF_DEPT' THEN 4
           WHEN 'SUBJECT_TEACHER' THEN 5
           ELSE 6
         END,
         u.full_name ASC`
    );

    const linkedStudentsPromise = isParent
      ? tx.query(
          `SELECT s.student_id, s.full_name, s.moet_student_code, c.class_name, gl.relationship
           FROM public.sis_guardian_links gl
           JOIN public.sis_students s ON s.student_id = gl.student_id
           LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
           WHERE gl.guardian_user_id = $1 AND gl.active = true
           ORDER BY s.moet_student_code ASC`,
          [actor.sub]
        )
      : isStudent
        ? tx.query(
            `SELECT s.student_id, s.full_name, s.moet_student_code, c.class_name, 'Bản thân học sinh' AS relationship
             FROM public.sis_students s
             LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
             WHERE s.user_id = $1
             LIMIT 1`,
            [actor.sub]
          )
        : Promise.resolve({ rows: [] as any[], rowCount: 0 });

    const threadsPromise = isLeadership
      ? tx.query(
          `SELECT t.*,
                  rec.full_name AS recipient_name,
                  rec.primary_role AS recipient_role,
                  stu.full_name AS student_name,
                  cls.class_name
           FROM public.portal_feedback_threads t
           JOIN public.iam_users rec ON rec.user_id = t.recipient_user_id
           LEFT JOIN public.sis_students stu ON stu.student_id = t.student_id
           LEFT JOIN public.sis_classes cls ON cls.class_id = stu.current_class_id
           ORDER BY t.updated_at DESC, t.created_at DESC
           LIMIT 50`
        )
      : canSetupGmail
        ? tx.query(
            `SELECT t.*,
                    rec.full_name AS recipient_name,
                    rec.primary_role AS recipient_role,
                    stu.full_name AS student_name,
                    cls.class_name
             FROM public.portal_feedback_threads t
             JOIN public.iam_users rec ON rec.user_id = t.recipient_user_id
             LEFT JOIN public.sis_students stu ON stu.student_id = t.student_id
             LEFT JOIN public.sis_classes cls ON cls.class_id = stu.current_class_id
             WHERE t.recipient_user_id = $1 OR t.sender_user_id = $1
             ORDER BY t.updated_at DESC, t.created_at DESC
             LIMIT 50`,
            [actor.sub]
          )
        : tx.query(
            `SELECT t.*,
                    rec.full_name AS recipient_name,
                    rec.primary_role AS recipient_role,
                    stu.full_name AS student_name,
                    cls.class_name
             FROM public.portal_feedback_threads t
             JOIN public.iam_users rec ON rec.user_id = t.recipient_user_id
             LEFT JOIN public.sis_students stu ON stu.student_id = t.student_id
             LEFT JOIN public.sis_classes cls ON cls.class_id = stu.current_class_id
             WHERE t.sender_user_id = $1
             ORDER BY t.updated_at DESC, t.created_at DESC
             LIMIT 50`,
            [actor.sub]
          );

    const [myConfigRes, recipientsRes, linkedStudentsRes, threadsRes] = await Promise.all([
      myConfigPromise,
      recipientsPromise,
      linkedStudentsPromise,
      threadsPromise,
    ]);

    const threadIds = threadsRes.rows.map((t: any) => t.thread_id);
    const repliesRes =
      threadIds.length > 0
        ? await tx.query(
            `SELECT *
             FROM public.portal_feedback_replies
             WHERE thread_id = ANY($1::uuid[])
             ORDER BY created_at ASC`,
            [threadIds]
          )
        : { rows: [] as any[], rowCount: 0 };

    const repliesByThread = new Map<string, any[]>();
    for (const rp of repliesRes.rows) {
      const list = repliesByThread.get(rp.thread_id) || [];
      list.push(rp);
      repliesByThread.set(rp.thread_id, list);
    }

    const envSmtpConfigured = Boolean(process.env.SMTP_GMAIL_USER && process.env.SMTP_GMAIL_APP_PASSWORD);

    return {
      canSetupGmail,
      envSmtpConfigured,
      myMailConfig: myConfigRes.rows[0]
        ? {
            ...myConfigRes.rows[0],
            smtp_live_ready: Boolean(myConfigRes.rows[0].has_app_password || envSmtpConfigured),
          }
        : null,
      availableRecipients: recipientsRes.rows.map((r: any) => ({
        ...r,
        smtp_live_ready: Boolean(r.has_smtp_app_password || envSmtpConfigured),
      })),
      linkedStudents: linkedStudentsRes.rows,
      threads: threadsRes.rows.map((t: any) => ({
        ...t,
        is_for_me: t.recipient_user_id === actor.sub,
        replies: repliesByThread.get(t.thread_id) || [],
      })),
    };
  }

  /**
   * Giáo viên & Hiệu trưởng cài đặt / cập nhật địa chỉ Gmail & Mật khẩu ứng dụng (App Password)
   */
  async upsertMyGmailConfig(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      gmailAddress: string;
      appPassword?: string;
      clearAppPassword?: boolean;
      displayTitle?: string;
      isActive?: boolean;
      autoSendAck?: boolean;
    }
  ) {
    if (!STAFF_GMAIL_SETUP_ROLES.includes(actor.primary_role)) {
      throw new Error(
        "RBAC_DENIED: Chỉ Hiệu trưởng, Ban Giám hiệu, Giáo viên hoặc Giáo vụ mới được thiết lập hộp thư Gmail tiếp nhận phản ánh."
      );
    }

    const gmailAddress = (params.gmailAddress || "").trim().toLowerCase();
    if (!gmailAddress || !validateEmailFormat(gmailAddress)) {
      throw new Error("Vui lòng nhập địa chỉ Gmail hợp lệ (ví dụ: thayco.chuvanan@gmail.com).");
    }

    const roleTitle = ROLE_VI_MAP[actor.primary_role] || "Giáo viên";
    const displayTitle =
      (params.displayTitle || "").trim() ||
      `${roleTitle} — Tiếp nhận trao đổi, phản ánh từ Phụ huynh & Học sinh`;
    const isActive = params.isActive !== undefined ? Boolean(params.isActive) : true;
    const autoSendAck = params.autoSendAck !== undefined ? Boolean(params.autoSendAck) : true;

    const existing = await tx.query<{ encrypted_app_password: string | null }>(
      `SELECT encrypted_app_password FROM public.portal_mail_configs WHERE user_id = $1 LIMIT 1`,
      [actor.sub]
    );

    let nextEncryptedPass: string | null = existing.rows[0]?.encrypted_app_password || null;
    const cleanedAppPass = (params.appPassword || "").replace(/\s+/g, "");
    if (params.clearAppPassword) {
      nextEncryptedPass = null;
    } else if (cleanedAppPass.length > 0) {
      if (cleanedAppPass.length < 8) {
        throw new Error("Mật khẩu ứng dụng Gmail (Google App Password) phải gồm 16 ký tự (hoặc tối thiểu 8 ký tự).");
      }
      nextEncryptedPass = kmsCryptoService.encryptField(actor.school_id, cleanedAppPass);
    }

    const saved = await tx.query(
      `INSERT INTO public.portal_mail_configs
        (school_id, user_id, gmail_address, encrypted_app_password, display_title, is_active, auto_send_ack, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())
       ON CONFLICT (user_id) DO UPDATE SET
         gmail_address = EXCLUDED.gmail_address,
         encrypted_app_password = EXCLUDED.encrypted_app_password,
         display_title = EXCLUDED.display_title,
         is_active = EXCLUDED.is_active,
         auto_send_ack = EXCLUDED.auto_send_ack,
         updated_at = now()
       RETURNING config_id, user_id, gmail_address, display_title, is_active, auto_send_ack, updated_at,
                 (encrypted_app_password IS NOT NULL AND length(encrypted_app_password) > 0) AS has_app_password`,
      [actor.school_id, actor.sub, gmailAddress, nextEncryptedPass, displayTitle, isActive, autoSendAck]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "PORTAL_GMAIL_SETUP_SAVED",
      targetEntity: "portal_mail_configs",
      targetId: saved.rows[0].config_id,
      afterState: {
        gmailAddress,
        displayTitle,
        isActive,
        hasAppPassword: Boolean(nextEncryptedPass),
      },
      reason: `${actor.full_name} cập nhật cấu hình hộp thư Gmail tiếp nhận phản ánh Phụ huynh & Học sinh`,
    });

    return saved.rows[0];
  }

  /**
   * Kiểm tra gửi mail thật tới chính Gmail của Giáo viên / Hiệu trưởng
   */
  async sendTestGmailToSelf(tx: SqlClient, actor: AuthTokenPayload) {
    if (!STAFF_GMAIL_SETUP_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Tài khoản hiện tại không có quyền cấu hình SMTP Gmail.");
    }
    const cfgRes = await tx.query(
      `SELECT gmail_address, encrypted_app_password, display_title
       FROM public.portal_mail_configs
       WHERE user_id = $1
       LIMIT 1`,
      [actor.sub]
    );
    const cfg = cfgRes.rows[0];
    if (!cfg?.gmail_address) {
      throw new Error("Vui lòng lưu địa chỉ Gmail trước khi gửi email kiểm thử.");
    }

    const creds = this.resolveSmtpCredentials(actor.school_id, cfg);
    if (!creds) {
      return {
        sentRealEmail: false,
        gmailAddress: cfg.gmail_address,
        note: `Hộp thư ${cfg.gmail_address} đã hiển thị cho Học sinh & Phụ huynh chọn! Để gửi thư SMTP thật ra hộp thư Gmail bên ngoài, hãy nhập thêm Mật khẩu ứng dụng Google (16 ký tự) rồi lưu lại.`,
      };
    }

    const sendRes = await this.dispatchGmailSmtp({
      creds,
      fromDisplayName: `${actor.full_name} - Trường học số`,
      replyTo: cfg.gmail_address,
      to: cfg.gmail_address,
      subject: `[Trường học số] Xác nhận kết nối hộp thư Gmail thành công — ${actor.full_name}`,
      text: `Xin chào ${actor.full_name},\n\nHộp thư Gmail (${cfg.gmail_address}) của Thầy/Cô trên nền tảng Trường học số đã kết nối SMTP thành công.\nTừ bây giờ, Học sinh và Phụ huynh có thể chọn tên Thầy/Cô kèm địa chỉ mail bên dưới để gửi phản ánh và nhận phản hồi trực tiếp qua Gmail.`,
      html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #BAE6FD;border-radius:12px;overflow:hidden">
          <div style="background:#2584DB;color:#fff;padding:16px 20px;font-weight:700;font-size:16px">
            Trường học số · Kết nối Gmail Tiếp nhận Phản ánh Thành công
          </div>
          <div style="padding:20px;color:#1E293B;line-height:1.6;font-size:14px">
            <p>Xin chào <strong>${escapeHtml(actor.full_name)}</strong>,</p>
            <p>Hộp thư <strong>${escapeHtml(cfg.gmail_address)}</strong> (${escapeHtml(cfg.display_title)}) đã được kích hoạt thành công với kết nối SMTP bảo mật.</p>
            <p>Học sinh và Phụ huynh trong trường hiện đã có thể chọn trực tiếp tên của Thầy/Cô kèm địa chỉ Gmail bên dưới để gửi phản ánh và nhận thư trả lời thẳng về hộp thư cá nhân.</p>
          </div>
        </div>
      `,
    });

    if (!sendRes.ok) {
      throw new Error(
        `Kết nối SMTP Gmail chưa thành công (${sendRes.error}). Hãy kiểm tra lại Mật khẩu ứng dụng Google 16 ký tự (App Password).`
      );
    }

    return {
      sentRealEmail: true,
      gmailAddress: cfg.gmail_address,
      messageId: sendRes.messageId,
      note: `Đã gửi email kiểm thử thật thành công tới hộp thư ${cfg.gmail_address}!`,
    };
  }

  /**
   * Học sinh & Phụ huynh chọn Giáo viên / Hiệu trưởng (đã setup Gmail) để gửi phản ánh
   */
  async submitFeedbackThread(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      recipientUserId: string;
      senderEmail: string;
      studentId?: string;
      category?: string;
      subject: string;
      content: string;
    }
  ) {
    if (!FEEDBACK_SENDER_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chức năng gửi phản ánh này dành cho Phụ huynh và Học sinh.");
    }

    const recipientUserId = (params.recipientUserId || "").trim();
    const senderEmail = (params.senderEmail || "").trim().toLowerCase();
    const subject = (params.subject || "").trim();
    const content = (params.content || "").trim();
    const category = CATEGORY_VI_MAP[params.category || ""] ? (params.category as string) : "HOC_TAP_GIANG_DAY";

    if (!recipientUserId) {
      throw new Error("Vui lòng chọn Hiệu trưởng hoặc Giáo viên nhận phản ánh.");
    }
    if (!senderEmail || !validateEmailFormat(senderEmail)) {
      throw new Error("Vui lòng nhập đúng địa chỉ Email / Gmail của bạn để nhận thư phản hồi.");
    }
    if (!subject || !content) {
      throw new Error("Vui lòng nhập đầy đủ Tiêu đề và Nội dung phản ánh.");
    }

    // Kiểm tra người nhận thuộc cùng trường & ĐÃ SETUP GMAIL ĐANG BẬT
    const recRes = await tx.query<{
      user_id: string;
      full_name: string;
      primary_role: string;
      gmail_address: string;
      encrypted_app_password: string | null;
      display_title: string;
      auto_send_ack: boolean;
    }>(
      `SELECT u.user_id, u.full_name, u.primary_role,
              mc.gmail_address, mc.encrypted_app_password, mc.display_title, mc.auto_send_ack
       FROM public.portal_mail_configs mc
       JOIN public.iam_users u ON u.user_id = mc.user_id
       WHERE mc.user_id = $1 AND mc.is_active = true AND u.status = 'ACTIVE'
       LIMIT 1`,
      [recipientUserId]
    );
    const recipient = recRes.rows[0];
    if (!recipient) {
      throw new Error("Giáo viên hoặc Hiệu trưởng được chọn hiện chưa kích hoạt hộp thư Gmail tiếp nhận.");
    }

    let resolvedStudentId: string | null = null;
    let studentLabel = "";
    if (actor.primary_role === "STUDENT") {
      const stu = await tx.query<{ student_id: string; full_name: string; class_name: string | null }>(
        `SELECT s.student_id, s.full_name, c.class_name
         FROM public.sis_students s
         LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
         WHERE s.user_id = $1
         LIMIT 1`,
        [actor.sub]
      );
      if (stu.rows[0]) {
        resolvedStudentId = stu.rows[0].student_id;
        studentLabel = `${stu.rows[0].full_name}${stu.rows[0].class_name ? ` (Lớp ${stu.rows[0].class_name})` : ""}`;
      }
    } else if (actor.primary_role === "PARENT") {
      if (params.studentId) {
        await rbacAbacEngine.assertParentOwnsStudent(tx, actor, params.studentId);
        resolvedStudentId = params.studentId;
      } else {
        const firstChild = await tx.query<{ student_id: string }>(
          `SELECT student_id FROM public.sis_guardian_links WHERE guardian_user_id = $1 AND active = true LIMIT 1`,
          [actor.sub]
        );
        resolvedStudentId = firstChild.rows[0]?.student_id || null;
      }
      if (resolvedStudentId) {
        const stu = await tx.query<{ full_name: string; class_name: string | null }>(
          `SELECT s.full_name, c.class_name
           FROM public.sis_students s
           LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
           WHERE s.student_id = $1
           LIMIT 1`,
          [resolvedStudentId]
        );
        if (stu.rows[0]) {
          studentLabel = `${stu.rows[0].full_name}${stu.rows[0].class_name ? ` (Lớp ${stu.rows[0].class_name})` : ""}`;
        }
      }
    }

    const schoolRes = await tx.query<{ school_name: string }>(
      `SELECT school_name FROM public.schools WHERE school_id = $1 LIMIT 1`,
      [actor.school_id]
    );
    const schoolName = schoolRes.rows[0]?.school_name || "Trường học số";

    // Thử gửi Email SMTP thật tới Gmail của Giáo viên / Hiệu trưởng (kèm xác nhận cho người gửi nếu đã gắn App Password)
    let outboundStatus = "SIMULATED_DEMO_MAIL";
    let outboundNote = `Đã chuyển phản ánh tới hộp thư ${recipient.gmail_address} của ${recipient.full_name}. Khi thầy/cô phản hồi, thư sẽ gửi về ${senderEmail}.`;

    const creds = this.resolveSmtpCredentials(actor.school_id, recipient);
    if (creds) {
      const senderRoleVi = ROLE_VI_MAP[actor.primary_role] || actor.primary_role;
      const categoryVi = CATEGORY_VI_MAP[category] || category;
      const mailToStaff = await this.dispatchGmailSmtp({
        creds,
        fromDisplayName: `${actor.full_name} (${senderRoleVi} - ${schoolName})`,
        replyTo: senderEmail,
        to: recipient.gmail_address,
        subject: `[Phản ánh ${senderRoleVi}] ${subject}`,
        text: `Kính gửi ${recipient.full_name},\n\nNgười gửi: ${actor.full_name} (${senderRoleVi})\nEmail nhận phản hồi: ${senderEmail}\n${studentLabel ? `Học sinh liên quan: ${studentLabel}\n` : ""}Chủ đề: ${categoryVi}\nTiêu đề: ${subject}\n\nNội dung:\n${content}\n`,
        html: `
          <div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #BAE6FD;border-radius:12px;overflow:hidden">
            <div style="background:#2584DB;color:#fff;padding:16px 20px">
              <div style="font-size:12px;opacity:0.9">${escapeHtml(schoolName)} · Hộp thư Phản ánh &amp; Trao đổi</div>
              <div style="font-size:16px;font-weight:700;margin-top:4px">${escapeHtml(subject)}</div>
            </div>
            <div style="padding:20px;color:#1E293B;font-size:14px;line-height:1.6">
              <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;background:#F0F9FF;border-radius:8px">
                <tr><td style="padding:8px 12px;color:#475569;width:160px">Người gửi:</td><td style="padding:8px 12px;font-weight:700">${escapeHtml(actor.full_name)} (${escapeHtml(senderRoleVi)})</td></tr>
                <tr><td style="padding:8px 12px;color:#475569">Email nhận phản hồi:</td><td style="padding:8px 12px;font-weight:700;color:#0369A1">${escapeHtml(senderEmail)}</td></tr>
                ${studentLabel ? `<tr><td style="padding:8px 12px;color:#475569">Học sinh:</td><td style="padding:8px 12px;font-weight:600">${escapeHtml(studentLabel)}</td></tr>` : ""}
                <tr><td style="padding:8px 12px;color:#475569">Lĩnh vực:</td><td style="padding:8px 12px">${escapeHtml(categoryVi)}</td></tr>
              </table>
              <div style="padding:14px;border:1px solid #E2E8F0;border-radius:8px;background:#FFFFFF;white-space:pre-line">${escapeHtml(content)}</div>
              <p style="font-size:12px;color:#64748B;margin-top:14px">Thầy/Cô có thể phản hồi ngay trên cổng Trường học số hoặc bấm Reply trực tiếp email này để gửi về <strong>${escapeHtml(senderEmail)}</strong>.</p>
            </div>
          </div>
        `,
      });

      if (mailToStaff.ok) {
        outboundStatus = "SENT_GMAIL_SMTP";
        outboundNote = `Đã gửi email thật qua SMTP Gmail tới ${recipient.gmail_address} (Mã thư: ${mailToStaff.messageId || "OK"}).`;

        if (recipient.auto_send_ack) {
          await this.dispatchGmailSmtp({
            creds,
            fromDisplayName: `${recipient.full_name} - ${schoolName}`,
            replyTo: recipient.gmail_address,
            to: senderEmail,
            subject: `[Đã tiếp nhận phản ánh] ${subject}`,
            text: `Xin chào ${actor.full_name},\n\nHệ thống Trường học số xác nhận phản ánh "${subject}" của bạn đã được gửi tới ${recipient.full_name} (${recipient.gmail_address}).\nPhản hồi chính thức sẽ được gửi trực tiếp về hộp thư ${senderEmail}.\n`,
            html: `
              <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #BAE6FD;border-radius:12px;overflow:hidden">
                <div style="background:#0284C7;color:#fff;padding:14px 20px;font-weight:700">
                  Xác nhận đã chuyển phản ánh tới ${escapeHtml(recipient.full_name)}
                </div>
                <div style="padding:18px 20px;color:#1E293B;font-size:14px;line-height:1.6">
                  <p>Xin chào <strong>${escapeHtml(actor.full_name)}</strong>,</p>
                  <p>Phản ánh <strong>"${escapeHtml(subject)}"</strong> của bạn đã được chuyển trực tiếp tới hộp thư Gmail <strong>${escapeHtml(recipient.gmail_address)}</strong> của <strong>${escapeHtml(recipient.full_name)}</strong>.</p>
                  <p>Khi Giáo viên / Hiệu trưởng trả lời, nội dung phản hồi sẽ được gửi thẳng về địa chỉ email <strong>${escapeHtml(senderEmail)}</strong> này của bạn.</p>
                </div>
              </div>
            `,
          }).catch(() => null);
        }
      } else {
        outboundStatus = "SMTP_ERROR";
        outboundNote = `Đã lưu phản ánh vào hộp thư của ${recipient.full_name} (Cảnh báo SMTP Gmail: ${mailToStaff.error}).`;
      }
    }

    const inserted = await tx.query(
      `INSERT INTO public.portal_feedback_threads
        (school_id, sender_user_id, sender_role, sender_name, sender_email, student_id,
         recipient_user_id, recipient_gmail, category, subject, content, status, outbound_mail_status, outbound_mail_note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', $12, $13)
       RETURNING *`,
      [
        actor.school_id,
        actor.sub,
        actor.primary_role,
        actor.full_name,
        senderEmail,
        resolvedStudentId,
        recipient.user_id,
        recipient.gmail_address,
        category,
        subject,
        content,
        outboundStatus,
        outboundNote,
      ]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "PORTAL_FEEDBACK_SENT_TO_GMAIL",
      targetEntity: "portal_feedback_threads",
      targetId: inserted.rows[0].thread_id,
      afterState: {
        senderEmail,
        recipientName: recipient.full_name,
        recipientGmail: recipient.gmail_address,
        subject,
        outboundStatus,
      },
      reason: `${actor.full_name} gửi phản ánh tới ${recipient.full_name} (${recipient.gmail_address})`,
    });

    return {
      ...inserted.rows[0],
      recipient_name: recipient.full_name,
      recipient_role: recipient.primary_role,
      replies: [],
    };
  }

  /**
   * Giáo viên / Hiệu trưởng trả lời phản ánh -> Gửi phản hồi thẳng về Email của Học sinh / Phụ huynh!
   */
  async replyToFeedbackThread(
    tx: SqlClient,
    actor: AuthTokenPayload,
    threadId: string,
    params: { replyContent: string; markResolved?: boolean }
  ) {
    if (!STAFF_GMAIL_SETUP_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED: Chỉ Giáo viên hoặc Ban Giám hiệu mới có quyền phản hồi ý kiến Phụ huynh & Học sinh.");
    }

    const replyContent = (params.replyContent || "").trim();
    if (!replyContent) {
      throw new Error("Vui lòng nhập nội dung phản hồi trước khi gửi về Mail.");
    }

    const threadRes = await tx.query(
      `SELECT t.*, rec.full_name AS recipient_name
       FROM public.portal_feedback_threads t
       JOIN public.iam_users rec ON rec.user_id = t.recipient_user_id
       WHERE t.thread_id = $1
       LIMIT 1`,
      [threadId]
    );
    const thread = threadRes.rows[0];
    if (!thread) {
      throw new Error("Không tìm thấy luồng phản ánh cần trả lời.");
    }

    const isLeadership = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role);
    if (thread.recipient_user_id !== actor.sub && !isLeadership) {
      throw new Error("ABAC_DENIED: Bạn chỉ có quyền phản hồi các ý kiến gửi tới hộp thư của chính mình.");
    }

    // Ưu tiên lấy cấu hình Gmail của người đang trả lời, nếu chưa có thì dùng cấu hình Gmail của người nhận gốc
    const cfgRes = await tx.query<{
      user_id: string;
      gmail_address: string;
      encrypted_app_password: string | null;
      display_title: string;
    }>(
      `SELECT user_id, gmail_address, encrypted_app_password, display_title
       FROM public.portal_mail_configs
       WHERE user_id IN ($1, $2)
       ORDER BY CASE WHEN user_id = $1 THEN 0 ELSE 1 END
       LIMIT 1`,
      [actor.sub, thread.recipient_user_id]
    );
    const activeCfg = cfgRes.rows[0];
    const fromGmail = activeCfg?.gmail_address || thread.recipient_gmail || actor.email || "truonghocso@gmail.com";
    const toEmail = thread.sender_email;

    const schoolRes = await tx.query<{ school_name: string }>(
      `SELECT school_name FROM public.schools WHERE school_id = $1 LIMIT 1`,
      [actor.school_id]
    );
    const schoolName = schoolRes.rows[0]?.school_name || "Trường học số";
    const replierRoleVi = ROLE_VI_MAP[actor.primary_role] || "Giáo viên";

    let mailDeliveryStatus = "SIMULATED_DEMO_MAIL";
    let smtpMessageId: string | null = null;
    let deliveryDetail = `Đã chuyển bản phản hồi từ ${fromGmail} tới hộp thư ${toEmail} (Chế độ đồng bộ trên hệ thống · gắn Google App Password 16 ký tự trong Cài đặt Gmail để gửi SMTP trực tiếp ra ngoài).`;

    const creds = this.resolveSmtpCredentials(actor.school_id, activeCfg);
    if (creds) {
      const sendRes = await this.dispatchGmailSmtp({
        creds,
        fromDisplayName: `${actor.full_name} (${replierRoleVi} - ${schoolName})`,
        replyTo: fromGmail,
        to: toEmail,
        subject: `[Phản hồi từ ${actor.full_name}] Re: ${thread.subject}`,
        text: `Kính gửi ${thread.sender_name},\n\n${actor.full_name} (${replierRoleVi} — ${fromGmail}) đã phản hồi ý kiến "${thread.subject}" của bạn:\n\n${replyContent}\n\n---\nNội dung phản ánh ban đầu:\n${thread.content}\n`,
        html: `
          <div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #BAE6FD;border-radius:12px;overflow:hidden">
            <div style="background:#2584DB;color:#fff;padding:16px 20px">
              <div style="font-size:12px;opacity:0.9">${escapeHtml(schoolName)} · Thư phản hồi chính thức</div>
              <div style="font-size:16px;font-weight:700;margin-top:4px">Re: ${escapeHtml(thread.subject)}</div>
            </div>
            <div style="padding:20px;color:#1E293B;font-size:14px;line-height:1.65">
              <p>Kính gửi <strong>${escapeHtml(thread.sender_name)}</strong>,</p>
              <p><strong>${escapeHtml(actor.full_name)}</strong> (${escapeHtml(replierRoleVi)} · <code>${escapeHtml(fromGmail)}</code>) xin phản hồi nội dung trao đổi của gia đình / em như sau:</p>
              <div style="padding:16px;border-left:4px solid #2584DB;background:#F0F9FF;border-radius:8px;white-space:pre-line;font-weight:500;color:#0F172A">${escapeHtml(replyContent)}</div>
              <div style="margin-top:18px;padding-top:12px;border-top:1px dashed #CBD5E1;font-size:12px;color:#64748B">
                <div><strong>Nội dung phản ánh ban đầu:</strong></div>
                <div style="margin-top:4px;white-space:pre-line">${escapeHtml(thread.content)}</div>
              </div>
            </div>
          </div>
        `,
      });

      if (sendRes.ok) {
        mailDeliveryStatus = "SENT_GMAIL_SMTP";
        smtpMessageId = sendRes.messageId || null;
        deliveryDetail = `Đã gửi email phản hồi thật qua Gmail SMTP từ ${creds.smtpUser} thẳng tới ${toEmail}!`;
      } else {
        mailDeliveryStatus = "SMTP_ERROR";
        deliveryDetail = `Đã lưu phản hồi trên hệ thống, nhưng gửi SMTP Gmail tới ${toEmail} gặp lỗi: ${sendRes.error}`;
      }
    }

    const nextThreadStatus = params.markResolved ? "RESOLVED" : "REPLIED";
    const insertedReply = await tx.query(
      `INSERT INTO public.portal_feedback_replies
        (school_id, thread_id, replier_user_id, replier_name, replier_role,
         from_gmail, to_email, reply_content, mail_delivery_status, smtp_message_id, delivery_detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        actor.school_id,
        threadId,
        actor.sub,
        actor.full_name,
        actor.primary_role,
        fromGmail,
        toEmail,
        replyContent,
        mailDeliveryStatus,
        smtpMessageId,
        deliveryDetail,
      ]
    );

    await tx.query(
      `UPDATE public.portal_feedback_threads
       SET status = $2, updated_at = now()
       WHERE thread_id = $1`,
      [threadId, nextThreadStatus]
    );

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "PORTAL_FEEDBACK_REPLIED_TO_MAIL",
      targetEntity: "portal_feedback_replies",
      targetId: insertedReply.rows[0].reply_id,
      afterState: {
        threadId,
        fromGmail,
        toEmail,
        mailDeliveryStatus,
        nextThreadStatus,
      },
      reason: `${actor.full_name} gửi phản hồi phản ánh về email ${toEmail}`,
    });

    return {
      reply: insertedReply.rows[0],
      threadStatus: nextThreadStatus,
    };
  }
}

export const gmailFeedbackPortalService = new GmailFeedbackPortalService();
