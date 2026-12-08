import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Briefcase,
  Building2,
  BookOpenCheck,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { getHomeRouteForRole, useAuth } from "../auth/AuthContext";
import { formatRoleName, matchesVietnameseSearch } from "../components/ui/SharedUi";

type AuthMode = "SIGN_IN" | "SIGN_UP" | "MAGIC_LINK" | "RESET_PASSWORD";
type RoleBoardGroupId = "ALL" | "LEADERSHIP_ADMIN" | "TEACHING" | "OPERATIONS" | "STUDENTS" | "PARENTS";

interface RoleBoardConfig {
  id: Exclude<RoleBoardGroupId, "ALL">;
  title: string;
  subtitle: string;
  roles: string[];
  icon: React.ComponentType<{ className?: string }>;
  headerBg: string;
  headerBorder: string;
  titleColor: string;
  countBadge: string;
  pillTabActive: string;
}

const ROLE_BOARD_GROUPS: RoleBoardConfig[] = [
  {
    id: "LEADERSHIP_ADMIN",
    title: "Ban Giám hiệu & Quản trị hệ thống",
    subtitle: "Hiệu trưởng, Phó Hiệu trưởng & Quản trị viên CNTT",
    roles: ["PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN"],
    icon: ShieldCheck,
    headerBg: "bg-gradient-to-r from-[#EEF2FF] to-[#E0F2FE]",
    headerBorder: "border-[#C7D2FE]",
    titleColor: "text-[#3730A3]",
    countBadge: "bg-[#4F46E5] text-white border-[#4338CA]",
    pillTabActive: "bg-[#4F46E5] text-white border-[#4338CA]",
  },
  {
    id: "TEACHING",
    title: "Tổ chuyên môn & Giáo viên giảng dạy",
    subtitle: "Tổ trưởng chuyên môn, Giáo viên chủ nhiệm & Giáo viên bộ môn",
    roles: ["HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"],
    icon: BookOpenCheck,
    headerBg: "bg-gradient-to-r from-[#E0F2FE] to-[#ECFEFF]",
    headerBorder: "border-[#BAE6FD]",
    titleColor: "text-[#0369A1]",
    countBadge: "bg-[#0284C7] text-white border-[#0369A1]",
    pillTabActive: "bg-[#0284C7] text-white border-[#0369A1]",
  },
  {
    id: "OPERATIONS",
    title: "Bộ phận Nghiệp vụ & Vận hành trường",
    subtitle: "Giáo vụ, Văn thư giữ dấu số, Kế toán, Y tế & Thiết bị",
    roles: ["REGISTRAR", "CLERK_SEAL", "ACCOUNTANT", "SCHOOL_NURSE", "ASSET_MANAGER"],
    icon: Briefcase,
    headerBg: "bg-gradient-to-r from-[#FEF3C7] to-[#FFEDD5]",
    headerBorder: "border-[#FDE68A]",
    titleColor: "text-[#92400E]",
    countBadge: "bg-[#D97706] text-white border-[#B45309]",
    pillTabActive: "bg-[#D97706] text-white border-[#B45309]",
  },
  {
    id: "STUDENTS",
    title: "Học sinh",
    subtitle: "Không gian lịch học, làm bài tập, học liệu, kiểm tra & Gia sư AI",
    roles: ["STUDENT"],
    icon: GraduationCap,
    headerBg: "bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5]/60",
    headerBorder: "border-[#A7F3D0]",
    titleColor: "text-[#065F46]",
    countBadge: "bg-[#059669] text-white border-[#047857]",
    pillTabActive: "bg-[#059669] text-white border-[#047857]",
  },
  {
    id: "PARENTS",
    title: "Phụ huynh học sinh",
    subtitle: "Theo dõi kết quả học tập, xin phép nghỉ học, học phí VietQR & đồng thuận dữ liệu",
    roles: ["PARENT"],
    icon: HeartHandshake,
    headerBg: "bg-gradient-to-r from-[#FFF1F2] to-[#FCE7F3]/60",
    headerBorder: "border-[#FECDD3]",
    titleColor: "text-[#9F1239]",
    countBadge: "bg-[#E11D48] text-white border-[#BE123C]",
    pillTabActive: "bg-[#E11D48] text-white border-[#BE123C]",
  },
];

function getRoleBadgePalette(role: string): string {
  switch (role) {
    case "PRINCIPAL":
      return "bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]";
    case "VICE_PRINCIPAL":
      return "bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]";
    case "SCHOOL_ADMIN":
      return "bg-[#FDF4FF] text-[#86198F] border-[#F5D0FE]";
    case "HEAD_OF_DEPT":
      return "bg-[#ECFEFF] text-[#155E75] border-[#A5F3FC]";
    case "HOMEROOM_TEACHER":
      return "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]";
    case "SUBJECT_TEACHER":
      return "bg-[#F0FDFA] text-[#115E59] border-[#99F6E4]";
    case "STUDENT":
      return "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]";
    case "PARENT":
      return "bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]";
    default:
      return "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]";
  }
}

export function LoginPage() {
  const { signInWithPassword, signUp, signInWithMagicLink, resetPasswordForEmail, sessionNotice, clearSessionNotice } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>("SIGN_IN");
  const [email, setEmail] = useState("duc.nm@chuvanan.edu.vn");
  const [password, setPassword] = useState("Demo@2026");
  const [fullName, setFullName] = useState("");
  const [schoolId, setSchoolId] = useState("11111111-1111-4111-8111-111111111111");
  const [citizenRole, setCitizenRole] = useState<"STUDENT" | "PARENT">("STUDENT");

  const [bootstrap, setBootstrap] = useState<any>(() => api.getCachedBootstrapSnapshot());
  const [submitting, setSubmitting] = useState(false);
  const [activeQuickLoginEmail, setActiveQuickLoginEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [demoSchoolFilter, setDemoSchoolFilter] = useState<string>("ALL");
  const [demoGroupFilter, setDemoGroupFilter] = useState<RoleBoardGroupId>("ALL");
  const [demoSearch, setDemoSearch] = useState<string>("");

  const fromPathname = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    api
      .getBootstrapCached()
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
    clearSessionNotice();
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
      } else if (mode === "RESET_PASSWORD") {
        await resetPasswordForEmail(email);
        setInfoMsg("Đã gửi email hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục Spam).");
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
    setActiveQuickLoginEmail(demoEmail);
    try {
      const userProfile = await signInWithPassword(demoEmail, "Demo@2026");
      redirectAfterLogin(userProfile.primary_role);
    } catch (err: any) {
      setErrorMsg(err?.message || "Không thể đăng nhập nhanh tài khoản mẫu");
    } finally {
      setSubmitting(false);
      setActiveQuickLoginEmail(null);
    }
  };

  const filteredDemoUsers = useMemo(() => {
    const all: any[] = bootstrap?.demoUsers || [];
    return all.filter((u) => {
      if (demoSchoolFilter !== "ALL" && u.school_id !== demoSchoolFilter) return false;
      return matchesVietnameseSearch(
        [u.full_name, u.email, u.username, u.school_name, formatRoleName(u.primary_role)],
        demoSearch
      );
    });
  }, [bootstrap?.demoUsers, demoSchoolFilter, demoSearch]);

  const roleBoardsWithUsers = useMemo(() => {
    return ROLE_BOARD_GROUPS.map((group) => {
      const users = filteredDemoUsers
        .filter((u) => group.roles.includes(u.primary_role))
        .sort((a, b) => {
          const rDiff = group.roles.indexOf(a.primary_role) - group.roles.indexOf(b.primary_role);
          if (rDiff !== 0) return rDiff;
          return String(a.full_name || "").localeCompare(String(b.full_name || ""), "vi");
        });
      return { ...group, users };
    });
  }, [filteredDemoUsers]);

  const visibleBoards = useMemo(() => {
    return roleBoardsWithUsers.filter(
      (b) => b.users.length > 0 && (demoGroupFilter === "ALL" || b.id === demoGroupFilter)
    );
  }, [roleBoardsWithUsers, demoGroupFilter]);

  return (
    <div className="min-h-screen bg-[#F4F9FF] flex flex-col text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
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

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-4 lg:sticky lg:top-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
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
                className={`py-3 px-2 border-b cursor-pointer transition-colors ${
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
            {sessionNotice && (
              <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
                {sessionNotice}
              </div>
            )}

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

            {mode !== "MAGIC_LINK" && mode !== "RESET_PASSWORD" && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">Mật khẩu</label>
                  {mode === "SIGN_IN" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("RESET_PASSWORD");
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs font-medium text-[#0284C7] hover:underline cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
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

            {mode === "RESET_PASSWORD" && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                Nhập địa chỉ email tài khoản để nhận liên kết khôi phục mật khẩu an toàn qua Supabase Auth (PKCE).
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {mode === "SIGN_IN" && <KeyRound className="w-4 h-4" />}
              {mode === "SIGN_UP" && <UserPlus className="w-4 h-4" />}
              {(mode === "MAGIC_LINK" || mode === "RESET_PASSWORD") && <Sparkles className="w-4 h-4" />}
              {submitting
                ? "Đang xử lý..."
                : mode === "SIGN_IN"
                  ? "Đăng nhập"
                  : mode === "SIGN_UP"
                    ? "Đăng ký tài khoản"
                    : mode === "RESET_PASSWORD"
                      ? "Gửi email đặt lại mật khẩu"
                      : "Gửi liên kết qua Email"}
            </button>

            {mode === "RESET_PASSWORD" && (
              <button
                type="button"
                onClick={() => {
                  setMode("SIGN_IN");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                Quay lại đăng nhập bằng mật khẩu
              </button>
            )}
          </form>
        </section>

        <section className="lg:col-span-8 space-y-4">
          {/* Thanh tiêu đề & bộ lọc chọn trường / tìm kiếm / lọc nhanh theo nhóm chức vụ */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0284C7]" />
                  Trải nghiệm nhanh theo từng nhóm chức vụ nhà trường
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Tài khoản mẫu đã được chia riêng thành từng bảng theo chức vụ để bạn bấm chọn và đăng nhập ngay.
                </p>
              </div>

              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={demoSearch}
                  onChange={(e) => setDemoSearch(e.target.value)}
                  placeholder="Tìm họ tên, chức vụ, email..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50/70 focus:bg-white"
                />
              </div>
            </div>

            {/* Lọc theo Trường học */}
            {(bootstrap?.schools || []).length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-500 mr-1">Trường:</span>
                <button
                  type="button"
                  onClick={() => setDemoSchoolFilter("ALL")}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    demoSchoolFilter === "ALL"
                      ? "bg-[#0284C7] text-white border-[#0369A1]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-[#F0F9FF]"
                  }`}
                >
                  Tất cả trường ({(bootstrap?.demoUsers || []).length})
                </button>
                {(bootstrap?.schools || []).map((s: any) => {
                  const countInSchool = (bootstrap?.demoUsers || []).filter(
                    (u: any) => u.school_id === s.school_id
                  ).length;
                  const active = demoSchoolFilter === s.school_id;
                  return (
                    <button
                      key={s.school_id}
                      type="button"
                      onClick={() => setDemoSchoolFilter(s.school_id)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#0284C7] text-white border-[#0369A1]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-[#F0F9FF]"
                      }`}
                    >
                      {s.school_name} ({countInSchool})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Các phím chọn nhanh từng bảng chức vụ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDemoGroupFilter("ALL")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                  demoGroupFilter === "ALL"
                    ? "bg-slate-800 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Tất cả chức vụ ({filteredDemoUsers.length})
              </button>

              {roleBoardsWithUsers.map((b) => {
                const Icon = b.icon;
                const active = demoGroupFilter === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setDemoGroupFilter(b.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      active ? b.pillTabActive : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {b.title.split("&")[0].trim()} ({b.users.length})
                  </button>
                );
              })}
            </div>
          </div>

          {/* CÁC BẢNG ĐỘC LẬP TÁCH RIÊNG THEO TỪNG NHÓM CHỨC VỤ */}
          {visibleBoards.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Không tìm thấy tài khoản nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBoards.map((board) => {
                const Icon = board.icon;
                return (
                  <div
                    key={board.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden ths-page-enter"
                  >
                    <div
                      className={`px-4 py-3 border-b ${board.headerBorder} ${board.headerBg} flex flex-wrap items-center justify-between gap-2`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-white/90 border border-white flex items-center justify-center shadow-2xs">
                          <Icon className={`w-4 h-4 ${board.titleColor}`} />
                        </span>
                        <div>
                          <h3 className={`text-sm font-bold ${board.titleColor}`}>{board.title}</h3>
                          <p className="text-[11px] text-slate-600">{board.subtitle}</p>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${board.countBadge}`}
                      >
                        {board.users.length} tài khoản
                      </span>
                    </div>

                    <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto">
                      {board.users.map((u: any) => {
                        const isPickingThis = activeQuickLoginEmail === u.email;
                        return (
                          <button
                            key={u.user_id}
                            type="button"
                            data-card-btn="true"
                            disabled={submitting}
                            onClick={() => handleQuickDemoLogin(u.email)}
                            className={`text-left p-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-70 ${
                              isPickingThis
                                ? "border-[#2584DB] bg-[#E0F2FE]/80 shadow-xs"
                                : "border-slate-200 bg-white hover:border-[#2584DB] hover:bg-[#F0F9FF]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${getRoleBadgePalette(
                                  u.primary_role
                                )}`}
                              >
                                {formatRoleName(u.primary_role)}
                              </span>
                              {isPickingThis ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0369A1]">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  Đang vào...
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-slate-500 truncate" title={u.school_name}>
                                  {u.school_name}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-bold text-slate-900 mt-1.5 truncate" title={u.full_name}>
                              {u.full_name}
                            </div>
                            <div className="text-xs text-slate-500 font-mono truncate mt-0.5">{u.email}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
