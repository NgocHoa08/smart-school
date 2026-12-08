import crypto from "node:crypto";
import type { SqlClient } from "../../config/supabase.js";

export interface WormAuditInput {
  schoolId: string;
  actorUserId: string | null;
  actorRole: string;
  actionCode: string;
  targetEntity: string;
  targetId: string;
  beforeState?: Record<string, any> | null;
  afterState?: Record<string, any> | null;
  reason?: string;
  correlationId?: string;
}

/**
 * Module M7.3 — Nhật ký Kiểm toán Bất biến (WORM Immutable Audit Trail)
 * Phối hợp trực tiếp với PostgreSQL Trigger (trg_worm_compute_hash & trg_worm_immutable).
 */
export class WormAuditService {
  async append(tx: SqlClient, input: WormAuditInput) {
    const res = await tx.query(
      `INSERT INTO public.worm_audit_logs
        (school_id, actor_user_id, actor_role, action_code, target_entity, target_id, before_state, after_state, reason, correlation_id, prev_hash, curr_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, '', '')
       RETURNING *`,
      [
        input.schoolId,
        input.actorUserId,
        input.actorRole,
        input.actionCode,
        input.targetEntity,
        input.targetId,
        input.beforeState ? JSON.stringify(input.beforeState) : null,
        input.afterState ? JSON.stringify(input.afterState) : null,
        input.reason || null,
        input.correlationId || `corr-${crypto.randomUUID().slice(0, 8)}`,
      ]
    );
    return res.rows[0];
  }

  async listAndVerifyChain(tx: SqlClient, schoolId: string) {
    const res = await tx.query<{
      seq_no: number;
      audit_id: string;
      school_id: string;
      actor_user_id: string | null;
      actor_role: string;
      action_code: string;
      target_entity: string;
      target_id: string;
      before_state: any;
      after_state: any;
      reason: string | null;
      correlation_id: string;
      prev_hash: string;
      curr_hash: string;
      recorded_at: string;
    }>(
      `SELECT * FROM public.worm_audit_logs
       WHERE school_id = $1
       ORDER BY seq_no ASC`,
      [schoolId]
    );

    let expectedPrev = "GENESIS_WORM_ROOT_0000000000000000000000000000000000000000000000";
    let chainIntact = true;
    let brokenAtSeq: number | null = null;

    for (const row of res.rows) {
      if (row.prev_hash !== expectedPrev) {
        chainIntact = false;
        brokenAtSeq = row.seq_no;
        break;
      }
      expectedPrev = row.curr_hash;
    }

    return {
      chainIntact,
      brokenAtSeq,
      totalRecords: res.rows.length,
      latestHash: res.rows.length > 0 ? res.rows[res.rows.length - 1].curr_hash : expectedPrev,
      records: [...res.rows].reverse(),
    };
  }

  /**
   * Kịch bản kiểm chứng thực tế: Thử cố tình xóa hoặc sửa bản ghi WORM để chứng minh Trigger CSDL chặn cứng!
   */
  async simulateTamperAttack(tx: SqlClient) {
    await tx.query(`DELETE FROM public.worm_audit_logs WHERE seq_no = (SELECT min(seq_no) FROM public.worm_audit_logs)`);
  }
}

export const wormAuditService = new WormAuditService();
