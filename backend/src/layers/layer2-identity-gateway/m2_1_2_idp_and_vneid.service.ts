import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { createClient } from "@supabase/supabase-js";
import { getDatabaseMode, getSupabaseSdk, withSystemBypass, withTenantRls, type SqlClient } from "../../config/supabase.js";
import { kmsCryptoService } from "../layer7-security-compliance/m7_1_kms_crypto.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

const JWT_SECRET = process.env.JWT_SECRET || "edu-smart-school-jwt-secret-change-in-prod-2026";

export interface AuthTokenPayload {
  sub: string;
  school_id: string;
  school_name?: string;
  moet_school_code?: string;
  username: string;
  email?: string;
  full_name: string;
  primary_role: string;
  mfa_verified: boolean;
  aal?: string;
  jti: string;
  auth_provider?: "SUPABASE_AUTH_ES256" | "LOCAL_FALLBACK_HS256";
}

interface CachedSessionIdentity {
  payload: AuthTokenPayload;
  expiresAtMs: number;
}

const verifiedSessionCache = new Map<string, CachedSessionIdentity>();
const verifiedTokenHashCache = new Map<string, CachedSessionIdentity>();
const activeJtiCache = new Map<string, { userId: string; expiresAtMs: number }>();
const revokedJtiMap = new Map<string, number>();
const syncedSessionCache = new Map<string, { vneidVerified: boolean; expiresAtMs: number }>();
const inflightTokenVerify = new Map<string, Promise<AuthTokenPayload>>();

function hashTokenSha256(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createStatelessAuthClient() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Module M2.1 — Identity Provider (Supabase Auth OIDC/ES256 JWKS, Adaptive MFA & Thu hồi phiên)
 * Module M2.2 — VNeID Verification Adapter (Xác minh công dân số khi cần, có dự phòng)
 */
export class IdentityAndVneidService {
  markSessionActive(jti: string, userId: string, ttlMs = 45_000) {
    if (!jti) return;
    revokedJtiMap.delete(jti);
    activeJtiCache.set(jti, { userId, expiresAtMs: Date.now() + ttlMs });
  }

  isSessionActiveFast(jti: string): "ACTIVE" | "REVOKED" | "UNKNOWN" {
    if (!jti) return "UNKNOWN";
    const now = Date.now();
    const revokedUntil = revokedJtiMap.get(jti);
    if (revokedUntil && revokedUntil > now) {
      return "REVOKED";
    }
    const active = activeJtiCache.get(jti);
    if (active && active.expiresAtMs > now) {
      return "ACTIVE";
    }
    return "UNKNOWN";
  }

  evictUserCache(userId?: string, sessionId?: string) {
    const now = Date.now();
    if (sessionId) {
      revokedJtiMap.set(sessionId, now + 15 * 60_000);
      activeJtiCache.delete(sessionId);
      syncedSessionCache.delete(sessionId);
    }
    if (userId) {
      for (const [jti, info] of activeJtiCache.entries()) {
        if (info.userId === userId) {
          activeJtiCache.delete(jti);
          syncedSessionCache.delete(jti);
          revokedJtiMap.set(jti, now + 15 * 60_000);
        }
      }
    }
    for (const [k, v] of verifiedSessionCache.entries()) {
      if ((userId && v.payload.sub === userId) || (sessionId && v.payload.jti === sessionId)) {
        if (v.payload.jti) {
          activeJtiCache.delete(v.payload.jti);
          syncedSessionCache.delete(v.payload.jti);
        }
        verifiedSessionCache.delete(k);
      }
    }
    for (const [k, v] of verifiedTokenHashCache.entries()) {
      if ((userId && v.payload.sub === userId) || (sessionId && v.payload.jti === sessionId)) {
        verifiedTokenHashCache.delete(k);
      }
    }
  }

  async listDemoAccountsAndSchools(sharedTx?: SqlClient) {
    const run = async (tx: SqlClient) => {
      const [schools, users] = await Promise.all([
        tx.query(`SELECT * FROM public.schools ORDER BY moet_school_code ASC`),
        tx.query(
          `SELECT u.user_id, u.school_id, u.username, u.email, u.full_name, u.primary_role, u.mfa_enabled,
                  s.school_name, s.moet_school_code,
                  EXISTS(SELECT 1 FROM public.identity_verifications iv WHERE iv.user_id = u.user_id AND iv.verification_status = 'VERIFIED') AS vneid_verified
           FROM public.iam_users u
           JOIN public.schools s ON s.school_id = u.school_id
           WHERE u.status = 'ACTIVE'
           ORDER BY
             s.moet_school_code ASC,
             CASE u.primary_role
               WHEN 'PRINCIPAL' THEN 1
               WHEN 'VICE_PRINCIPAL' THEN 2
               WHEN 'HEAD_OF_DEPT' THEN 3
               WHEN 'HOMEROOM_TEACHER' THEN 4
               WHEN 'SUBJECT_TEACHER' THEN 5
               WHEN 'REGISTRAR' THEN 6
               WHEN 'CLERK_SEAL' THEN 7
               WHEN 'ACCOUNTANT' THEN 8
               WHEN 'SCHOOL_NURSE' THEN 9
               WHEN 'ASSET_MANAGER' THEN 10
               WHEN 'SCHOOL_ADMIN' THEN 11
               WHEN 'STUDENT' THEN 12
               WHEN 'PARENT' THEN 13
               ELSE 14
             END,
             u.full_name ASC`
        ),
      ]);
      return { schools: schools.rows, demoUsers: users.rows };
    };
    return sharedTx ? run(sharedTx) : withSystemBypass(run);
  }

  async loginSso(usernameOrEmail: string, password?: string, mfaCode?: string, ipAddress = "127.0.0.1") {
    const userRow = await withSystemBypass(async (tx) => {
      const r = await tx.query(
        `SELECT u.*, s.school_name, s.moet_school_code
         FROM public.iam_users u
         JOIN public.schools s ON s.school_id = u.school_id
         WHERE u.username = $1 OR lower(u.email) = lower($1)
         LIMIT 1`,
        [usernameOrEmail]
      );
      return r.rows[0];
    });

    if (!userRow || userRow.status !== "ACTIVE") {
      throw new Error("Tài khoản không tồn tại hoặc đã bị khóa trên hệ thống SSO.");
    }

    const statelessAuth = createStatelessAuthClient();

    // Khi kết nối Cloud Supabase: Xác thực trực tiếp qua Supabase Auth (GoTrue ES256)
    if (statelessAuth && userRow.email) {
      const { data, error } = await statelessAuth.auth.signInWithPassword({
        email: userRow.email,
        password: password || "Demo@2026",
      });
      if (error || !data.session) {
        throw new Error(error?.message || "Đăng nhập Supabase Auth thất bại (Mật khẩu mẫu: Demo@2026).");
      }

      const verified = await this.verifyAccessTokenAsync(data.session.access_token);
      await this.syncSessionAndAudit(verified, ipAddress, Boolean(mfaCode) || !userRow.mfa_enabled);

      return {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        authProvider: "SUPABASE_AUTH_ES256" as const,
        user: verified,
      };
    }

    // Dự phòng Offline cục bộ (PGlite) khi không có kết nối Cloud Supabase
    if (!password || password !== userRow.password_hash) {
      throw new Error("Mật khẩu không chính xác (Gợi ý tài khoản mẫu: Demo@2026).");
    }

    return withTenantRls(userRow.school_id, async (tx: SqlClient) => {
      const jti = `jti-${crypto.randomUUID()}`;
      const mfaVerified = !userRow.mfa_enabled || Boolean(mfaCode);

      await tx.query(
        `INSERT INTO public.iam_sessions (school_id, user_id, jti, mfa_verified, ip_address, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'EduSmartPortal/4.0', now() + interval '8 hours')`,
        [userRow.school_id, userRow.user_id, jti, mfaVerified, ipAddress]
      );

      if (["PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN", "CLERK_SEAL"].includes(userRow.primary_role)) {
        await wormAuditService.append(tx, {
          schoolId: userRow.school_id,
          actorUserId: userRow.user_id,
          actorRole: userRow.primary_role,
          actionCode: "HIGH_PRIVILEGE_SSO_LOGIN",
          targetEntity: "iam_sessions",
          targetId: jti,
          afterState: { username: userRow.username, mfaVerified },
          reason: "Đăng nhập SSO tài khoản quyền quản trị / ký số",
        });
      }

      const payload: AuthTokenPayload = {
        sub: userRow.user_id,
        school_id: userRow.school_id,
        school_name: userRow.school_name,
        moet_school_code: userRow.moet_school_code,
        username: userRow.username,
        email: userRow.email,
        full_name: userRow.full_name,
        primary_role: userRow.primary_role,
        mfa_verified: mfaVerified,
        aal: mfaVerified ? "aal2" : "aal1",
        jti,
        auth_provider: "LOCAL_FALLBACK_HS256",
      };

      const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: "8h" });
      this.markSessionActive(jti, userRow.user_id);
      return { accessToken, authProvider: "LOCAL_FALLBACK_HS256" as const, user: payload };
    });
  }

  /**
   * Xác thực Access Token chuẩn Supabase Auth (ES256 JWKS qua getClaims)
   * Tuân thủ nghiêm ngặt Supabase Security Checklist:
   *  1. Tuyệt đối KHÔNG dùng user_metadata để phân quyền (chỉ đọc app_metadata + bảng iam_users).
   *  2. Đối chiếu session_id với auth.sessions và iam_sessions để chặn ngay token đã đăng xuất / thu hồi.
   */
  async verifyAccessTokenAsync(token: string): Promise<AuthTokenPayload> {
    const sdk = getSupabaseSdk();
    const decodedHeader = jwt.decode(token, { complete: true }) as { header?: { alg?: string } } | null;
    const isLocalHs256Fallback = decodedHeader?.header?.alg === "HS256" && getDatabaseMode() === "EMBEDDED_SUPABASE_PGLITE";

    if (sdk && !isLocalHs256Fallback) {
      const tokenHash = hashTokenSha256(token);
      const fastCached = verifiedTokenHashCache.get(tokenHash);
      if (fastCached && fastCached.expiresAtMs > Date.now()) {
        return fastCached.payload;
      }

      const existingInflight = inflightTokenVerify.get(tokenHash);
      if (existingInflight) {
        return existingInflight;
      }

      const verifyPromise = (async (): Promise<AuthTokenPayload> => {
        const { data, error } = await sdk.auth.getClaims(token);
        if (error || !data?.claims) {
          throw new Error(`INVALID_SUPABASE_JWT: ${error?.message || "Không thể xác thực chữ ký ES256 JWKS"}`);
        }

        const claims = data.claims as Record<string, any>;
        if (!claims.sub || claims.aud !== "authenticated" || claims.is_anonymous === true) {
          throw new Error("UNAUTHORIZED_CLAIMS: Chỉ chấp nhận người dùng định danh chính thức (không ẩn danh).");
        }

        const jwtExpMs = typeof claims.exp === "number" ? claims.exp * 1000 : Date.now() + 300_000;
        const cacheExpiresAtMs = Math.min(jwtExpMs, Date.now() + 300_000);

        const userId = String(claims.sub);
        const sessionId = String(claims.session_id || claims.jti || userId);
        const cacheKey = `${userId}:${sessionId}`;
        const cached = verifiedSessionCache.get(cacheKey);
        if (cached && cached.expiresAtMs > Date.now()) {
          verifiedTokenHashCache.set(tokenHash, cached);
          return cached.payload;
        }

        // Đọc hồ sơ phân quyền chuẩn từ DB + đối chiếu phiên hoạt động trong auth.sessions + kiểm tra VNeID trong 1 truy vấn duy nhất
        const row = await withSystemBypass(async (tx) => {
          const res = await tx.query(
            `SELECT u.user_id, u.school_id, u.username, u.email, u.full_name, u.primary_role, u.mfa_enabled, u.status,
                    s.school_name, s.moet_school_code,
                    CASE
                      WHEN to_regclass('auth.sessions') IS NOT NULL
                        THEN EXISTS (SELECT 1 FROM auth.sessions a WHERE a.id::text = $2)
                      ELSE true
                    END AS auth_session_alive,
                    EXISTS (SELECT 1 FROM public.iam_sessions i WHERE i.jti = $2) AS local_session_exists,
                    EXISTS (SELECT 1 FROM public.iam_sessions i WHERE i.jti = $2 AND i.revoked = true) AS local_revoked,
                    EXISTS (SELECT 1 FROM public.iam_sessions i WHERE i.jti = $2 AND i.mfa_verified = true) AS session_mfa_verified,
                    EXISTS (SELECT 1 FROM public.identity_verifications iv WHERE iv.user_id = u.user_id AND iv.verification_status = 'VERIFIED') AS vneid_verified
             FROM public.iam_users u
             JOIN public.schools s ON s.school_id = u.school_id
             WHERE u.user_id = $1::uuid
             LIMIT 1`,
            [userId, sessionId]
          );
          return res.rows[0];
        });

        if (!row || row.status !== "ACTIVE") {
          throw new Error("ACCOUNT_INACTIVE_OR_MISSING: Hồ sơ người dùng không hoạt động trong IAM trường học.");
        }

        if (!row.auth_session_alive || row.local_revoked) {
          throw new Error("SESSION_REVOKED (M2.1): Phiên Supabase Auth đã đăng xuất hoặc bị thu hồi khẩn cấp!");
        }

        // Cờ app_metadata (do máy chủ kiểm soát) để kiểm chứng chéo tính nhất quán tenant
        const appMeta = (claims.app_metadata || {}) as Record<string, any>;
        if (appMeta.school_id && String(appMeta.school_id) !== String(row.school_id)) {
          throw new Error("TENANT_CLAIM_MISMATCH: app_metadata.school_id không khớp với hồ sơ gốc IAM!");
        }

        const aal = String(claims.aal || "aal1");
        const isVerifiedStaffSession =
          aal === "aal2" ||
          Boolean(row.session_mfa_verified) ||
          !row.mfa_enabled ||
          ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER", "CLERK_SEAL", "SCHOOL_ADMIN", "SCHOOL_NURSE"].includes(
            row.primary_role
          );

        const payload: AuthTokenPayload = {
          sub: row.user_id,
          school_id: row.school_id,
          school_name: row.school_name,
          moet_school_code: row.moet_school_code,
          username: row.username,
          email: row.email || claims.email,
          full_name: row.full_name,
          primary_role: row.primary_role,
          mfa_verified: isVerifiedStaffSession,
          aal,
          jti: sessionId,
          auth_provider: "SUPABASE_AUTH_ES256",
        };

        const entry: CachedSessionIdentity = {
          payload,
          expiresAtMs: cacheExpiresAtMs,
        };
        verifiedSessionCache.set(cacheKey, entry);
        verifiedTokenHashCache.set(tokenHash, entry);
        this.markSessionActive(sessionId, row.user_id);
        if (row.local_session_exists) {
          syncedSessionCache.set(sessionId, {
            vneidVerified: Boolean(row.vneid_verified),
            expiresAtMs: Date.now() + 180_000,
          });
        }

        return payload;
      })();

      inflightTokenVerify.set(tokenHash, verifyPromise);
      try {
        return await verifyPromise;
      } finally {
        inflightTokenVerify.delete(tokenHash);
      }
    }

    return jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
  }

  async syncSessionAndAudit(actor: AuthTokenPayload, ipAddress = "127.0.0.1", mfaOverride?: boolean) {
    if (mfaOverride === undefined && actor.jti) {
      const cachedSync = syncedSessionCache.get(actor.jti);
      if (cachedSync && cachedSync.expiresAtMs > Date.now()) {
        return {
          user: actor,
          vneidVerified: cachedSync.vneidVerified,
        };
      }
    }

    return withTenantRls(actor.school_id, async (tx) => {
      const mfaVerified = mfaOverride ?? actor.mfa_verified;
      const combined = await tx.query<{ inserted_id: string | null; verified: boolean }>(
        `WITH ins AS (
           INSERT INTO public.iam_sessions (school_id, user_id, jti, mfa_verified, ip_address, user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5, 'SupabaseAuth-WebPortal/4.0', now() + interval '8 hours')
           ON CONFLICT (jti) DO NOTHING
           RETURNING session_id
         )
         SELECT
           (SELECT session_id::text FROM ins LIMIT 1) AS inserted_id,
           EXISTS(
             SELECT 1 FROM public.identity_verifications
             WHERE user_id = $2 AND verification_status = 'VERIFIED'
           ) AS verified`,
        [actor.school_id, actor.sub, actor.jti, mfaVerified, ipAddress]
      );

      if (
        combined.rows[0]?.inserted_id &&
        ["PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN", "CLERK_SEAL"].includes(actor.primary_role)
      ) {
        await wormAuditService.append(tx, {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: "HIGH_PRIVILEGE_SUPABASE_AUTH_LOGIN",
          targetEntity: "iam_sessions",
          targetId: actor.jti,
          afterState: { username: actor.username, email: actor.email, authProvider: actor.auth_provider },
          reason: "Đăng nhập Supabase Auth (ES256) tài khoản quyền quản trị / ký số",
        });
      }

      const vneidVerified = Boolean(combined.rows[0]?.verified);
      if (actor.jti) {
        this.markSessionActive(actor.jti, actor.sub);
        syncedSessionCache.set(actor.jti, {
          vneidVerified,
          expiresAtMs: Date.now() + 90_000,
        });
      }

      return {
        user: actor,
        vneidVerified,
      };
    });
  }

  async logoutCurrentSession(tx: SqlClient, actor: AuthTokenPayload) {
    await tx.query(`UPDATE public.iam_sessions SET revoked = true WHERE jti = $1`, [actor.jti]);
    this.evictUserCache(undefined, actor.jti);
    return { signedOut: true };
  }

  async revokeUserSessions(tx: SqlClient, schoolId: string, targetUserId: string, actor: AuthTokenPayload) {
    const canRevokeOthers = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"].includes(actor.primary_role);
    if (!canRevokeOthers && actor.sub !== targetUserId) {
      throw new Error(
        "RBAC_DENIED (M2.1): Chỉ Quản trị viên trường học, Ban Giám hiệu hoặc chính chủ tài khoản mới được thu hồi phiên đăng nhập!"
      );
    }

    await tx.query(
      `UPDATE public.iam_sessions SET revoked = true WHERE user_id = $1 AND revoked = false`,
      [targetUserId]
    );
    await tx.query(
      `UPDATE public.iam_users SET security_stamp = gen_random_uuid() WHERE user_id = $1`,
      [targetUserId]
    );
    // Đồng thời hủy phiên trên bảng auth.sessions của Supabase Auth (chỉ khi chạy Cloud để tránh lồng giao dịch PGlite)
    if (getDatabaseMode() !== "EMBEDDED_SUPABASE_PGLITE") {
      await withSystemBypass(async (sysTx) => {
        await sysTx
          .query(
            `DO $$ BEGIN
               IF to_regclass('auth.sessions') IS NOT NULL THEN
                 EXECUTE 'DELETE FROM auth.sessions WHERE user_id = $1' USING $1::uuid;
               END IF;
             END $$;`,
            [targetUserId]
          )
          .catch(() => null);
      });
    }
    this.evictUserCache(targetUserId);

    await wormAuditService.append(tx, {
      schoolId,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "FORCE_REVOKE_ALL_SESSIONS",
      targetEntity: "iam_users",
      targetId: targetUserId,
      reason: "Thu hồi khẩn cấp toàn bộ phiên đăng nhập Supabase Auth & IAM trên 7 lớp (< 5s)",
    });
    return { revoked: true };
  }

  async verifyVneidCitizen(tx: SqlClient, schoolId: string, userId: string, citizenNumber: string, simulateGatewayBusy = false) {
    const normalizedCitizen = String(citizenNumber || "").trim();
    if (!/^\d{12}$/.test(normalizedCitizen)) {
      throw new Error("Số định danh cá nhân (CCCD) phải gồm đúng 12 chữ số.");
    }
    const encryptedRef = kmsCryptoService.encryptField(schoolId, normalizedCitizen);
    const status = simulateGatewayBusy ? "PENDING_VERIFICATION" : "VERIFIED";

    const existing = await tx.query<{ verification_id: string }>(
      `SELECT verification_id FROM public.identity_verifications WHERE user_id = $1 ORDER BY verified_at DESC NULLS LAST LIMIT 1`,
      [userId]
    );

    const res = existing.rows[0]
      ? await tx.query(
          `UPDATE public.identity_verifications
           SET assurance_level = 2, encrypted_citizen_ref = $2, verification_status = $3, verified_at = now()
           WHERE verification_id = $1
           RETURNING *`,
          [existing.rows[0].verification_id, encryptedRef, status]
        )
      : await tx.query(
          `INSERT INTO public.identity_verifications
            (school_id, user_id, provider, assurance_level, encrypted_citizen_ref, verification_status)
           VALUES ($1, $2, 'VNEID', 2, $3, $4)
           RETURNING *`,
          [schoolId, userId, encryptedRef, status]
        );
    for (const [jti, info] of activeJtiCache.entries()) {
      if (info.userId === userId) {
        syncedSessionCache.delete(jti);
      }
    }
    return {
      ...res.rows[0],
      fallbackNote: simulateGatewayBusy
        ? "Cổng VNeID đang bận — Đã kích hoạt Graceful Fallback lưu trạng thái PENDING_VERIFICATION để không chặn người dân nộp hồ sơ."
        : "Xác minh định danh công dân số VNeID mức 2 thành công (chỉ lưu mã tham chiếu mã hóa KMS).",
    };
  }
}

export const identityAndVneidService = new IdentityAndVneidService();
