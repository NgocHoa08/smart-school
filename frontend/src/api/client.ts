import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";
const BOOTSTRAP_STORAGE_KEY = "ths_bootstrap_cache_v1";
const BOOTSTRAP_TTL_MS = 5 * 60 * 1000;

export class ApiClient {
  private fallbackToken: string | null = null;
  private schoolId: string | null = null;
  private liveSession: Session | null = null;
  private sessionInitPromise: Promise<Session | null> | null = null;
  private inflightGetRequests = new Map<string, Promise<any>>();
  private recentBundleCache = new Map<string, { data: any; expiresAt: number }>();
  private bootstrapCache: { data: any; expiresAt: number } | null = null;
  private pendingCount = 0;
  private pendingListeners = new Set<(count: number) => void>();
  private unauthorizedListeners = new Set<(reason: string) => void>();

  constructor() {
    supabase.auth.onAuthStateChange((_event, session) => {
      const prevUserId = this.liveSession?.user?.id;
      const nextUserId = session?.user?.id;
      if (prevUserId && nextUserId && prevUserId !== nextUserId) {
        this.recentBundleCache.clear();
      }
      this.liveSession = session;
    });
    try {
      const raw = sessionStorage.getItem(BOOTSTRAP_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data && parsed?.expiresAt > Date.now()) {
          this.bootstrapCache = parsed;
        }
      }
    } catch {
      // ignore storage access issues
    }
  }

  private emitPending(delta: number) {
    this.pendingCount = Math.max(0, this.pendingCount + delta);
    for (const listener of this.pendingListeners) {
      listener(this.pendingCount);
    }
  }

  subscribePending(listener: (count: number) => void): () => void {
    this.pendingListeners.add(listener);
    listener(this.pendingCount);
    return () => {
      this.pendingListeners.delete(listener);
    };
  }

  subscribeUnauthorized(listener: (reason: string) => void): () => void {
    this.unauthorizedListeners.add(listener);
    return () => {
      this.unauthorizedListeners.delete(listener);
    };
  }

  private emitUnauthorized(reason: string) {
    for (const listener of this.unauthorizedListeners) {
      listener(reason);
    }
  }

  setLiveSession(session: Session | null) {
    const prevUserId = this.liveSession?.user?.id;
    const nextUserId = session?.user?.id;
    if (prevUserId !== nextUserId) {
      this.recentBundleCache.clear();
    }
    this.liveSession = session;
    const appMetaSchoolId = (session?.user?.app_metadata as Record<string, any> | undefined)?.school_id as
      | string
      | undefined;
    if (appMetaSchoolId) {
      this.schoolId = appMetaSchoolId;
    }
  }

  setSession(token: string | null, schoolId: string | null) {
    this.fallbackToken = token;
    this.schoolId = schoolId;
    if (!token && !schoolId) {
      this.recentBundleCache.clear();
    }
  }

  getCachedBootstrapSnapshot(): any | null {
    return this.bootstrapCache?.data || null;
  }

  async getBootstrapCached(force = false): Promise<any> {
    if (!force && this.bootstrapCache && this.bootstrapCache.expiresAt > Date.now()) {
      return this.bootstrapCache.data;
    }
    const data = await this.request("/public/bootstrap");
    const entry = { data, expiresAt: Date.now() + BOOTSTRAP_TTL_MS };
    this.bootstrapCache = entry;
    try {
      sessionStorage.setItem(BOOTSTRAP_STORAGE_KEY, JSON.stringify(entry));
    } catch {
      // ignore quota errors
    }
    return data;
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
    const isWrite = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
    if (isWrite) {
      this.recentBundleCache.clear();
    }

    const dedupeKey =
      method === "GET" ? `${activeToken ? activeToken.slice(-24) : "anon"}:${effectiveSchoolId || ""}:${path}` : null;

    const isBundleGet = method === "GET" && path.startsWith("/portals/workspace-bundle");
    if (dedupeKey && isBundleGet) {
      const cached = this.recentBundleCache.get(dedupeKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data as T;
      }
    }

    if (dedupeKey) {
      const existing = this.inflightGetRequests.get(dedupeKey);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const trackPending = !path.startsWith("/public/bootstrap");
    if (trackPending) this.emitPending(1);

    const executeFetch = (async (): Promise<T> => {
      try {
        const res = await fetch(`${API_BASE}${path}`, {
          ...options,
          headers,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMessage = data.error
            ? `${data.error}${data.message ? ` — ${data.message}` : ""}`
            : data.message || `HTTP ${res.status}`;
          if (res.status === 401 && !isPublicEndpoint && path !== "/auth/me" && path !== "/auth/logout") {
            this.recentBundleCache.clear();
            this.emitUnauthorized(errMessage);
          }
          throw new Error(errMessage);
        }
        if (dedupeKey && isBundleGet) {
          this.recentBundleCache.set(dedupeKey, { data, expiresAt: Date.now() + 8_000 });
        }
        return data as T;
      } finally {
        if (trackPending) this.emitPending(-1);
      }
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
