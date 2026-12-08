import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpenCheck,
  Bot,
  Building2,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ShieldCheck,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api } from "./api/client";
import { getHomeRouteForRole, useAuth } from "./auth/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { AccountSecurityPage } from "./pages/AccountSecurityPage";
import { ExecutivePortalPanel, SisGradebookTranscriptPanel } from "./components/ExecutiveAndSisView";
import { EducationSmartClassroomPanel, GovernedAiAndEarlyWarningPanel } from "./components/EducationAndAiView";
import { AdminArchitectureAndSecurityPanel, ParentFinanceHealthPanel } from "./components/ParentAndAdminSecurityView";
import { GmailFeedbackPortalPanel } from "./components/GmailFeedbackView";
import { formatRoleName } from "./components/ui/SharedUi";

interface PortalRouteDef {
  path: string;
  title: string;
  subtitle: string;
  group: "ACADEMIC" | "COMMUNITY_OPS";
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: string[];
}

const PORTAL_ROUTES: PortalRouteDef[] = [
  {
    path: "/executive",
    title: "Điều hành nhà trường",
    subtitle: "Chỉ số CĐS, giáo viên, học sinh & phê duyệt",
    group: "ACADEMIC",
    icon: LayoutDashboard,
    allowedRoles: ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"],
  },
  {
    path: "/sis-transcript",
    title: "Học vụ & Học bạ số",
    subtitle: "Hồ sơ gốc, thời khóa biểu, sổ điểm & ký số",
    group: "ACADEMIC",
    icon: GraduationCap,
    allowedRoles: [
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "REGISTRAR",
      "CLERK_SEAL",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "HEAD_OF_DEPT",
    ],
  },
  {
    path: "/lms-smartclass",
    title: "Dạy học & Khảo thí",
    subtitle: "Lịch học, bài tập, học liệu, bài thi & điểm danh",
    group: "ACADEMIC",
    icon: BookOpenCheck,
    allowedRoles: ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER", "STUDENT"],
  },
  {
    path: "/ai-ews",
    title: "Trợ lý AI & Cảnh báo",
    subtitle: "Soạn giảng & dự báo học tập",
    group: "ACADEMIC",
    icon: Bot,
    allowedRoles: ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER", "STUDENT"],
  },
  {
    path: "/parent-finance",
    title: "Đơn từ, Thu phí & Y tế",
    subtitle: "Xin phép, VietQR & sức khỏe",
    group: "COMMUNITY_OPS",
    icon: HeartHandshake,
    allowedRoles: [
      "PARENT",
      "SCHOOL_NURSE",
      "ACCOUNTANT",
      "ASSET_MANAGER",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HOMEROOM_TEACHER",
      "REGISTRAR",
    ],
  },
  {
    path: "/mail-feedback",
    title: "Cài đặt Gmail & Phản ánh",
    subtitle: "Setup Gmail tiếp nhận & trả lời PH, HS",
    group: "COMMUNITY_OPS",
    icon: Mail,
    allowedRoles: [
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HEAD_OF_DEPT",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "REGISTRAR",
      "STUDENT",
      "PARENT",
    ],
  },
  {
    path: "/admin-security",
    title: "Quản trị & An toàn số",
    subtitle: "Cô lập dữ liệu, đồng bộ & kiểm toán",
    group: "COMMUNITY_OPS",
    icon: ShieldCheck,
    allowedRoles: ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"],
  },
];

function getRoleSpecificNavCopy(path: string, role?: string, fallbackTitle = "", fallbackSub = "") {
  if (path === "/sis-transcript" && role === "CLERK_SEAL") {
    return { title: "Đóng dấu Học bạ số", subtitle: "Kiểm tra chữ ký & đóng dấu trường" };
  }
  if (path === "/lms-smartclass" && role === "STUDENT") {
    return { title: "Lịch học & Bài tập", subtitle: "Thời khóa biểu, bài tập, bài giảng & điểm số" };
  }
  if (path === "/ai-ews" && role === "STUDENT") {
    return { title: "Gia sư AI & Thực hành", subtitle: "Hỏi bài gợi mở & rèn kỹ năng AI" };
  }
  if (path === "/parent-finance") {
    if (role === "PARENT") {
      return { title: "Cổng Phụ huynh", subtitle: "Lịch học con, xin phép, học phí & sức khỏe" };
    }
    if (role === "SCHOOL_NURSE") {
      return { title: "Y tế học đường", subtitle: "Hồ sơ sức khỏe, bán trú & bệnh án" };
    }
    if (role === "ACCOUNTANT") {
      return { title: "Tài chính & Học phí", subtitle: "Khoản thu VietQR & hóa đơn điện tử" };
    }
    if (role === "ASSET_MANAGER") {
      return { title: "Quản lý Thiết bị", subtitle: "Thiết bị lớp học & bảo trì QR" };
    }
    if (role === "HOMEROOM_TEACHER" || role === "REGISTRAR") {
      return { title: "Phối hợp Phụ huynh", subtitle: "Duyệt đơn phép, lưu ý y tế & thiết bị" };
    }
  }
  if (path === "/mail-feedback") {
    if (role === "STUDENT") {
      return { title: "Gửi phản ánh qua Mail", subtitle: "Chọn Hiệu trưởng, GV & nhận mail" };
    }
    if (role === "PARENT") {
      return { title: "Gửi Mail & Phản ánh", subtitle: "Chọn Hiệu trưởng, GV & nhận phản hồi" };
    }
    return { title: "Cài đặt Gmail & Phản ánh", subtitle: "Setup Gmail & gửi phản hồi về Mail" };
  }
  return { title: fallbackTitle, subtitle: fallbackSub };
}

function AuthenticatedWorkspaceShell() {
  const { profile, databaseMode, signInWithPassword, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [bootstrap, setBootstrap] = useState<any>(null);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [biData, setBiData] = useState<any>(null);
  const [sisData, setSisData] = useState<any>(null);
  const [gradebookData, setGradebookData] = useState<any>(null);
  const [transcripts, setTranscripts] = useState<any[]>([]);
  const [lmsData, setLmsData] = useState<any>(null);
  const [examSmartData, setExamSmartData] = useState<any>(null);
  const [aiLogs, setAiLogs] = useState<any[]>([]);
  const [ewsAlerts, setEwsAlerts] = useState<any[]>([]);
  const [parentData, setParentData] = useState<any>(null);
  const [resourceData, setResourceData] = useState<any>(null);
  const [mailFeedbackData, setMailFeedbackData] = useState<any>(null);
  const [archData, setArchData] = useState<any>(null);
  const [outboxData, setOutboxData] = useState<any>(null);
  const [wormData, setWormData] = useState<any>(null);
  const [opsInfraData, setOpsInfraData] = useState<any>(null);

  const notify = useCallback((text: string, isError = false) => {
    setBanner({ text, isError });
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const refreshRouteData = useCallback(
    async (targetPathname?: string) => {
      if (!profile) return;
      const role = profile.primary_role;
      const activePath = targetPathname || pathnameRef.current;

      const canViewBi = ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(role);
      const canViewSis = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
        "STUDENT",
      ].includes(role);
      const canViewGradebook = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
        "STUDENT",
      ].includes(role);
      const canViewTranscripts = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "REGISTRAR",
        "CLERK_SEAL",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "HEAD_OF_DEPT",
      ].includes(role);
      const canViewLms = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "HEAD_OF_DEPT",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "STUDENT",
      ].includes(role);
      const canViewParent = ["PARENT", "HOMEROOM_TEACHER", "REGISTRAR", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
      const canViewResources = [
        "PARENT",
        "SCHOOL_NURSE",
        "ACCOUNTANT",
        "ASSET_MANAGER",
        "HOMEROOM_TEACHER",
        "PRINCIPAL",
        "VICE_PRINCIPAL",
      ].includes(role);
      const canViewAdminSec = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
      const canViewMailFeedback = [
        "PRINCIPAL",
        "VICE_PRINCIPAL",
        "HEAD_OF_DEPT",
        "HOMEROOM_TEACHER",
        "SUBJECT_TEACHER",
        "REGISTRAR",
        "STUDENT",
        "PARENT",
      ].includes(role);

      type SliceKey =
        | "bi"
        | "sis"
        | "gb"
        | "tr"
        | "lms"
        | "ex"
        | "ai"
        | "ews"
        | "par"
        | "res"
        | "mail"
        | "arch"
        | "obx"
        | "worm"
        | "ops";

      let neededSlices: SliceKey[] = [];
      if (activePath.startsWith("/executive")) {
        neededSlices = ["bi", "sis", "lms", "gb", "tr", "mail"];
      } else if (activePath.startsWith("/sis-transcript")) {
        neededSlices = ["sis", "gb", "tr"];
      } else if (activePath.startsWith("/lms-smartclass")) {
        neededSlices = role === "STUDENT" ? ["sis", "lms", "ex", "gb"] : ["sis", "lms", "ex"];
      } else if (activePath.startsWith("/ai-ews")) {
        neededSlices = ["ai", "ews"];
      } else if (activePath.startsWith("/parent-finance")) {
        neededSlices = ["par", "res", "sis", "mail"];
      } else if (activePath.startsWith("/mail-feedback")) {
        neededSlices = ["mail"];
      } else if (activePath.startsWith("/admin-security")) {
        neededSlices = ["arch", "obx", "worm", "ops"];
      } else {
        const home = getHomeRouteForRole(role);
        if (home !== activePath && !activePath.startsWith("/account")) {
          return refreshRouteData(home);
        }
        neededSlices = [];
      }

      const tasks: Promise<void>[] = [];
      const runSlice = <T,>(enabled: boolean, path: string, apply: (val: T) => void) => {
        if (!enabled) return;
        tasks.push(
          api
            .request<T>(path)
            .then((val) => {
              apply(val);
            })
            .catch(() => undefined)
        );
      };

      // Cập nhật từng phần ngay khi từng API trả về (không chờ API chậm nhất mới vẽ giao diện!)
      for (const s of neededSlices) {
        if (s === "bi") runSlice(canViewBi, "/bi/executive-scorecard", setBiData);
        else if (s === "sis") runSlice(canViewSis, "/sis/overview", setSisData);
        else if (s === "gb") runSlice(canViewGradebook, "/gradebook/overview", setGradebookData);
        else if (s === "tr") runSlice<any[]>(canViewTranscripts, "/transcripts", (d) => setTranscripts(d || []));
        else if (s === "lms") runSlice(canViewLms, "/education/lms-lcms", setLmsData);
        else if (s === "ex") runSlice(canViewLms, "/education/exams-smartclass", setExamSmartData);
        else if (s === "ai") runSlice<any[]>(canViewLms, "/ai/logs", (d) => setAiLogs(d || []));
        else if (s === "ews") runSlice<any[]>(canViewLms, "/early-warning/alerts", (d) => setEwsAlerts(d || []));
        else if (s === "par") runSlice(canViewParent, "/portals/parent/overview", setParentData);
        else if (s === "res") runSlice(canViewResources, "/resources/overview", setResourceData);
        else if (s === "mail") runSlice(canViewMailFeedback, "/portals/mail-feedback/overview", setMailFeedbackData);
        else if (s === "arch") runSlice(canViewAdminSec, "/architecture/modules-live", setArchData);
        else if (s === "obx") runSlice(canViewAdminSec, "/integration/outbox-dlq", setOutboxData);
        else if (s === "worm") runSlice(canViewAdminSec, "/security/worm-audit", setWormData);
        else if (s === "ops") runSlice(canViewAdminSec, "/security/ops-infra", setOpsInfraData);
      }

      await Promise.all(tasks);
    },
    [profile]
  );

  const refreshAllWorkspaceData = useCallback(() => refreshRouteData(), [refreshRouteData]);

  useEffect(() => {
    api
      .request("/public/bootstrap")
      .then(setBootstrap)
      .catch(() => null);
  }, []);

  useEffect(() => {
    void refreshRouteData(location.pathname);
  }, [profile?.sub, profile?.primary_role, location.pathname, refreshRouteData]);

  const handleQuickSwitchAccount = async (email: string) => {
    const targetDemo = (bootstrap?.demoUsers || []).find((u: any) => u.email === email);
    notify(
      targetDemo
        ? `Đang chuyển sang tài khoản ${targetDemo.full_name} (${formatRoleName(targetDemo.primary_role)})...`
        : "Đang chuyển đổi tài khoản làm việc..."
    );
    try {
      const nextUser = await signInWithPassword(email, "Demo@2026");
      navigate(getHomeRouteForRole(nextUser.primary_role));
      notify(`Đã chuyển sang tài khoản ${nextUser.full_name} (${formatRoleName(nextUser.primary_role)}).`);
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  const toggleWanMode = async () => {
    const nextMode = examSmartData?.wanStatus === "OFFLINE_LAN" ? "ONLINE" : "OFFLINE_LAN";
    setExamSmartData((prev: any) => (prev ? { ...prev, wanStatus: nextMode } : { wanStatus: nextMode }));
    notify(
      nextMode === "OFFLINE_LAN"
        ? "Đã bật chế độ Mạng nội bộ (Edge Offline LAN) — tiết học và điểm danh vẫn hoạt động bình thường khi mất Internet."
        : "Đã kết nối lại Internet — đang đồng bộ dữ liệu từ bộ đệm LAN lên hệ thống..."
    );
    try {
      const r = await api.request("/smart-classroom/wan-mode", {
        method: "POST",
        body: JSON.stringify({ mode: nextMode }),
      });
      if (nextMode === "ONLINE") {
        notify(`Đã kết nối lại Internet và đồng bộ bù ${r.syncedCount} lượt điểm danh lên hệ thống.`);
      }
      void refreshRouteData();
    } catch (err: any) {
      notify(err.message, true);
      void refreshRouteData();
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const isOfflineLan = examSmartData?.wanStatus === "OFFLINE_LAN";
  const canControlWan = profile
    ? ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(
        profile.primary_role
      )
    : false;

  // Nguyên tắc: User chỉ nhìn thấy đúng các phân hệ được cấp quyền, phần không có quyền ẩn hoàn toàn!
  const permittedRoutes = PORTAL_ROUTES.filter((r) =>
    profile ? r.allowedRoles.includes(profile.primary_role) : false
  );
  const academicPermitted = permittedRoutes.filter((r) => r.group === "ACADEMIC");
  const communityPermitted = permittedRoutes.filter((r) => r.group === "COMMUNITY_OPS");

  const renderNavItem = (route: PortalRouteDef) => {
    const Icon = route.icon;
    const copy = getRoleSpecificNavCopy(route.path, profile?.primary_role, route.title, route.subtitle);

    return (
      <NavLink
        key={route.path}
        to={route.path}
        className={({ isActive }) =>
          `group flex items-start gap-3 px-3 py-2.5 rounded-lg text-sm border-2 transition-all ${
            isActive
              ? "bg-[#E0F2FE] text-[#0369A1] border-[#3898EC] font-bold shadow-2xs"
              : "text-slate-700 border-transparent font-semibold hover:bg-[#F0F9FF] hover:border-[#BAE6FD] hover:text-slate-900"
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={`mt-0.5 shrink-0 ${
                isActive ? "text-[#0284C7]" : "text-slate-500 group-hover:text-[#0284C7]"
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block truncate">{copy.title}</span>
              <span
                className={`block text-xs truncate mt-0.5 font-normal ${
                  isActive ? "text-[#0284C7]/85" : "text-slate-500"
                }`}
              >
                {copy.subtitle}
              </span>
            </span>
          </>
        )}
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-68 select-none">
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#3898EC] text-white flex items-center justify-center font-bold text-sm shrink-0">
            THS
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">Trường học số</div>
            <div className="text-xs text-slate-500 truncate">
              {profile?.school_name || sisData?.school?.school_name || "Đang tải đơn vị..."}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
          aria-label="Đóng menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Menu chỉ hiển thị duy nhất các chức năng người dùng hiện tại có quyền */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Điều hướng phân hệ">
        {academicPermitted.length > 0 && (
          <div>
            <div className="px-3 mb-1.5 text-xs font-medium text-slate-500">
              {profile?.primary_role === "STUDENT" ? "Học tập" : "Chuyên môn & Điều hành"}
            </div>
            <div className="space-y-1">{academicPermitted.map((r) => renderNavItem(r))}</div>
          </div>
        )}

        {communityPermitted.length > 0 && (
          <div>
            <div className="px-3 mb-1.5 text-xs font-medium text-slate-500">Nghiệp vụ & Phối hợp</div>
            <div className="space-y-1">{communityPermitted.map((r) => renderNavItem(r))}</div>
          </div>
        )}

        <div>
          <div className="px-3 mb-1.5 text-xs font-medium text-slate-500">Tài khoản cá nhân</div>
          <NavLink
            to="/account"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm border-2 transition-all ${
                isActive
                  ? "bg-[#E0F2FE] text-[#0369A1] border-[#3898EC] font-bold shadow-2xs"
                  : "text-slate-700 border-transparent font-semibold hover:bg-[#F0F9FF] hover:border-[#BAE6FD] hover:text-slate-900"
              }`
            }
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>Hồ sơ phiên & VNeID</span>
          </NavLink>
        </div>
      </nav>

      <div className="p-3 border-t border-slate-200 bg-[#F8FBFF]">
        <div className="px-2 py-1.5">
          <div className="text-sm font-semibold text-slate-900 truncate">{profile?.full_name}</div>
          <div className="text-xs text-[#0284C7] font-medium mt-0.5">{formatRoleName(profile?.primary_role)}</div>
          <div className="text-xs text-slate-500 font-mono truncate mt-0.5">{profile?.email}</div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-2 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất khỏi hệ thống
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F9FF]">
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-sm text-slate-700 min-w-0">
                <Building2 className="w-4 h-4 text-[#3898EC] shrink-0" />
                <span className="font-semibold text-slate-900 truncate">
                  {profile?.school_name || sisData?.school?.school_name || "Trường học số"}
                </span>
                {(profile?.moet_school_code || sisData?.school?.moet_school_code) && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0284C7] font-mono text-xs">
                    {profile?.moet_school_code || sisData?.school?.moet_school_code}
                  </span>
                )}
                {databaseMode.startsWith("CLOUD_SUPABASE") && (
                  <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#065F46]" />
                    Cloud Supabase trực tuyến
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 px-2.5 py-1.5 rounded-xl bg-[#EEF7FF] border border-[#BAE6FD]">
              <div className="hidden sm:flex items-center gap-1.5">
                <label htmlFor="quick-role-select" className="text-xs font-bold text-[#0369A1]">
                  Đổi nhanh vai trò:
                </label>
                <select
                  id="quick-role-select"
                  value={profile?.email || ""}
                  onChange={(e) => handleQuickSwitchAccount(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border-2 border-[#3898EC] bg-white text-slate-900 text-xs font-bold cursor-pointer max-w-[235px]"
                >
                  {(bootstrap?.demoUsers || []).map((u: any) => (
                    <option key={u.user_id} value={u.email}>
                      [{u.moet_school_code.split("-").pop()}] {u.full_name} — {formatRoleName(u.primary_role)}
                    </option>
                  ))}
                  {profile &&
                    bootstrap?.demoUsers &&
                    !bootstrap.demoUsers.some((u: any) => u.email === profile.email) && (
                      <option value={profile.email}>
                        {profile.full_name} — {formatRoleName(profile.primary_role)}
                      </option>
                    )}
                </select>
              </div>

              {canControlWan ? (
                <button
                  type="button"
                  onClick={toggleWanMode}
                  title="Chuyển đổi chế độ Mạng nội bộ Offline LAN cho lớp học"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border-2 transition-colors cursor-pointer ${
                    isOfflineLan
                      ? "bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]"
                      : "bg-white text-[#0369A1] border-[#3898EC] hover:bg-[#E0F2FE]"
                  }`}
                >
                  {isOfflineLan ? (
                    <WifiOff className="w-3.5 h-3.5 text-[#92400E]" />
                  ) : (
                    <Wifi className="w-3.5 h-3.5 text-[#2584DB]" />
                  )}
                  <span>{isOfflineLan ? "Mạng nội bộ LAN" : "Internet ổn định"}</span>
                </button>
              ) : isOfflineLan ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border-2 bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]">
                  <WifiOff className="w-3.5 h-3.5 text-[#92400E]" />
                  <span>Mạng nội bộ LAN</span>
                </span>
              ) : null}
            </div>
          </div>
        </header>

        {banner && (
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
            <div
              role="status"
              className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                banner.isError
                  ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                  : "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
          <Routes>
            <Route index element={<Navigate to={getHomeRouteForRole(profile?.primary_role)} replace />} />

            <Route
              path="executive"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[0].allowedRoles}
                  routeLabel={PORTAL_ROUTES[0].title}
                >
                  <ExecutivePortalPanel
                    biData={biData}
                    sisData={sisData}
                    lcmsData={lmsData}
                    gradebookData={gradebookData}
                    transcripts={transcripts}
                    mailFeedbackData={mailFeedbackData}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="sis-transcript"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[1].allowedRoles}
                  routeLabel={PORTAL_ROUTES[1].title}
                >
                  <SisGradebookTranscriptPanel
                    sisData={sisData}
                    gradebookData={gradebookData}
                    transcripts={transcripts}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="lms-smartclass"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[2].allowedRoles}
                  routeLabel={PORTAL_ROUTES[2].title}
                >
                  <EducationSmartClassroomPanel
                    sisData={sisData}
                    lmsData={lmsData}
                    examSmartData={examSmartData}
                    gradebookData={gradebookData}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="ai-ews"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[3].allowedRoles}
                  routeLabel={PORTAL_ROUTES[3].title}
                >
                  <GovernedAiAndEarlyWarningPanel
                    aiLogs={aiLogs}
                    ewsAlerts={ewsAlerts}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="parent-finance"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[4].allowedRoles}
                  routeLabel={PORTAL_ROUTES[4].title}
                >
                  <ParentFinanceHealthPanel
                    parentData={parentData}
                    resourceData={resourceData}
                    sisData={sisData}
                    mailFeedbackData={mailFeedbackData}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="mail-feedback"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[5].allowedRoles}
                  routeLabel={PORTAL_ROUTES[5].title}
                >
                  <GmailFeedbackPortalPanel
                    mailFeedbackData={mailFeedbackData}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="admin-security"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[6].allowedRoles}
                  routeLabel={PORTAL_ROUTES[6].title}
                >
                  <AdminArchitectureAndSecurityPanel
                    archData={archData}
                    outboxData={outboxData}
                    wormData={wormData}
                    opsInfraData={opsInfraData}
                    onRefresh={refreshAllWorkspaceData}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route path="account" element={<AccountSecurityPage notify={notify} />} />
            <Route path="*" element={<Navigate to={getHomeRouteForRole(profile?.primary_role)} replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AuthenticatedWorkspaceShell />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
