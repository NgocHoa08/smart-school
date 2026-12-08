import type { SqlClient } from "../../config/supabase.js";

export interface PiiRedactionResult {
  sanitizedText: string;
  redactedCount: number;
  redactedEntities: string[];
}

/**
 * Module M7.2 — Bảo vệ Dữ liệu Trẻ em & Cổng Ẩn danh hóa AI (Luật BVDLCN 91/2025 & Luật AI 134/2025)
 * Chốt chặn bắt buộc nằm trước mọi lời gọi AI (M5.1, M5.2, M5.3).
 */
export class ChildPrivacyPiiGateway {
  redactForExternalAi(rawInput: string, knownStudentNames: string[] = []): PiiRedactionResult {
    let text = rawInput;
    let redactedCount = 0;
    const redactedEntities: string[] = [];

    // 1. Số CCCD / Mã định danh 12 số
    text = text.replace(/\b\d{12}\b/g, () => {
      redactedCount++;
      redactedEntities.push("CCCD_12_DIGITS");
      return "[REDACTED_CCCD]";
    });

    // 2. Số điện thoại Việt Nam
    text = text.replace(/\b(?:\+84|0)(?:3|5|7|8|9)\d{8}\b/g, () => {
      redactedCount++;
      redactedEntities.push("PHONE_VN");
      return "[REDACTED_PHONE]";
    });

    // 3. Địa chỉ email
    text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => {
      redactedCount++;
      redactedEntities.push("EMAIL");
      return "[REDACTED_EMAIL]";
    });

    // 4. Mã học sinh Bộ GDĐT
    text = text.replace(/\bMOET-HS-[A-Z0-9-]+\b/gi, () => {
      redactedCount++;
      redactedEntities.push("MOET_STUDENT_CODE");
      return "[STU_PSEUDO_TOKEN]";
    });

    // 5. Ngày sinh dạng dd/mm/yyyy
    text = text.replace(/\b\d{1,2}[/-]\d{1,2}[/-](?:19|20)\d{2}\b/g, () => {
      redactedCount++;
      redactedEntities.push("DATE_OF_BIRTH");
      return "[REDACTED_DOB]";
    });

    // 6. Khử tên học sinh cụ thể trong danh sách lớp
    knownStudentNames.forEach((fullName, idx) => {
      if (fullName && fullName.trim().length > 3) {
        const escaped = fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(escaped, "gi");
        if (re.test(text)) {
          text = text.replace(re, `[HOC_SINH_${idx + 1}]`);
          redactedCount++;
          redactedEntities.push("STUDENT_FULL_NAME");
        }
      }
    });

    return { sanitizedText: text, redactedCount, redactedEntities };
  }

  async listConsents(tx: SqlClient, studentId?: string) {
    if (studentId) {
      const res = await tx.query(
        `SELECT c.*, s.full_name AS student_name
         FROM public.privacy_consent_records c
         JOIN public.sis_students s ON s.student_id = c.student_id
         WHERE c.student_id = $1
         ORDER BY c.purpose_code`,
        [studentId]
      );
      return res.rows;
    }
    const res = await tx.query(
      `SELECT c.*, s.full_name AS student_name
       FROM public.privacy_consent_records c
       JOIN public.sis_students s ON s.student_id = c.student_id
       ORDER BY c.updated_at DESC`
    );
    return res.rows;
  }

  async updateConsent(
    tx: SqlClient,
    schoolId: string,
    studentId: string,
    guardianUserId: string,
    purposeCode: string,
    granted: boolean
  ) {
    const res = await tx.query(
      `INSERT INTO public.privacy_consent_records
         (school_id, student_id, guardian_user_id, purpose_code, purpose_description, granted, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (student_id, purpose_code)
       DO UPDATE SET granted = EXCLUDED.granted, updated_at = now()
       RETURNING *`,
      [
        schoolId,
        studentId,
        guardianUserId,
        purposeCode,
        `Đồng thuận xử lý dữ liệu trẻ em cho mục đích ${purposeCode} (Luật 91/2025/QH15)`,
        granted,
      ]
    );
    return res.rows[0];
  }
}

export const childPrivacyPiiGateway = new ChildPrivacyPiiGateway();
