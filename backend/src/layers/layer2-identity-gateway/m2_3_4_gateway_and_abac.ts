import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { identityAndVneidService, type AuthTokenPayload } from "./m2_1_2_idp_and_vneid.service.js";
import { withTenantRls, type SqlClient } from "../../config/supabase.js";
import type { WormAuditInput } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

export function throwDeniedWithWormAudit(message: string, audit: WormAuditInput): never {
  const err: any = new Error(message);
  err.pendingWormAudit = audit;
  throw err;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthTokenPayload;
      correlationId?: string;
    }
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Ma trận phân quyền Protected API Routes ở tầng API Gateway (M2.3 + M2.4)
 * Đồng bộ 1-1 với các Protected Routes trên giao diện React Router!
 */
const PROTECTED_ROUTE_ROLES: Array<{ prefix: string; roles: string[] }> = [
  {
    prefix: "/bi/",
    roles: ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"],
  },
  {
    prefix: "/security/worm-audit",
    roles: ["SCHOOL_ADMIN"],
  },
  {
    prefix: "/security/",
    roles: ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"],
  },
  {
    prefix: "/integration/",
    roles: ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"],
  },
  {
    prefix: "/identity/people",
    roles: ["SCHOOL_ADMIN", "PRINCIPAL"],
  },
  {
    prefix: "/finance/",
    roles: ["ACCOUNTANT", "PRINCIPAL", "VICE_PRINCIPAL", "PARENT"],
  },
  {
    prefix: "/assets/",
    roles: [
      "ASSET_MANAGER",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "HEAD_OF_DEPT",
      "REGISTRAR",
      "SCHOOL_ADMIN",
    ],
  },
];

/**
 * Module M2.3 — API Gateway & Traffic Guard (Supabase ES256 JWKS Verify, Anti-Tenant Spoofing, Rate Limit)
 */
export async function apiGatewayGuard(req: Request, res: Response, next: NextFunction) {
  const correlationId = (req.headers["x-correlation-id"] as string) || `corr-${crypto.randomUUID().slice(0, 12)}`;
  req.correlationId = correlationId;
  res.setHeader("X-Correlation-Id", correlationId);

  const isExamAutosave = req.path.includes("/exams/attempts");
  const limit = isExamAutosave ? 600 : 240;
  const key = `${req.ip || "local"}:${isExamAutosave ? "exam" : "std"}`;
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
  } else {
    bucket.count++;
    if (bucket.count > limit) {
      res.status(429).json({ error: "RATE_LIMIT_EXCEEDED", correlationId });
      return;
    }
  }

  // Các endpoint công khai không yêu cầu JWT
  if (req.path.startsWith("/public/") || req.path === "/auth/login" || req.path === "/health") {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      error: "UNAUTHORIZED_MISSING_TOKEN",
      message: "Yêu cầu đăng nhập qua Supabase Auth (M2.1).",
      correlationId,
    });
    return;
  }

  try {
    const payload = await identityAndVneidService.verifyAccessTokenAsync(authHeader.slice(7));
    const headerSchoolId = req.headers["x-school-id"] as string | undefined;

    // Chốt chặn M2.3: Chống giả mạo trường học (Anti-Tenant Spoofing)
    if (headerSchoolId && headerSchoolId !== payload.school_id) {
      res.status(403).json({
        error: "TENANT_SPOOFING_BLOCKED_M2_3",
        message: "Header X-School-Id không khớp với claim school_id của phiên Supabase Auth!",
        correlationId,
      });
      return;
    }

    // Kiểm tra phân quyền Protected Route theo vai trò (M2.4 Route Guard)
    const matchedRule = PROTECTED_ROUTE_ROLES.find((rule) => req.path.startsWith(rule.prefix));
    if (matchedRule && !matchedRule.roles.includes(payload.primary_role)) {
      res.status(403).json({
        error: "RBAC_ROUTE_FORBIDDEN_M2_4",
        message: `Vai trò ${payload.primary_role} không có quyền truy cập phân hệ ${matchedRule.prefix} (Yêu cầu: ${matchedRule.roles.join(", ")}).`,
        correlationId,
      });
      return;
    }

    req.auth = payload;
    next();
  } catch (err: any) {
    res.status(401).json({
      error: "INVALID_OR_EXPIRED_SUPABASE_JWT",
      message: err?.message || "Phiên Supabase Auth không hợp lệ hoặc đã hết hạn.",
      correlationId,
    });
  }
}

/**
 * Module M2.4 — Authorization Engine (RBAC + ABAC Policy Service & Separation of Duties)
 */
export class RbacAbacPolicyEngine {
  async assertNotAdminOnAcademicLegalResource(
    _tx: SqlClient,
    actor: AuthTokenPayload,
    attemptedAction: string,
    targetEntity: string,
    targetId: string
  ) {
    if (actor.primary_role === "SCHOOL_ADMIN") {
      throwDeniedWithWormAudit(
        "ABAC_SOD_DENIED (M2.4): Quản trị viên CNTT (SCHOOL_ADMIN) bị chặn quyền can thiệp Điểm số & Học bạ pháp lý!",
        {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: `SOD_DENIED_${attemptedAction}`,
          targetEntity,
          targetId,
          reason: "Chặn vi phạm Tách biệt nhiệm vụ (SoD M2.4): SCHOOL_ADMIN không có quyền sửa điểm hoặc ký học bạ!",
        }
      );
    }
  }

  async assertTeacherAssignedToClassSubject(
    tx: SqlClient,
    actor: AuthTokenPayload,
    classId: string,
    subjectCode: string
  ) {
    await this.assertNotAdminOnAcademicLegalResource(tx, actor, "EDIT_SCORE", "gb_score_entries", `${classId}:${subjectCode}`);

    const res = await tx.query(
      `SELECT assignment_id FROM public.sis_teaching_assignments
       WHERE teacher_id = $1 AND class_id = $2 AND subject_code = $3 AND active = true`,
      [actor.sub, classId, subjectCode]
    );

    if (res.rows.length === 0) {
      throwDeniedWithWormAudit(
        `ABAC_DENIED (M2.4): Tài khoản ${actor.full_name} không được phân công giảng dạy môn ${subjectCode} tại lớp này!`,
        {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "ABAC_DENIED_UNASSIGNED_SUBJECT",
          targetEntity: "gb_score_entries",
          targetId: `${classId}:${subjectCode}`,
          reason: "Giáo viên thao tác ngoài phạm vi lớp-môn được phân công chuyên môn",
        }
      );
    }
  }

  async assertParentOwnsStudent(tx: SqlClient, actor: AuthTokenPayload, studentId: string) {
    if (actor.primary_role !== "PARENT") return;
    const res = await tx.query(
      `SELECT link_id FROM public.sis_guardian_links
       WHERE guardian_user_id = $1 AND student_id = $2 AND active = true`,
      [actor.sub, studentId]
    );
    if (res.rows.length === 0) {
      throw new Error("ABAC_DENIED (M2.4): Phụ huynh chỉ được phép truy xuất dữ liệu của đúng con/em được xác thực giám hộ!");
    }
  }
}

export const rbacAbacEngine = new RbacAbacPolicyEngine();

export async function runInRequestTenant<T>(req: Request, fn: (tx: SqlClient, actor: AuthTokenPayload) => Promise<T>): Promise<T> {
  if (!req.auth) throw new Error("Missing authenticated context");
  const jti = req.auth.jti;
  const fastState = identityAndVneidService.isSessionActiveFast(jti);
  if (fastState === "REVOKED") {
    throw new Error("SESSION_REVOKED (M2.1): Phiên đăng nhập đã bị thu hồi khẩn cấp!");
  }
  return withTenantRls(req.auth.school_id, async (tx) => {
    if (fastState !== "ACTIVE") {
      const sess = await tx.query<{ revoked: boolean }>(
        `SELECT revoked FROM public.iam_sessions WHERE jti = $1`,
        [jti]
      );
      if (sess.rows[0]?.revoked) {
        identityAndVneidService.evictUserCache(undefined, jti);
        throw new Error("SESSION_REVOKED (M2.1): Phiên đăng nhập đã bị thu hồi khẩn cấp!");
      }
      identityAndVneidService.markSessionActive(jti, req.auth!.sub);
    }
    return fn(tx, req.auth!);
  });
}
