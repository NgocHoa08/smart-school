import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { api } from "../api/client";

export interface AuthenticatedSchoolProfile {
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
  auth_provider?: string;
}

export interface VerifiedJwtClaims {
  sub: string;
  email?: string;
  aal?: string;
  session_id?: string;
  exp?: number;
  iss?: string;
  app_metadata?: {
    school_id?: string;
    primary_role?: string;
    username?: string;
    provider?: string;
  };
}

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  schoolId: string;
  role: "STUDENT" | "PARENT";
}

interface AuthContextValue {
  claims: VerifiedJwtClaims | null;
  profile: AuthenticatedSchoolProfile | null;
  vneidVerified: boolean;
  databaseMode: string;
  loading: boolean;
  isPasswordRecovery: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  clearPasswordRecovery: () => void;
  signInWithPassword: (email: string, password: string) => Promise<AuthenticatedSchoolProfile>;
  signUp: (input: SignUpInput) => Promise<{ needsEmailConfirmation: boolean; profile: AuthenticatedSchoolProfile | null }>;
  signInWithMagicLink: (email: string) => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
  refreshProfile: () => Promise<AuthenticatedSchoolProfile | null>;
}

export const ROLE_DEFAULT_ROUTE: Record<string, string> = {
  PRINCIPAL: "/executive",
  VICE_PRINCIPAL: "/executive",
  CLERK_SEAL: "/sis-transcript",
  REGISTRAR: "/sis-transcript",
  HOMEROOM_TEACHER: "/sis-transcript",
  HEAD_OF_DEPT: "/lms-smartclass",
  SUBJECT_TEACHER: "/ai-ews",
  STUDENT: "/lms-smartclass",
  PARENT: "/parent-finance",
  SCHOOL_NURSE: "/parent-finance",
  ACCOUNTANT: "/parent-finance",
  ASSET_MANAGER: "/parent-finance",
  SCHOOL_ADMIN: "/admin-security",
};

function getHomePrefetchSlicesForRole(role?: string | null): string[] {
  switch (role) {
    case "PRINCIPAL":
    case "VICE_PRINCIPAL":
      return ["bi", "sis", "lms", "gb", "tr", "mail"];
    case "HEAD_OF_DEPT":
      return ["sis", "lms", "ex"];
    case "REGISTRAR":
    case "CLERK_SEAL":
    case "HOMEROOM_TEACHER":
      return ["sis", "gb", "tr"];
    case "SUBJECT_TEACHER":
      return ["ai", "ews"];
    case "STUDENT":
      return ["sis", "lms", "ex", "gb"];
    case "PARENT":
      return ["par", "res", "sis", "mail"];
    case "SCHOOL_NURSE":
    case "ACCOUNTANT":
    case "ASSET_MANAGER":
      return ["res", "sis"];
    case "SCHOOL_ADMIN":
      return ["arch", "obx", "ops", "worm", "people", "sis"];
    default:
      return [];
  }
}

export function getHomeRouteForRole(role?: string | null): string {
  if (!role) return "/account";
  return ROLE_DEFAULT_ROUTE[role] || "/account";
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [claims, setClaims] = useState<VerifiedJwtClaims | null>(null);
  const [profile, setProfile] = useState<AuthenticatedSchoolProfile | null>(null);
  const [vneidVerified, setVneidVerified] = useState(false);
  const [databaseMode, setDatabaseMode] = useState("CLOUD_SUPABASE_EDGE_RLS");
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const inflightSyncRef = useRef<Promise<AuthenticatedSchoolProfile | null> | null>(null);
  const syncedTokenKeyRef = useRef<string | null>(null);
  const syncedProfileRef = useRef<AuthenticatedSchoolProfile | null>(null);

  /**
   * Chuẩn bảo mật Supabase 2026:
   * 1. Xác thực chữ ký JWT bất đối xứng ES256 cục bộ bằng WebCrypto + JWKS qua supabase.auth.getClaims()
   * 2. Đồng bộ hồ sơ RBAC/ABAC chuẩn từ máy chủ (/auth/me) — tuyệt đối KHÔNG tin user_metadata!
   */
  const syncVerifiedIdentity = useCallback(async (force = false): Promise<AuthenticatedSchoolProfile | null> => {
    if (!force && inflightSyncRef.current) {
      return inflightSyncRef.current;
    }

    const run = (async (): Promise<AuthenticatedSchoolProfile | null> => {
      try {
        const { data, error } = await supabase.auth.getClaims();
        if (error || !data?.claims?.sub) {
          api.setSession(null, null);
          syncedTokenKeyRef.current = null;
          syncedProfileRef.current = null;
          setClaims(null);
          setProfile(null);
          setVneidVerified(false);
          return null;
        }

        const verifiedClaims = data.claims as unknown as VerifiedJwtClaims;
        setClaims(verifiedClaims);

        const sessionKey = `${verifiedClaims.sub}:${verifiedClaims.session_id || ""}:${verifiedClaims.aal || ""}`;
        if (!force && syncedTokenKeyRef.current === sessionKey && syncedProfileRef.current) {
          return syncedProfileRef.current;
        }

        const me = await api.request<{
          user: AuthenticatedSchoolProfile;
          vneidVerified: boolean;
          databaseMode: string;
        }>("/auth/me");

        api.setSession(null, me.user.school_id);
        syncedTokenKeyRef.current = sessionKey;
        syncedProfileRef.current = me.user;
        setProfile(me.user);
        setVneidVerified(Boolean(me.vneidVerified));
        if (me.databaseMode) setDatabaseMode(me.databaseMode);
        return me.user;
      } catch {
        api.setSession(null, null);
        syncedTokenKeyRef.current = null;
        syncedProfileRef.current = null;
        setClaims(null);
        setProfile(null);
        setVneidVerified(false);
        return null;
      }
    })();

    inflightSyncRef.current = run;
    try {
      return await run;
    } finally {
      if (inflightSyncRef.current === run) {
        inflightSyncRef.current = null;
      }
    }
  }, []);

  const refreshProfile = useCallback(() => syncVerifiedIdentity(true), [syncVerifiedIdentity]);
  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);
  const clearPasswordRecovery = useCallback(() => setIsPasswordRecovery(false), []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      await syncVerifiedIdentity(false);
      if (mounted) setLoading(false);
    })();

    const unsubscribeUnauthorized = api.subscribeUnauthorized(() => {
      api.setSession(null, null);
      api.setLiveSession(null);
      syncedTokenKeyRef.current = null;
      syncedProfileRef.current = null;
      setClaims(null);
      setProfile(null);
      setVneidVerified(false);
      setIsPasswordRecovery(false);
      setSessionNotice("Phiên đăng nhập đã hết hạn hoặc đã được thu hồi. Vui lòng đăng nhập lại.");
      void supabase.auth.signOut({ scope: "local" }).catch(() => null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        api.setSession(null, null);
        api.setLiveSession(null);
        syncedTokenKeyRef.current = null;
        syncedProfileRef.current = null;
        setClaims(null);
        setProfile(null);
        setVneidVerified(false);
        setIsPasswordRecovery(false);
        setLoading(false);
        return;
      }
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
      if (event === "INITIAL_SESSION") {
        return;
      }
      // Tránh gọi bất đồng bộ khóa luồng callback nội bộ của GoTrue; chạy tách vi tác vụ an toàn
      queueMicrotask(() => {
        syncVerifiedIdentity(false).finally(() => {
          if (mounted) setLoading(false);
        });
      });
    });

    return () => {
      mounted = false;
      unsubscribeUnauthorized();
      subscription.unsubscribe();
    };
  }, [syncVerifiedIdentity]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthenticatedSchoolProfile> => {
      setSessionNotice(null);
      setIsPasswordRecovery(false);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        throw new Error(error.message);
      }
      if (data.session) {
        api.setLiveSession(data.session);
        const appMeta = (data.session.user?.app_metadata || {}) as Record<string, any>;
        const prefetchSlices = getHomePrefetchSlicesForRole(appMeta.primary_role);
        if (prefetchSlices.length > 0) {
          // Bắn prefetch dữ liệu trang chủ SONG SONG ngay với /auth/me để vào trang không phải chờ thêm 1 nhịp!
          void api
            .request(`/portals/workspace-bundle?slices=${prefetchSlices.join(",")}`)
            .catch(() => undefined);
        }
      }
      const userProfile = await syncVerifiedIdentity();
      if (!userProfile) {
        throw new Error("Không thể đồng bộ hồ sơ phân quyền trường học sau khi đăng nhập.");
      }
      return userProfile;
    },
    [syncVerifiedIdentity]
  );

  const signUp = useCallback(
    async (input: SignUpInput) => {
      setSessionNotice(null);
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          // Trigger private.handle_new_auth_user() trên Postgres sẽ kiểm duyệt cứng chỉ cho phép STUDENT/PARENT
          // và ghi school_id, primary_role chính thức vào raw_app_meta_data!
          data: {
            full_name: input.fullName.trim(),
            requested_school_id: input.schoolId,
            requested_role: input.role,
          },
        },
      });
      if (error) {
        throw new Error(error.message);
      }
      if (!data.session) {
        return { needsEmailConfirmation: true, profile: null };
      }
      // Làm mới phiên một lần để JWT mới nhận ngay app_metadata được gắn bởi trigger DB
      await supabase.auth.refreshSession().catch(() => null);
      const userProfile = await syncVerifiedIdentity();
      return { needsEmailConfirmation: false, profile: userProfile };
    },
    [syncVerifiedIdentity]
  );

  const signInWithMagicLink = useCallback(async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const resetPasswordForEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!newPassword || newPassword.length < 8) {
      throw new Error("Mật khẩu mới phải có tối thiểu 8 ký tự.");
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(error.message);
    }
    setIsPasswordRecovery(false);
    await supabase.auth.refreshSession().catch(() => null);
    await syncVerifiedIdentity(true);
  }, [syncVerifiedIdentity]);

  const signOut = useCallback(async () => {
    await api.request("/auth/logout", { method: "POST" }).catch(() => null);
    await supabase.auth.signOut({ scope: "local" });
    api.setSession(null, null);
    api.setLiveSession(null);
    syncedTokenKeyRef.current = null;
    syncedProfileRef.current = null;
    setClaims(null);
    setProfile(null);
    setVneidVerified(false);
    setIsPasswordRecovery(false);
  }, []);

  const signOutAllDevices = useCallback(async () => {
    if (profile?.sub) {
      await api.request(`/identity/sessions/${profile.sub}/revoke`, { method: "POST" }).catch(() => null);
    }
    await api.request("/auth/logout", { method: "POST" }).catch(() => null);
    await supabase.auth.signOut({ scope: "global" }).catch(() => supabase.auth.signOut({ scope: "local" }));
    api.setSession(null, null);
    api.setLiveSession(null);
    syncedTokenKeyRef.current = null;
    syncedProfileRef.current = null;
    setClaims(null);
    setProfile(null);
    setVneidVerified(false);
    setIsPasswordRecovery(false);
  }, [profile?.sub]);

  return (
    <AuthContext.Provider
      value={{
        claims,
        profile,
        vneidVerified,
        databaseMode,
        loading,
        isPasswordRecovery,
        sessionNotice,
        clearSessionNotice,
        clearPasswordRecovery,
        signInWithPassword,
        signUp,
        signInWithMagicLink,
        resetPasswordForEmail,
        updatePassword,
        signOut,
        signOutAllDevices,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth phải được sử dụng bên trong <AuthProvider>");
  }
  return ctx;
}
