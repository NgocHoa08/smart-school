import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Building2, KeyRound, Lock, Mail, ShieldCheck, UserPlus, Sparkles } from "lucide-react";
import { api } from "../api/client";
import { getHomeRouteForRole, useAuth } from "../auth/AuthContext";
import { formatRoleName } from "../components/ui/SharedUi";

type AuthMode = "SIGN_IN" | "SIGN_UP" | "MAGIC_LINK";

export function LoginPage() {
  const { signInWithPassword, signUp, signInWithMagicLink } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>("SIGN_IN");
  const [email, setEmail] = useState("duc.nm@chuvanan.edu.vn");
  const [password, setPassword] = useState("Demo@2026");
  const [fullName, setFullName] = useState("");
  const [schoolId, setSchoolId] = useState("11111111-1111-4111-8111-111111111111");
  const [citizenRole, setCitizenRole] = useState<"STUDENT" | "PARENT">("STUDENT");

  const [bootstrap, setBootstrap] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const fromPathname = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    api
      .request("/public/bootstrap")
      .then((res) => {
        setBootstrap(res);
        if (res.schools?.[0]?.school_id) {
          setSchoolId(res.schools[0].school_id);
        }
      })
      .catch(() => null);
  }, []);

  const redirectAfterLogin = (role: string) => {
    const dest = fromPathname && fromPathname !== "/login" ? fromPathname : getHomeRouteForRole(role);
    navigate(dest, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === "SIGN_IN") {
        const userProfile = await signInWithPassword(email, password);
        redirectAfterLogin(userProfile.primary_role);
      } else if (mode === "SIGN_UP") {
        const res = await signUp({
          email,
          password,
          fullName,
          schoolId,
          role: citizenRole,
        });
        if (res.needsEmailConfirmation) {
          setInfoMsg("Đã tạo tài khoản. Vui lòng mở email xác nhận trước khi đăng nhập.");
          setMode("SIGN_IN");
        } else if (res.profile) {
          redirectAfterLogin(res.profile.primary_role);
        }
      } else {
        await signInWithMagicLink(email);
        setInfoMsg("Đã gửi liên kết đăng nhập tới hộp thư email của bạn.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Không thể đăng nhập. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setEmail(demoEmail);
    setPassword("Demo@2026");
    setMode("SIGN_IN");
    setSubmitting(true);
    try {
      const userProfile = await signInWithPassword(demoEmail, "Demo@2026");
      redirectAfterLogin(userProfile.primary_role);
    } catch (err: any) {
      setErrorMsg(err?.message || "Không thể đăng nhập nhanh tài khoản mẫu");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F9FF] flex flex-col text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#3898EC] text-white flex items-center justify-center font-bold text-sm">
              THS
            </div>
            <div>
              <div className="font-semibold text-sm sm:text-base text-slate-900">
                Trường học số &amp; Lớp học thông minh
              </div>
              <div className="text-xs text-slate-500">
                Cổng đăng nhập một cửa dành cho Nhà trường, Học sinh &amp; Phụ huynh
              </div>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD] text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            Bảo mật Supabase Auth
          </span>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs font-medium">
            {[
              { id: "SIGN_IN", label: "Đăng nhập" },
              { id: "SIGN_UP", label: "Đăng ký" },
              { id: "MAGIC_LINK", label: "Không mật khẩu" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  const nextMode = tab.id as AuthMode;
                  setMode(nextMode);
                  setErrorMsg(null);
                  setInfoMsg(null);
                  if (nextMode === "SIGN_UP" && email === "duc.nm@chuvanan.edu.vn") {
                    setEmail("");
                  } else if (nextMode === "SIGN_IN" && !email.trim()) {
                    setEmail("duc.nm@chuvanan.edu.vn");
                  }
                }}
                className={`py-3 px-2 border-b-2 cursor-pointer transition-colors ${
                  mode === tab.id
                    ? "border-[#3898EC] text-[#0284C7] bg-white font-semibold"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {fromPathname && fromPathname !== "/login" && (
              <div className="p-3 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-xs text-[#0284C7]">
                Đăng nhập để mở trang bạn vừa yêu cầu (<span className="font-mono">{fromPathname}</span>).
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="p-3 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-xs text-[#0284C7]">
                {infoMsg}
              </div>
            )}

            {mode === "SIGN_UP" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Minh Khôi"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Trường học</label>
                    <select
                      value={schoolId}
                      onChange={(e) => setSchoolId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {(bootstrap?.schools || []).map((s: any) => (
                        <option key={s.school_id} value={s.school_id}>
                          {s.school_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Vai trò đăng ký</label>
                    <select
                      value={citizenRole}
                      onChange={(e) => setCitizenRole(e.target.value as "STUDENT" | "PARENT")}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="STUDENT">Học sinh</option>
                      <option value="PARENT">Phụ huynh</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Địa chỉ Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="duc.nm@chuvanan.edu.vn"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>

            {mode !== "MAGIC_LINK" && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {mode === "SIGN_IN" && <KeyRound className="w-4 h-4" />}
              {mode === "SIGN_UP" && <UserPlus className="w-4 h-4" />}
              {mode === "MAGIC_LINK" && <Sparkles className="w-4 h-4" />}
              {submitting
                ? "Đang xử lý..."
                : mode === "SIGN_IN"
                  ? "Đăng nhập"
                  : mode === "SIGN_UP"
                    ? "Đăng ký tài khoản"
                    : "Gửi liên kết qua Email"}
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0284C7]" />
              Trải nghiệm nhanh theo từng vai trò nhà trường
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Chọn một tài khoản mẫu bên dưới để đăng nhập nhanh và mở ngay không gian làm việc theo đúng vai trò.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
            {(bootstrap?.demoUsers || []).map((u: any) => (
              <button
                key={u.user_id}
                type="button"
                data-card-btn="true"
                disabled={submitting}
                onClick={() => handleQuickDemoLogin(u.email)}
                className="text-left p-3 rounded-lg border-2 border-slate-200 hover:border-[#2584DB] hover:bg-[#E0F2FE]/60 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded">
                    {formatRoleName(u.primary_role)}
                  </span>
                  <span className="text-xs text-slate-500 truncate">{u.school_name}</span>
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1.5 truncate">{u.full_name}</div>
                <div className="text-xs text-slate-500 font-mono truncate mt-0.5">{u.email}</div>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
