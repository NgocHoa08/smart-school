import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { EmailOtpType } from "@supabase/supabase-js";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getHomeRouteForRole, useAuth } from "../auth/AuthContext";

function sanitizeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("://")) {
    return null;
  }
  return trimmed;
}

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const [status, setStatus] = useState<"PROCESSING" | "SUCCESS" | "ERROR">("PROCESSING");
  const [message, setMessage] = useState("Đang xác thực mã PKCE và thiết lập phiên Supabase Auth...");
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const runCallback = async () => {
      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const urlError =
          searchParams.get("error_description") ||
          searchParams.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error");
        if (urlError) {
          throw new Error(decodeURIComponent(urlError.replace(/\+/g, " ")));
        }

        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const type = searchParams.get("type") as EmailOtpType | null;
        const safeNext = sanitizeNextPath(searchParams.get("next"));

        if (tokenHash && type) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) {
            throw new Error(error.message);
          }
        } else if (code) {
          // Với detectSessionInUrl: true, supabase-js có thể đã tự đổi PKCE code; chỉ gọi exchange nếu chưa có phiên
          const existing = await supabase.auth.getSession();
          if (!existing.data.session) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) {
              throw new Error(error.message);
            }
          }
        }

        const isRecoveryFlow = type === "recovery" || safeNext === "/reset-password";
        if (isRecoveryFlow) {
          setStatus("SUCCESS");
          setMessage("Xác thực liên kết khôi phục thành công. Đang chuyển tới trang đặt mật khẩu mới...");
          navigate("/reset-password", { replace: true });
          return;
        }

        const verifiedProfile = await refreshProfile();
        if (!verifiedProfile) {
          throw new Error("Không tìm thấy phiên đăng nhập hợp lệ hoặc liên kết xác thực đã hết hạn.");
        }

        setStatus("SUCCESS");
        setMessage("Đăng nhập Supabase Auth thành công! Đang mở không gian làm việc của bạn...");
        const target =
          safeNext && safeNext !== "/login" && safeNext !== "/auth/callback"
            ? safeNext
            : getHomeRouteForRole(verifiedProfile.primary_role);
        navigate(target, { replace: true });
      } catch (err: any) {
        setStatus("ERROR");
        setMessage(err?.message || "Liên kết xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.");
      }
    };

    void runCallback();
  }, [navigate, refreshProfile, searchParams]);

  return (
    <div className="min-h-screen bg-[#F4F9FF] flex items-center justify-center p-6 text-slate-900">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#EEF7FF] border-b border-[#BAE6FD] flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#0284C7] shrink-0" />
          <div>
            <div className="text-sm font-bold text-slate-900">Xác thực Supabase Auth (PKCE)</div>
            <div className="text-xs text-slate-500">Cổng trường học số &amp; Lớp học thông minh</div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {status === "PROCESSING" && (
            <div className="flex items-start gap-3">
              <Loader2 className="w-5 h-5 text-[#2584DB] animate-spin shrink-0 mt-0.5" />
              <div className="text-sm text-slate-700">{message}</div>
            </div>
          )}

          {status === "SUCCESS" && (
            <div className="flex items-start gap-3 text-[#065F46]">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm font-medium">{message}</div>
            </div>
          )}

          {status === "ERROR" && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-[#B91C1C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">{message}</div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/login", { replace: true })}
                className="w-full py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                Quay lại trang đăng nhập
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
