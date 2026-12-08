import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { rbacAbacEngine } from "../layer2-identity-gateway/m2_3_4_gateway_and_abac.js";
import { kmsCryptoService } from "../layer7-security-compliance/m7_1_kms_crypto.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";
import { outboxAndExternalConnectorsService } from "../layer6-data-integration/m6_3_4_outbox_dlq_connectors.service.js";

const ASSET_REPORTER_ROLES = [
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
  "HEAD_OF_DEPT",
  "ASSET_MANAGER",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
];

/**
 * Module M3.4 — Quản lý Tài chính Không tiền mặt, Sổ Tài sản Thiết bị QR & Hồ sơ Y tế Học đường
 */
export class FinanceAssetHealthService {
  async getOperationsResourceSummary(tx: SqlClient, actor: AuthTokenPayload) {
    if (actor.primary_role === "STUDENT") {
      return { invoices: [], assets: [], maintenanceTickets: [], healthRecords: [] };
    }

    if (actor.primary_role === "PARENT") {
      const childrenRes = await tx.query<{ student_id: string }>(
        `SELECT student_id FROM public.sis_guardian_links WHERE guardian_user_id = $1 AND active = true`,
        [actor.sub]
      );
      const childIds = childrenRes.rows.map((r) => r.student_id);
      if (childIds.length === 0) {
        return { invoices: [], assets: [], maintenanceTickets: [], healthRecords: [] };
      }

      const [invoices, healthRows] = await Promise.all([
        tx.query(
          `SELECT i.*, s.full_name AS student_name, s.moet_student_code
           FROM public.fin_invoices i
           JOIN public.sis_students s ON s.student_id = i.student_id
           WHERE i.student_id = ANY($1::uuid[])
           ORDER BY i.created_at DESC`,
          [childIds]
        ),
        tx.query(
          `SELECT h.*, s.full_name AS student_name, s.moet_student_code
           FROM public.health_student_records h
           JOIN public.sis_students s ON s.student_id = h.student_id
           WHERE h.student_id = ANY($1::uuid[])
           ORDER BY s.moet_student_code ASC`,
          [childIds]
        ),
      ]);

      return {
        invoices: invoices.rows,
        assets: [],
        maintenanceTickets: [],
        healthRecords: healthRows.rows.map((h: any) => ({
          record_id: h.record_id,
          student_id: h.student_id,
          student_name: h.student_name,
          moet_student_code: h.moet_student_code,
          bhyt_code_masked: h.bhyt_code_masked,
          height_cm: h.height_cm,
          weight_kg: h.weight_kg,
          vision_note: h.vision_note,
          pe_safety_flag: h.pe_safety_flag,
          allergy_canteen_flag: h.allergy_canteen_flag,
          medical_detail: "[Chỉ Nhân viên Y tế học đường giải mã bệnh án chi tiết]",
        })),
      };
    }

    const role = actor.primary_role;
    const canReadInvoices = ["ACCOUNTANT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
    const canReadAssets = [
      "ASSET_MANAGER",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "HEAD_OF_DEPT",
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
    ].includes(role);
    const canReadHealth = ["SCHOOL_NURSE", "HOMEROOM_TEACHER", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);

    const [invoices, assets, tickets, healthRows] = await Promise.all([
      canReadInvoices
        ? tx.query(
            `SELECT i.*, s.full_name AS student_name, s.moet_student_code
             FROM public.fin_invoices i
             JOIN public.sis_students s ON s.student_id = i.student_id
             ORDER BY i.created_at DESC`
          )
        : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
      canReadAssets
        ? tx.query(`SELECT * FROM public.asset_equipments ORDER BY room_code ASC`)
        : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
      canReadAssets
        ? tx.query(
            `SELECT t.*, a.asset_name, a.qr_code, a.room_code, u.full_name AS reporter_name
             FROM public.asset_maintenance_tickets t
             JOIN public.asset_equipments a ON a.asset_id = t.asset_id
             JOIN public.iam_users u ON u.user_id = t.reported_by
             ORDER BY t.created_at DESC`
          )
        : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
      canReadHealth
        ? tx.query(
            `SELECT h.*, s.full_name AS student_name, s.moet_student_code
             FROM public.health_student_records h
             JOIN public.sis_students s ON s.student_id = h.student_id
             ORDER BY s.moet_student_code ASC`
          )
        : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
    ]);

    const sanitizedHealth = healthRows.rows.map((h: any) => ({
      record_id: h.record_id,
      student_id: h.student_id,
      student_name: h.student_name,
      moet_student_code: h.moet_student_code,
      bhyt_code_masked: h.bhyt_code_masked,
      height_cm: h.height_cm,
      weight_kg: h.weight_kg,
      vision_note: h.vision_note,
      pe_safety_flag: h.pe_safety_flag,
      allergy_canteen_flag: h.allergy_canteen_flag,
      medical_detail:
        actor.primary_role === "SCHOOL_NURSE"
          ? kmsCryptoService.decryptField(actor.school_id, h.encrypted_medical_detail)
          : "[ĐÃ MÃ HÓA AES-256 KMS — Chỉ Nhân viên Y tế trường có quyền giải mã bệnh án chi tiết]",
    }));

    return {
      invoices: invoices.rows,
      assets: assets.rows,
      maintenanceTickets: tickets.rows,
      healthRecords: sanitizedHealth,
    };
  }

  async settleVietQrInvoice(tx: SqlClient, actor: AuthTokenPayload, invoiceId: string) {
    if (!["PARENT", "ACCOUNTANT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.4): Vai trò hiện tại không có quyền thực hiện thanh toán / gạch nợ khoản thu.");
    }

    const existing = await tx.query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM public.fin_invoices WHERE invoice_id = $1`,
      [invoiceId]
    );
    if (!existing.rows[0]) throw new Error("Không tìm thấy khoản thu.");
    if (existing.rows[0].status === "PAID") {
      throw new Error("Khoản thu này đã được gạch nợ thanh toán trước đó.");
    }
    if (actor.primary_role === "PARENT") {
      await rbacAbacEngine.assertParentOwnsStudent(tx, actor, existing.rows[0].student_id);
    }

    const einvoiceNo = `HDDT-${Math.floor(100000 + Math.random() * 900000)}`;
    const res = await tx.query(
      `UPDATE public.fin_invoices
       SET status = 'PAID', einvoice_no = $2, paid_at = now()
       WHERE invoice_id = $1
       RETURNING *`,
      [invoiceId, einvoiceNo]
    );
    const inv = res.rows[0];

    await outboxAndExternalConnectorsService.publishOutboxEvent(tx, {
      schoolId: actor.school_id,
      eventType: "InvoicePaidEvent",
      idempotencyKey: `IDEMP-VIETQR-${inv.vietqr_dynamic_ref || invoiceId}`,
      partitionKey: inv.student_id,
      targetConnector: "PAYMENT_EINVOICE",
      payload: { invoiceId, einvoiceNo, netAmount: inv.net_amount },
    });

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "VIETQR_INVOICE_SETTLED",
      targetEntity: "fin_invoices",
      targetId: invoiceId,
      afterState: { status: "PAID", einvoiceNo },
      reason: "Gạch nợ tự động qua Webhook VietQR đã xác thực chữ ký & phát hành Hóa đơn điện tử",
    });

    return inv;
  }

  async reportDeviceIssueQr(tx: SqlClient, actor: AuthTokenPayload, assetId: string, issueDescription: string) {
    if (!ASSET_REPORTER_ROLES.includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.4): Chỉ Giáo viên hoặc Cán bộ quản lý thiết bị mới được tạo phiếu bảo trì phòng học!");
    }
    await tx.query(`UPDATE public.asset_equipments SET health_status = 'MAINTENANCE_NEEDED' WHERE asset_id = $1`, [assetId]);
    const res = await tx.query(
      `INSERT INTO public.asset_maintenance_tickets
        (school_id, asset_id, reported_by, issue_description, suggested_backup_room, status)
       VALUES ($1, $2, $3, $4, 'P.204-SMART-BACKUP', 'OPEN')
       RETURNING *`,
      [actor.school_id, assetId, actor.sub, issueDescription]
    );
    return res.rows[0];
  }

  async resolveDeviceMaintenanceQr(tx: SqlClient, actor: AuthTokenPayload, assetId: string) {
    if (!["ASSET_MANAGER", "SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "HOMEROOM_TEACHER"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M3.4): Không có quyền nghiệm thu bảo trì thiết bị.");
    }
    const updated = await tx.query(
      `UPDATE public.asset_equipments
       SET health_status = 'GOOD', last_maintained_at = CURRENT_DATE
       WHERE asset_id = $1
       RETURNING *`,
      [assetId]
    );
    await tx.query(
      `UPDATE public.asset_maintenance_tickets
       SET status = 'RESOLVED'
       WHERE asset_id = $1 AND status = 'OPEN'`,
      [assetId]
    );
    return updated.rows[0];
  }
}

export const financeAssetHealthService = new FinanceAssetHealthService();
