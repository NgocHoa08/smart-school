import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export class ApiClient {
  private fallbackToken: string | null = null;
  private schoolId: string | null = null;
  private liveSession: Session | null = null;
  private sessionInitPromise: Promise<Session | null> | null = null;
  private inflightGetRequests = new Map<string, Promise<any>>();

  constructor() {
    supabase.auth.onAuthStateChange((_event, session) => {
      this.liveSession = session;
    });
  }

  setSession(token: string | null, schoolId: string | null) {
    this.fallbackToken = token;
    this.schoolId = schoolId;
  }

  private async resolveActiveSession(): Promise<Session | null> {
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.liveSession?.access_token && (!this.liveSession.expires_at || this.liveSession.expires_at > nowSec + 30)) {
      return this.liveSession;
    }
    if (!this.sessionInitPromise) {
      this.sessionInitPromise = supabase.auth
        .getSession()
        .then(({ data }) => {
          this.liveSession = data.session;
          return data.session;
        })
        .finally(() => {
          this.sessionInitPromise = null;
        });
    }
    return this.sessionInitPromise;
  }

  async request<T = any>(path: string, options: RequestInit = {}, overrideSchoolHeader?: string): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    const isPublicEndpoint = path.startsWith("/public/") || path === "/health" || path === "/auth/login";
    const session = isPublicEndpoint ? this.liveSession : await this.resolveActiveSession();

    const activeToken = session?.access_token || this.fallbackToken;
    if (activeToken) {
      headers["Authorization"] = `Bearer ${activeToken}`;
    }

    // Chỉ lấy school_id từ app_metadata (do máy chủ kiểm soát) hoặc context đã xác thực — tuyệt đối không đọc user_metadata!
    const appMetaSchoolId = (session?.user?.app_metadata as Record<string, any> | undefined)?.school_id as
      | string
      | undefined;
    const effectiveSchoolId = overrideSchoolHeader || this.schoolId || appMetaSchoolId;
    if (effectiveSchoolId) {
      headers["X-School-Id"] = effectiveSchoolId;
    }

    const method = (options.method || "GET").toUpperCase();
    const dedupeKey =
      method === "GET" ? `${activeToken ? activeToken.slice(-24) : "anon"}:${effectiveSchoolId || ""}:${path}` : null;

    if (dedupeKey) {
      const existing = this.inflightGetRequests.get(dedupeKey);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const executeFetch = (async (): Promise<T> => {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ? `${data.error}${data.message ? ` — ${data.message}` : ""}` : data.message || `HTTP ${res.status}`
        );
      }
      return data as T;
    })();

    if (dedupeKey) {
      this.inflightGetRequests.set(dedupeKey, executeFetch);
      executeFetch.finally(() => {
        this.inflightGetRequests.delete(dedupeKey);
      }).catch(() => undefined);
    }

    return executeFetch;
  }
}

export const api = new ApiClient();
export { supabase as supabaseBrowserClient };
