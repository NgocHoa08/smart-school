import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, KeyRound, Loader2, Lock, ShieldCheck } from "lucide-react";
import { getHomeRouteForRole, useAuth } from "../auth/AuthContext";

export function ResetPasswordPage() {
  const { claims, profile, loading, isPasswordRecovery, updatePassword, clearPasswordRecovery } = useAuth();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg("Mật khẩu mới cần có tối thiểu 8 ký tự để đảm bảo an toàn.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Mật khẩu xác nhận không khớp. Vui lòng nhập lại.");
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      setSuccessMsg("Đã cập nhật mật khẩu thành công!");
      setTimeout(() => {
        navigate(profile ? getHomeRouteForRole(profile.primary_role) : "/login", { replace: true });
      }, 900);
    } catch (err: any) {
      setErrorMsg(err?.message || "Không thể cập nhật mật khẩu. Liên kết có thể đã hết hạn.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F9FF] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 flex items-center gap-3 text-slate-700">
          <Loader2 className="w-5 h-5 text-[#2584DB] animate-spin shrink-0" />
          <div className="text-sm font-medium">Đang kiểm tra phiên khôi phục mật khẩu...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F9FF] flex items-center justify-center p-6 text-slate-900">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#EEF7FF] border-b border-[#BAE6FD] flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#0284C7] shrink-0" />
          <div>
            <h1 className="text-sm font-bold text-slate-900">
              {isPasswordRecovery ? "Đặt lại mật khẩu mới" : "Cập nhật mật khẩu tài khoản"}
            </h1>
            <p className="text-xs text-slate-500">
              {profile?.email || claims?.email || "Xác thực qua Supabase Auth"}
            </p>
          </div>
        </div>

        <div className="p-6">
          {!claims && !isPasswordRecovery ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
                Phiên khôi phục mật khẩu chưa được kích hoạt hoặc liên kết email đã hết hạn. Vui lòng yêu cầu gửi lại
                liên kết đặt lại mật khẩu từ trang đăng nhập.
              </div>
              <button
                type="button"
                onClick={() => navigate("/login", { replace: true })}
                className="w-full py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                Quay về trang đăng nhập
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu mới (tối thiểu 8 ký tự)</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Xác nhận mật khẩu mới</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  {submitting ? "Đang cập nhật..." : "Lưu mật khẩu mới"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPasswordRecovery();
                    navigate(profile ? getHomeRouteForRole(profile.primary_role) : "/login", { replace: true });
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer transition-colors"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
