import crypto from "node:crypto";
import dns from "node:dns";
import fs from "node:fs";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore if unsupported in runtime
}
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { PGlite } from "@electric-sql/pglite";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import type { Database } from "../types/supabase-database.types.js";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../.env") });

export interface SqlClient {
  query<T = Record<string, any>>(sql: string, params?: any[]): Promise<{ rows: T[]; rowCount: number }>;
}

export type DbMode =
  | "CLOUD_SUPABASE_PG"
  | "CLOUD_SUPABASE_EDGE_RLS"
  | "EMBEDDED_SUPABASE_PGLITE";

let pgPool: pg.Pool | null = null;
let pgliteInstance: PGlite | null = null;
let supabaseSdkClient: SupabaseClient<Database> | null = null;
let edgeBridgeConfig: { endpoint: string; hmacSecret: string; publishableKey: string } | null = null;
let dbMode: DbMode = "EMBEDDED_SUPABASE_PGLITE";
let initPromise: Promise<void> | null = null;

// Khởi tạo @supabase/supabase-js chuẩn TypeScript Database Schema
const configuredSupabaseUrl = process.env.SUPABASE_URL?.trim();
const configuredSupabaseKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ""
).trim();

if (configuredSupabaseUrl && configuredSupabaseKey) {
  supabaseSdkClient = createClient<Database>(configuredSupabaseUrl, configuredSupabaseKey, {
    auth: { persistSession: false },
  });
}

export function getSupabaseSdk(): SupabaseClient<Database> | null {
  return supabaseSdkClient;
}

export function getDatabaseMode(): DbMode {
  return dbMode;
}

async function invokeCloudEdgeRlsBridge<T = Record<string, any>>(payload: {
  action?: "PING" | "QUERY" | "BATCH";
  mode?: "TENANT_RLS" | "SYSTEM_BYPASS";
  schoolId?: string;
  sql?: string;
  params?: any[];
  queries?: Array<{ sql: string; params?: any[] }>;
}): Promise<T> {
  if (!edgeBridgeConfig) {
    throw new Error("Cloud Supabase Edge RLS Bridge is not initialized");
  }
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const signature = crypto
    .createHmac("sha256", edgeBridgeConfig.hmacSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const res = await fetch(edgeBridgeConfig.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: edgeBridgeConfig.publishableKey,
      "x-bridge-timestamp": timestamp,
      "x-bridge-signature": signature,
    },
    body: rawBody,
  });

  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    throw new Error(data?.error || `Cloud Supabase Bridge HTTP ${res.status}`);
  }
  return data as T;
}

export async function initDatabase(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const repoRoot = path.resolve(here, "../../..");

    // Ưu tiên 1: Direct Cloud Supabase PostgreSQL URI (nếu cấu hình SUPABASE_DB_URL)
    if (process.env.SUPABASE_DB_URL && process.env.SUPABASE_DB_URL.trim() !== "") {
      dbMode = "CLOUD_SUPABASE_PG";
      const migrationSql = fs.readFileSync(
        path.join(repoRoot, "supabase/migrations/20261204000001_init_7layers_31modules_rls.sql"),
        "utf-8"
      );
      const seedSql = fs.readFileSync(path.join(repoRoot, "supabase/seed.sql"), "utf-8");
      const enrichmentPath = path.join(repoRoot, "supabase/demo_enrichment.sql");
      const enrichmentSql = fs.existsSync(enrichmentPath) ? fs.readFileSync(enrichmentPath, "utf-8") : "";

      pgPool = new pg.Pool({
        connectionString: process.env.SUPABASE_DB_URL,
        ssl: { rejectUnauthorized: false },
        max: 15,
      });
      const client = await pgPool.connect();
      try {
        await client.query(migrationSql);
        const check = await client.query("SELECT count(*)::int AS c FROM public.schools");
        if (check.rows[0].c === 0) {
          await client.query(seedSql);
          if (enrichmentSql) await client.query(enrichmentSql);
        }
      } finally {
        client.release();
      }
      console.log("[M6.2 DB] Connected directly to Cloud Supabase PostgreSQL with FORCE RLS enabled.");
      return;
    }

    // Ưu tiên 2: Live Cloud Supabase qua cầu nối Edge Function thực thi cứng SET LOCAL ROLE app_tenant_user + FORCE RLS
    if (
      process.env.SUPABASE_URL &&
      process.env.SUPABASE_URL.trim() !== "" &&
      process.env.SUPABASE_BRIDGE_HMAC_SECRET &&
      process.env.SUPABASE_BRIDGE_HMAC_SECRET.trim() !== ""
    ) {
      dbMode = "CLOUD_SUPABASE_EDGE_RLS";
      edgeBridgeConfig = {
        endpoint: `${process.env.SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/edu-rls-bridge`,
        hmacSecret: process.env.SUPABASE_BRIDGE_HMAC_SECRET.trim(),
        publishableKey:
          process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "",
      };
      // Không chặn request đầu tiên trên Vercel bằng 1 vòng PING thừa (tiết kiệm 500-900ms cold-start!)
      if (!process.env.VERCEL) {
        void invokeCloudEdgeRlsBridge<{ ok: boolean; schoolsCount: number }>({ action: "PING" })
          .then((ping) => {
            console.log(
              `[M6.2 DB] Connected LIVE to Cloud Supabase (${process.env.SUPABASE_URL}) via Edge RLS Bridge — Active Schools: ${ping.schoolsCount}, FORCE RLS: ON.`
            );
          })
          .catch(() => undefined);
      }
      return;
    }

    // Ưu tiên 3: Dự phòng Offline cục bộ bằng Embedded PostgreSQL 16 (PGlite) — chỉ nạp lười khi chạy offline
    dbMode = "EMBEDDED_SUPABASE_PGLITE";
    const { PGlite: PGliteCtor } = await import("@electric-sql/pglite");
    const migrationSql = fs.readFileSync(
      path.join(repoRoot, "supabase/migrations/20261204000001_init_7layers_31modules_rls.sql"),
      "utf-8"
    );
    const seedSql = fs.readFileSync(path.join(repoRoot, "supabase/seed.sql"), "utf-8");
    const enrichmentPath = path.join(repoRoot, "supabase/demo_enrichment.sql");
    const enrichmentSql = fs.existsSync(enrichmentPath) ? fs.readFileSync(enrichmentPath, "utf-8") : "";

    const dataDir = process.env.VERCEL
      ? path.join(os.tmpdir(), "supabase-pgdata")
      : path.join(repoRoot, ".data/supabase-pgdata");
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    pgliteInstance = await PGliteCtor.create({
      dataDir,
    });
    await pgliteInstance.exec(migrationSql);
    const check = await pgliteInstance.query<{ c: number }>("SELECT count(*)::int AS c FROM public.schools");
    if (!check.rows[0] || Number(check.rows[0].c) === 0) {
      await pgliteInstance.exec(seedSql);
      if (enrichmentSql) await pgliteInstance.exec(enrichmentSql);
    }
    console.log("[M6.2 DB] Initialized Supabase-compatible PostgreSQL 16 (PGlite) with FORCE RLS & Seed Data.");
  })();

  return initPromise;
}

function createEdgeAutoBatchSqlClient(mode: "TENANT_RLS" | "SYSTEM_BYPASS", schoolId?: string): SqlClient {
  interface PendingQuery {
    sql: string;
    params: any[];
    resolve: (res: { rows: any[]; rowCount: number }) => void;
    reject: (err: any) => void;
  }

  let pendingQueue: PendingQuery[] = [];
  let flushScheduled = false;

  const scheduleFlush = (fn: () => void) => {
    if (typeof setImmediate === "function") {
      setImmediate(fn);
    } else {
      setTimeout(fn, 0);
    }
  };

  const flushBatch = async () => {
    flushScheduled = false;
    const batch = pendingQueue;
    pendingQueue = [];
    if (batch.length === 0) return;

    if (batch.length === 1) {
      const single = batch[0];
      try {
        const res = await invokeCloudEdgeRlsBridge<{ rows: any[]; rowCount: number }>({
          action: "QUERY",
          mode,
          schoolId,
          sql: single.sql,
          params: single.params,
        });
        single.resolve(res);
      } catch (err) {
        single.reject(err);
      }
      return;
    }

    try {
      const res = await invokeCloudEdgeRlsBridge<{
        results?: Array<{ rows: any[]; rowCount: number }>;
      }>({
        action: "BATCH",
        mode,
        schoolId,
        queries: batch.map((item) => ({ sql: item.sql, params: item.params })),
      });

      if (Array.isArray(res?.results) && res.results.length === batch.length) {
        for (let i = 0; i < batch.length; i++) {
          batch[i].resolve(res.results[i]);
        }
      } else {
        await Promise.all(
          batch.map(async (item) => {
            try {
              const singleRes = await invokeCloudEdgeRlsBridge<{ rows: any[]; rowCount: number }>({
                action: "QUERY",
                mode,
                schoolId,
                sql: item.sql,
                params: item.params,
              });
              item.resolve(singleRes);
            } catch (err) {
              item.reject(err);
            }
          })
        );
      }
    } catch (batchErr) {
      for (const item of batch) {
        item.reject(batchErr);
      }
    }
  };

  return {
    query<R = Record<string, any>>(sql: string, params: any[] = []) {
      return new Promise<{ rows: R[]; rowCount: number }>((resolve, reject) => {
        pendingQueue.push({ sql, params, resolve: resolve as any, reject });
        if (!flushScheduled) {
          flushScheduled = true;
          scheduleFlush(() => {
            void flushBatch();
          });
        }
      });
    },
  };
}
/**
 * M6.2 Multi-Tenant RLS Executor:
 * Thực thi truy vấn bên trong một Transaction PostgreSQL có gán cứng:
 *   SET LOCAL ROLE app_tenant_user;
 *   SELECT set_config('app.current_school_id', $1, true);
 * Đảm bảo nhân PostgreSQL tự động chặn 100% truy cập chéo trường ở cấp độ Row-Level Security!
 */
export async function withTenantRls<T>(
  schoolId: string,
  fn: (tx: SqlClient) => Promise<T>
): Promise<T> {
  await initDatabase();

  const persistPendingWormAuditIfAny = async (err: any) => {
    const audit = err?.pendingWormAudit;
    if (!audit || err?._wormAuditPersisted) return;
    err._wormAuditPersisted = true;
    try {
      const { wormAuditService } = await import("../layers/layer7-security-compliance/m7_3_worm_audit.service.js");
      await withTenantRls(audit.schoolId || schoolId, async (auditTx) => {
        await wormAuditService.append(auditTx, audit);
      });
    } catch {
      // Không để lỗi ghi log phụ che khuất lỗi bảo mật gốc
    }
  };

  if (pgPool) {
    const client = await pgPool.connect();
    let failedErr: any = null;
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE app_tenant_user");
      await client.query("SELECT set_config('app.current_school_id', $1, true)", [schoolId]);
      await client.query("SELECT set_config('app.system_bypass_rls', 'off', true)");
      const wrapped: SqlClient = {
        async query<R = Record<string, any>>(sql: string, params: any[] = []) {
          const res = await client.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const out = await fn(wrapped);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK");
      failedErr = err;
      throw err;
    } finally {
      client.release();
      if (failedErr) {
        await persistPendingWormAuditIfAny(failedErr);
      }
    }
  }

  if (edgeBridgeConfig) {
    const wrapped = createEdgeAutoBatchSqlClient("TENANT_RLS", schoolId);
    try {
      return await fn(wrapped);
    } catch (err) {
      await persistPendingWormAuditIfAny(err);
      throw err;
    }
  }

  try {
    return await pgliteInstance!.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE app_tenant_user;");
      await tx.query("SELECT set_config('app.current_school_id', $1, true)", [schoolId]);
      await tx.exec("SELECT set_config('app.system_bypass_rls', 'off', true);");
      const wrapped: SqlClient = {
        async query<R = Record<string, any>>(sql: string, params: any[] = []) {
          const res = await tx.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
      };
      return fn(wrapped);
    });
  } catch (err) {
    await persistPendingWormAuditIfAny(err);
    throw err;
  }
}

/**
 * Chế độ System Context chỉ dùng cho: (1) Danh sách trường đăng nhập SSO ban đầu, (2) Danh mục chuẩn quốc gia M6.1
 */
export async function withSystemBypass<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> {
  await initDatabase();

  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.system_bypass_rls', 'on', true)");
      const wrapped: SqlClient = {
        async query<R = Record<string, any>>(sql: string, params: any[] = []) {
          const res = await client.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const out = await fn(wrapped);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  if (edgeBridgeConfig) {
    const wrapped = createEdgeAutoBatchSqlClient("SYSTEM_BYPASS");
    return fn(wrapped);
  }

  return pgliteInstance!.transaction(async (tx) => {
    await tx.exec("SELECT set_config('app.system_bypass_rls', 'on', true);");
    const wrapped: SqlClient = {
      async query<R = Record<string, any>>(sql: string, params: any[] = []) {
        const res = await tx.query<R>(sql, params);
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
    };
    return fn(wrapped);
  });
}
