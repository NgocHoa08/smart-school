import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "postgres";

const dbUrl = Deno.env.get("SUPABASE_DB_URL");
if (!dbUrl) {
  throw new Error("Missing built-in SUPABASE_DB_URL in Edge Runtime");
}

// Disable prepared statements for compatibility with Supavisor Transaction Pooler (port 6543)
const sql = postgres(dbUrl, {
  prepare: false,
  max: 10,
  idle_timeout: 20,
});

let cachedHmacSecret: string | null = null;

async function getBridgeHmacSecret(): Promise<string> {
  if (cachedHmacSecret) return cachedHmacSecret;
  const rows = await sql.unsafe<{ secret_value: string }[]>(
    "SELECT secret_value FROM private.bridge_secrets WHERE key_name = 'BACKEND_HMAC_V4' LIMIT 1"
  );
  if (!rows[0]?.secret_value) {
    throw new Error("Bridge HMAC secret BACKEND_HMAC_V4 is not configured in private.bridge_secrets");
  }
  cachedHmacSecret = rows[0].secret_value;
  return cachedHmacSecret;
}

async function computeHmacHex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(payload));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const timestampHeader = req.headers.get("x-bridge-timestamp") ?? "";
    const signatureHeader = (req.headers.get("x-bridge-signature") ?? "").toLowerCase();
    const tsNum = Number(timestampHeader);
    if (!timestampHeader || !Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
      return Response.json({ error: "BRIDGE_AUTH_EXPIRED_OR_MISSING_TIMESTAMP" }, { status: 401 });
    }

    const rawBody = await req.text();
    const secret = await getBridgeHmacSecret();
    const expectedSig = await computeHmacHex(secret, `${timestampHeader}.${rawBody}`);

    if (!timingSafeEqualHex(signatureHeader, expectedSig)) {
      return Response.json({ error: "BRIDGE_AUTH_INVALID_HMAC_SIGNATURE" }, { status: 401 });
    }

    const body = JSON.parse(rawBody) as {
      action?: "PING" | "QUERY";
      mode?: "TENANT_RLS" | "SYSTEM_BYPASS";
      schoolId?: string;
      sql?: string;
      params?: unknown[];
    };

    if (body.action === "PING") {
      const check = await sql.unsafe<{ c: number }[]>("SELECT count(*)::int AS c FROM public.schools");
      return Response.json({
        ok: true,
        mode: "CLOUD_SUPABASE_EDGE_RLS",
        schoolsCount: check[0]?.c ?? 0,
      });
    }

    const queryText = body.sql?.trim();
    if (!queryText) {
      return Response.json({ error: "Missing SQL statement" }, { status: 400 });
    }

    const safeParams = Array.isArray(body.params) ? body.params : [];

    const result = await sql.begin(async (tx) => {
      if (body.mode === "SYSTEM_BYPASS") {
        await tx.unsafe("SELECT set_config('app.system_bypass_rls', 'on', true)");
      } else {
        if (!body.schoolId || typeof body.schoolId !== "string") {
          throw new Error("TENANT_RLS_MISSING_SCHOOL_ID");
        }
        await tx.unsafe("SET LOCAL ROLE app_tenant_user");
        await tx.unsafe("SELECT set_config('app.current_school_id', $1, true)", [body.schoolId]);
        await tx.unsafe("SELECT set_config('app.system_bypass_rls', 'off', true)");
      }

      const rows = await tx.unsafe(queryText, safeParams as any[]);
      const plainRows = Array.from(rows);
      const rowCount = typeof (rows as any).count === "number" ? (rows as any).count : plainRows.length;
      return { rows: plainRows, rowCount };
    });

    const jsonText = JSON.stringify(result, (_k, val) => (typeof val === "bigint" ? Number(val) : val));
    return new Response(jsonText, {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  } catch (err: any) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      {
        error: message,
        code: err?.code ?? null,
      },
      { status: 400 }
    );
  }
});
