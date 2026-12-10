import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpenCheck,
  Bot,
  Building2,
  DoorOpen,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  ShieldCheck,
  UserCheck,
  UserCog,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api } from "./api/client";
import { getHomeRouteForRole, useAuth } from "./auth/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { AccountSecurityPage } from "./pages/AccountSecurityPage";
import { ExecutivePortalPanel, SisGradebookTranscriptPanel } from "./components/ExecutiveAndSisView";
import { EducationSmartClassroomPanel, GovernedAiAndEarlyWarningPanel } from "./components/EducationAndAiView";
import { AdminArchitectureAndSecurityPanel, ParentFinanceHealthPanel } from "./components/ParentAndAdminSecurityView";
import { GmailFeedbackPortalPanel } from "./components/GmailFeedbackView";
import { PeopleDirectoryAdminPanel } from "./components/PeopleDirectoryAdminPanel";
import { ClassManagementPanel } from "./components/ClassManagementPanel";
import { formatRoleName, PageHeader } from "./components/ui/SharedUi";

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
    subtitle: "Quản lý lớp học, tài sản lớp, hồ sơ & sổ điểm",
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
    path: "/people-directory",
    title: "Quản lý thông tin mọi người",
    subtitle: "Sửa hồ sơ toàn trường (Admin & HT)",
    group: "COMMUNITY_OPS",
    icon: UserCog,
    allowedRoles: ["SCHOOL_ADMIN", "PRINCIPAL"],
  },
  {
    path: "/admin-security",
    title: "Quản trị & An toàn số",
    subtitle: "Cô lập dữ liệu, đồng bộ & kiểm toán",
    group: "COMMUNITY_OPS",
    icon: ShieldCheck,
    allowedRoles: ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"],
  },
  {
    path: "/class-management",
    title: "Quản lý lớp học & Tài sản",
    subtitle: "Lớp học, hồ sơ HS & tivi, quạt, bàn ghế",
    group: "ACADEMIC",
    icon: DoorOpen,
    allowedRoles: [
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HOMEROOM_TEACHER",
      "REGISTRAR",
      "ASSET_MANAGER",
    ],
  },
];

function getRoleSpecificNavCopy(path: string, role?: string, fallbackTitle = "", fallbackSub = "") {
  if (path === "/class-management") {
    if (role === "HOMEROOM_TEACHER") {
      return { title: "Lớp chủ nhiệm của tôi", subtitle: "Học sinh lớp & tài sản (tivi, quạt, bàn ghế)" };
    }
    if (role === "SCHOOL_ADMIN" || role === "PRINCIPAL") {
      return { title: "Quản lý lớp học & Tài sản", subtitle: "Toàn quyền tất cả lớp, HS & tài sản lớp" };
    }
  }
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
  if (path === "/admin-security" && role !== "SCHOOL_ADMIN") {
    return { title: "Hạ tầng & An toàn số", subtitle: "Cô lập dữ liệu, đồng bộ & mạng VLAN" };
  }
  return { title: fallbackTitle, subtitle: fallbackSub };
}

function AuthenticatedWorkspaceShell() {
  const { profile, databaseMode, signInWithPassword, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [bootstrap, setBootstrap] = useState<any>(() => api.getCachedBootstrapSnapshot());
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navProgressKey, setNavProgressKey] = useState(0);
  const [pendingApiCount, setPendingApiCount] = useState(0);
  const [switchingRole, setSwitchingRole] = useState(false);

  useEffect(() => {
    return api.subscribePending(setPendingApiCount);
  }, []);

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
  const [peopleData, setPeopleData] = useState<any>(null);

  const notify = useCallback((text: string, isError = false) => {
    setBanner({ text, isError });
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setNavProgressKey((k) => k + 1);
  }, [location.pathname, profile?.sub]);

  // Hiệu ứng gợn sóng (tactile click ripple) mượt 60fps cho toàn bộ nút bấm & phím menu
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    const handlePointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button:not(:disabled):not([data-card-btn="true"]), a.ths-nav-key'
      ) as HTMLElement | null;
      if (!interactive) return;

      const rect = interactive.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const size = Math.min(220, Math.max(rect.width, rect.height) * 1.15);
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;

      const bg = window.getComputedStyle(interactive).backgroundColor || "";
      const rgbMatch = bg.match(/\d+/g);
      const isLightBg =
        rgbMatch && rgbMatch.length >= 3
          ? (Number(rgbMatch[0]) * 299 + Number(rgbMatch[1]) * 587 + Number(rgbMatch[2]) * 114) / 1000 > 200
          : false;

      const ripple = document.createElement("span");
      ripple.className = isLightBg ? "ths-ripple ths-ripple-dark" : "ths-ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;

      interactive.appendChild(ripple);
      const cleanup = () => ripple.remove();
      ripple.addEventListener("animationend", cleanup, { once: true });
      window.setTimeout(cleanup, 500);
    };

    document.addEventListener("pointerdown", handlePointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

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
    | "ops"
    | "people";

  const sliceFetchedAtRef = useRef<Partial<Record<SliceKey, number>>>({});
  const lastProfileKeyRef = useRef<string>("");

  // Khi chuyển sang tài khoản / vai trò khác, xóa dấu thời gian cache của tài khoản cũ
  const currentProfileKey = profile ? `${profile.sub}:${profile.primary_role}` : "";
  if (lastProfileKeyRef.current && lastProfileKeyRef.current !== currentProfileKey) {
    sliceFetchedAtRef.current = {};
  }
  lastProfileKeyRef.current = currentProfileKey;

  const getSlicesForPath = useCallback((targetPath: string, role: string): SliceKey[] => {
    const canViewBi = ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT"].includes(role);
    const canViewSis = [
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "REGISTRAR",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "HEAD_OF_DEPT",
      "ASSET_MANAGER",
      "STUDENT",
      "PARENT",
    ].includes(role);
    const canViewGradebook = [
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "REGISTRAR",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
      "HEAD_OF_DEPT",
      "STUDENT",
      "PARENT",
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
    const canViewWormAudit = role === "SCHOOL_ADMIN";
    const canManageAllPeople = ["SCHOOL_ADMIN", "PRINCIPAL"].includes(role);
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

    let raw: SliceKey[] = [];
    if (targetPath.startsWith("/executive")) {
      raw = ["bi", "sis", "lms", "gb", "tr", "mail"];
    } else if (targetPath.startsWith("/class-management")) {
      raw = ["sis", "gb"];
    } else if (targetPath.startsWith("/sis-transcript")) {
      raw = ["sis", "gb", "tr"];
    } else if (targetPath.startsWith("/lms-smartclass")) {
      raw = role === "STUDENT" ? ["sis", "lms", "ex", "gb"] : ["sis", "lms", "ex"];
    } else if (targetPath.startsWith("/ai-ews")) {
      raw = ["ai", "ews"];
    } else if (targetPath.startsWith("/parent-finance")) {
      raw = ["par", "res", "sis", "mail"];
    } else if (targetPath.startsWith("/mail-feedback")) {
      raw = ["mail"];
    } else if (targetPath.startsWith("/people-directory")) {
      raw = ["people"];
    } else if (targetPath.startsWith("/admin-security")) {
      raw = ["arch", "obx", "ops"];
      if (canViewWormAudit) raw.push("worm");
      if (canManageAllPeople) raw.push("people");
    } else if (targetPath.startsWith("/account")) {
      raw = role === "STUDENT" || role === "PARENT" ? ["sis"] : [];
    } else {
      const home = getHomeRouteForRole(role);
      if (home !== targetPath) {
        return getSlicesForPath(home, role);
      }
    }

    return raw.filter((s) => {
      if (s === "bi") return canViewBi;
      if (s === "sis") return canViewSis;
      if (s === "gb") return canViewGradebook;
      if (s === "tr") return canViewTranscripts;
      if (s === "lms" || s === "ex" || s === "ai" || s === "ews") return canViewLms;
      if (s === "par") return canViewParent;
      if (s === "res") return canViewResources;
      if (s === "mail") return canViewMailFeedback;
      if (s === "arch" || s === "obx" || s === "ops") return canViewAdminSec;
      if (s === "worm") return canViewWormAudit;
      if (s === "people") return canManageAllPeople;
      return false;
    });
  }, []);

  const applyBundledSlices = useCallback((slices: Record<string, any>) => {
    const now = Date.now();
    if ("bi" in slices && slices.bi !== undefined) {
      setBiData(slices.bi);
      sliceFetchedAtRef.current.bi = now;
    }
    if ("sis" in slices && slices.sis !== undefined) {
      setSisData(slices.sis);
      sliceFetchedAtRef.current.sis = now;
    }
    if ("gb" in slices && slices.gb !== undefined) {
      setGradebookData(slices.gb);
      sliceFetchedAtRef.current.gb = now;
    }
    if ("tr" in slices && slices.tr !== undefined) {
      setTranscripts(slices.tr || []);
      sliceFetchedAtRef.current.tr = now;
    }
    if ("lms" in slices && slices.lms !== undefined) {
      setLmsData(slices.lms);
      sliceFetchedAtRef.current.lms = now;
    }
    if ("ex" in slices && slices.ex !== undefined) {
      setExamSmartData(slices.ex);
      sliceFetchedAtRef.current.ex = now;
    }
    if ("ai" in slices && slices.ai !== undefined) {
      setAiLogs(slices.ai || []);
      sliceFetchedAtRef.current.ai = now;
    }
    if ("ews" in slices && slices.ews !== undefined) {
      setEwsAlerts(slices.ews || []);
      sliceFetchedAtRef.current.ews = now;
    }
    if ("par" in slices && slices.par !== undefined) {
      setParentData(slices.par);
      sliceFetchedAtRef.current.par = now;
    }
    if ("res" in slices && slices.res !== undefined) {
      setResourceData(slices.res);
      sliceFetchedAtRef.current.res = now;
    }
    if ("mail" in slices && slices.mail !== undefined) {
      setMailFeedbackData(slices.mail);
      sliceFetchedAtRef.current.mail = now;
    }
    if ("arch" in slices && slices.arch !== undefined) {
      setArchData(slices.arch);
      sliceFetchedAtRef.current.arch = now;
    }
    if ("obx" in slices && slices.obx !== undefined) {
      setOutboxData(slices.obx);
      sliceFetchedAtRef.current.obx = now;
    }
    if ("worm" in slices && slices.worm !== undefined) {
      setWormData(slices.worm);
      sliceFetchedAtRef.current.worm = now;
    }
    if ("ops" in slices && slices.ops !== undefined) {
      setOpsInfraData(slices.ops);
      sliceFetchedAtRef.current.ops = now;
    }
    if ("people" in slices && slices.people !== undefined) {
      setPeopleData(slices.people);
      sliceFetchedAtRef.current.people = now;
    }
  }, []);

  const refreshRouteData = useCallback(
    async (targetPathname?: string, force = false) => {
      if (!profile) return;
      const role = profile.primary_role;
      const activePath = targetPathname || pathnameRef.current;
      const neededSlices = getSlicesForPath(activePath, role);
      if (neededSlices.length === 0) return;

      const FRESH_TTL_MS = 60_000;
      const now = Date.now();
      const slicesToFetch = force
        ? neededSlices
        : neededSlices.filter((s) => {
            const last = sliceFetchedAtRef.current[s];
            return !last || now - last > FRESH_TTL_MS;
          });

      if (slicesToFetch.length === 0) return;

      try {
        const res = await api.request<{ slices?: Record<string, any> }>(
          `/portals/workspace-bundle?slices=${slicesToFetch.join(",")}`
        );
        if (res?.slices) {
          applyBundledSlices(res.slices);
          return;
        }
      } catch {
        const fallbackEndpoints: Record<SliceKey, string> = {
          bi: "/bi/executive-scorecard",
          sis: "/sis/overview",
          gb: "/gradebook/overview",
          tr: "/transcripts",
          lms: "/education/lms-lcms",
          ex: "/education/exams-smartclass",
          ai: "/ai/logs",
          ews: "/early-warning/alerts",
          par: "/portals/parent/overview",
          res: "/resources/overview",
          mail: "/portals/mail-feedback/overview",
          arch: "/architecture/modules-live",
          obx: "/integration/outbox-dlq",
          worm: "/security/worm-audit",
          ops: "/security/ops-infra",
          people: "/identity/people",
        };
        await Promise.all(
          slicesToFetch.map((k) =>
            api
              .request(fallbackEndpoints[k])
              .then((val) => applyBundledSlices({ [k]: val }))
              .catch(() => undefined)
          )
        );
      }
    },
    [profile, getSlicesForPath, applyBundledSlices]
  );

  const prefetchRouteOnHover = useCallback(
    (targetPath: string) => {
      if (!profile) return;
      const needed = getSlicesForPath(targetPath, profile.primary_role);
      const now = Date.now();
      const missingOrStale = needed.filter((s) => {
        const last = sliceFetchedAtRef.current[s];
        return !last || now - last > 30_000;
      });
      if (missingOrStale.length === 0) return;
      void api
        .request<{ slices?: Record<string, any> }>(`/portals/workspace-bundle?slices=${missingOrStale.join(",")}`)
        .then((res) => {
          if (res?.slices) applyBundledSlices(res.slices);
        })
        .catch(() => undefined);
    },
    [profile, getSlicesForPath, applyBundledSlices]
  );

  const refreshAllWorkspaceData = useCallback(() => refreshRouteData(undefined, true), [refreshRouteData]);

  const refreshBootstrap = useCallback(async (force = false) => {
    try {
      const data = await api.getBootstrapCached(force);
      setBootstrap(data);
    } catch {
      // ignore transient bootstrap refresh errors
    }
  }, []);

  const forceRefreshBootstrap = useCallback(() => refreshBootstrap(true), [refreshBootstrap]);

  useEffect(() => {
    void refreshBootstrap(false);
  }, [refreshBootstrap]);

  useEffect(() => {
    if (profile?.primary_role !== "SCHOOL_ADMIN") {
      setWormData(null);
    }
    let cancelled = false;
    void refreshRouteData(location.pathname).finally(() => {
      if (cancelled || !profile) return;
      // Nạp nền thông minh các phân hệ lân cận sau khi trang hiện tại đã sẵn sàng để bấm chuyển menu là mở ngay 0ms
      window.setTimeout(() => {
        if (cancelled) return;
        const otherRoutes = PORTAL_ROUTES.filter(
          (r) => r.allowedRoles.includes(profile.primary_role) && !location.pathname.startsWith(r.path)
        ).slice(0, 3);
        const missing = new Set<SliceKey>();
        const now = Date.now();
        for (const r of otherRoutes) {
          for (const s of getSlicesForPath(r.path, profile.primary_role)) {
            const last = sliceFetchedAtRef.current[s];
            if (!last || now - last > 60_000) {
              missing.add(s);
            }
          }
        }
        if (missing.size > 0) {
          void api
            .request<{ slices?: Record<string, any> }>(`/portals/workspace-bundle?slices=${Array.from(missing).join(",")}`)
            .then((res) => {
              if (!cancelled && res?.slices) applyBundledSlices(res.slices);
            })
            .catch(() => undefined);
        }
      }, 450);
    });
    return () => {
      cancelled = true;
    };
  }, [profile?.sub, profile?.primary_role, location.pathname, refreshRouteData, getSlicesForPath, applyBundledSlices]);

  const handleQuickSwitchAccount = async (email: string) => {
    if (switchingRole) return;
    setSwitchingRole(true);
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
    } finally {
      setSwitchingRole(false);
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

  const NAV_KEY_PALETTES: Record<
    string,
    {
      inactiveBtn: string;
      inactiveIcon: string;
      inactiveSub: string;
      activeBtn: string;
      activeIcon: string;
      activeSub: string;
    }
  > = {
    "/executive": {
      inactiveBtn: "bg-[#E8F5FE] border-[#93C5FD]/80 text-slate-900 hover:bg-[#D8EEFE] hover:border-[#38BDF8]",
      inactiveIcon: "bg-[#0284C7] text-white",
      inactiveSub: "text-[#0369A1]",
      activeBtn: "bg-[#0284C7] border-[#0369A1] text-white shadow-sm",
      activeIcon: "bg-white text-[#0284C7]",
      activeSub: "text-[#E0F2FE]",
    },
    "/sis-transcript": {
      inactiveBtn: "bg-[#EEF2FF] border-[#A5B4FC]/80 text-slate-900 hover:bg-[#E0E7FF] hover:border-[#818CF8]",
      inactiveIcon: "bg-[#4F46E5] text-white",
      inactiveSub: "text-[#4338CA]",
      activeBtn: "bg-[#4F46E5] border-[#4338CA] text-white shadow-sm",
      activeIcon: "bg-white text-[#4F46E5]",
      activeSub: "text-[#E0E7FF]",
    },
    "/lms-smartclass": {
      inactiveBtn: "bg-[#E6F8FB] border-[#67E8F9]/90 text-slate-900 hover:bg-[#CFFAFE] hover:border-[#22D3EE]",
      inactiveIcon: "bg-[#0369A1] text-white",
      inactiveSub: "text-[#0369A1]",
      activeBtn: "bg-[#0369A1] border-[#075985] text-white shadow-sm",
      activeIcon: "bg-white text-[#0369A1]",
      activeSub: "text-[#E0F2FE]",
    },
    "/ai-ews": {
      inactiveBtn: "bg-[#F5F0FF] border-[#C4B5FD]/85 text-slate-900 hover:bg-[#EDE9FE] hover:border-[#A78BFA]",
      inactiveIcon: "bg-[#7C3AED] text-white",
      inactiveSub: "text-[#6D28D9]",
      activeBtn: "bg-[#7C3AED] border-[#6D28D9] text-white shadow-sm",
      activeIcon: "bg-white text-[#7C3AED]",
      activeSub: "text-[#F3E8FF]",
    },
    "/parent-finance": {
      inactiveBtn: "bg-[#E6FAF0] border-[#6EE7B7]/85 text-slate-900 hover:bg-[#D1FAE5] hover:border-[#34D399]",
      inactiveIcon: "bg-[#059669] text-white",
      inactiveSub: "text-[#047857]",
      activeBtn: "bg-[#059669] border-[#047857] text-white shadow-sm",
      activeIcon: "bg-white text-[#059669]",
      activeSub: "text-[#D1FAE5]",
    },
    "/mail-feedback": {
      inactiveBtn: "bg-[#FFF7DC] border-[#FCD34D] text-slate-900 hover:bg-[#FEF08A]/70 hover:border-[#F59E0B]",
      inactiveIcon: "bg-[#D97706] text-white",
      inactiveSub: "text-[#B45309]",
      activeBtn: "bg-[#D97706] border-[#B45309] text-white shadow-sm",
      activeIcon: "bg-white text-[#B45309]",
      activeSub: "text-[#FEF3C7]",
    },
    "/people-directory": {
      inactiveBtn: "bg-[#E6FBF7] border-[#5EEAD4] text-slate-900 hover:bg-[#CCFBF1] hover:border-[#2DD4BF]",
      inactiveIcon: "bg-[#0D9488] text-white",
      inactiveSub: "text-[#0F766E]",
      activeBtn: "bg-[#0D9488] border-[#0F766E] text-white shadow-sm",
      activeIcon: "bg-white text-[#0D9488]",
      activeSub: "text-[#CCFBF1]",
    },
    "/admin-security": {
      inactiveBtn: "bg-[#E8F1FF] border-[#93C5FD] text-slate-900 hover:bg-[#DBEAFE] hover:border-[#60A5FA]",
      inactiveIcon: "bg-[#1D4ED8] text-white",
      inactiveSub: "text-[#1E40AF]",
      activeBtn: "bg-[#1D4ED8] border-[#1E40AF] text-white shadow-sm",
      activeIcon: "bg-white text-[#1D4ED8]",
      activeSub: "text-[#DBEAFE]",
    },
    "/class-management": {
      inactiveBtn: "bg-[#ECFEFF] border-[#67E8F9] text-slate-900 hover:bg-[#CFFAFE] hover:border-[#22D3EE]",
      inactiveIcon: "bg-[#0891B2] text-white",
      inactiveSub: "text-[#0E7490]",
      activeBtn: "bg-[#0891B2] border-[#0E7490] text-white shadow-sm",
      activeIcon: "bg-white text-[#0891B2]",
      activeSub: "text-[#CFFAFE]",
    },
    "/account": {
      inactiveBtn: "bg-[#E8F5FE] border-[#93C5FD]/80 text-slate-900 hover:bg-[#D8EEFE] hover:border-[#38BDF8]",
      inactiveIcon: "bg-[#0284C7] text-white",
      inactiveSub: "text-[#0369A1]",
      activeBtn: "bg-[#0284C7] border-[#0369A1] text-white shadow-sm",
      activeIcon: "bg-white text-[#0284C7]",
      activeSub: "text-[#E0F2FE]",
    },
  };

  const renderNavItem = (route: PortalRouteDef) => {
    const Icon = route.icon;
    const copy = getRoleSpecificNavCopy(route.path, profile?.primary_role, route.title, route.subtitle);
    const pal = NAV_KEY_PALETTES[route.path] || NAV_KEY_PALETTES["/executive"];

    return (
      <NavLink
        key={route.path}
        to={route.path}
        onMouseEnter={() => prefetchRouteOnHover(route.path)}
        onFocus={() => prefetchRouteOnHover(route.path)}
        className={({ isActive }) =>
          `ths-nav-key group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm border ${
            isActive ? `${pal.activeBtn} font-semibold` : `${pal.inactiveBtn} font-semibold`
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={`ths-nav-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isActive ? pal.activeIcon : pal.inactiveIcon
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block truncate">{copy.title}</span>
              <span
                className={`block text-xs truncate mt-0.5 font-normal ${
                  isActive ? pal.activeSub : pal.inactiveSub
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

  const accountPal = NAV_KEY_PALETTES["/account"];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#F4F9FF] border-r border-[#BAE6FD] w-72 select-none">
      <div className="px-4 py-4 bg-gradient-to-r from-[#0369A1] to-[#2584DB] border-b border-white/15 flex items-center justify-between gap-2 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-white text-[#0369A1] flex items-center justify-center font-extrabold text-sm shrink-0">
            THS
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">Trường học số</div>
            <div className="text-xs text-[#E0F2FE] truncate">
              {profile?.school_name || sisData?.school?.school_name || "Đang tải đơn vị..."}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-white hover:bg-white/20 cursor-pointer"
          aria-label="Đóng menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Menu chỉ hiển thị duy nhất các chức năng người dùng hiện tại có quyền */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Điều hướng phân hệ">
        {academicPermitted.length > 0 && (
          <div>
            <div className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
              {profile?.primary_role === "STUDENT" ? "Học tập" : "Chuyên môn & Điều hành"}
            </div>
            <div className="space-y-1.5">{academicPermitted.map((r) => renderNavItem(r))}</div>
          </div>
        )}

        {communityPermitted.length > 0 && (
          <div>
            <div className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
              Nghiệp vụ & Phối hợp
            </div>
            <div className="space-y-1.5">{communityPermitted.map((r) => renderNavItem(r))}</div>
          </div>
        )}

        <div>
          <div className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
            Tài khoản cá nhân
          </div>
          <NavLink
            to="/account"
            onMouseEnter={() => prefetchRouteOnHover("/account")}
            onFocus={() => prefetchRouteOnHover("/account")}
            className={({ isActive }) =>
              `ths-nav-key flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm border font-semibold ${
                isActive ? accountPal.activeBtn : accountPal.inactiveBtn
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`ths-nav-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive ? accountPal.activeIcon : accountPal.inactiveIcon
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </span>
                <span>Hồ sơ phiên & VNeID</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>

      <div className="p-3 border-t border-[#BAE6FD] bg-white">
        <div className="px-2.5 py-2 rounded-xl bg-[#F4F9FF] border border-[#CDE6FE]">
          <div className="text-sm font-semibold text-slate-900 truncate">{profile?.full_name}</div>
          <div className="text-xs text-[#0284C7] font-semibold mt-0.5">{formatRoleName(profile?.primary_role)}</div>
          <div className="text-xs text-slate-500 font-mono truncate mt-0.5">{profile?.email}</div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-2.5 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#DC2626] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer"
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
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full ths-drawer-enter">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-gradient-to-r from-[#F4FAFF] via-white to-[#EAF6FF] border-b border-[#BAE6FD] relative overflow-hidden">
          {pendingApiCount > 0 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-0 h-[2.5px] overflow-hidden bg-[#E0F2FE]"
            >
              <span className="ths-indeterminate-bar block h-full w-1/2 bg-gradient-to-r from-[#38BDF8] via-[#0284C7] to-[#4F46E5]" />
            </div>
          ) : (
            navProgressKey > 1 && (
              <span
                key={navProgressKey}
                aria-hidden="true"
                className="ths-top-progress pointer-events-none absolute top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#38BDF8] via-[#0284C7] to-[#4F46E5]"
              />
            )
          )}
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] hover:bg-[#BAE6FD] cursor-pointer"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-sm text-slate-800 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <span className="font-bold text-[#0C4A6E] truncate">
                  {profile?.school_name || sisData?.school?.school_name || "Trường học số"}
                </span>
                {(profile?.moet_school_code || sisData?.school?.moet_school_code) && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#0369A1] text-white font-mono font-semibold text-xs">
                    {profile?.moet_school_code || sisData?.school?.moet_school_code}
                  </span>
                )}
                {databaseMode.startsWith("CLOUD_SUPABASE") && (
                  <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#6EE7B7] text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                    Cloud Supabase trực tuyến
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 px-2.5 py-1.5 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD]">
              <div className="hidden sm:flex items-center gap-1.5">
                <label htmlFor="quick-role-select" className="text-xs font-semibold text-[#0369A1] inline-flex items-center gap-1">
                  {switchingRole && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />}
                  Đổi nhanh vai trò:
                </label>
                <select
                  id="quick-role-select"
                  disabled={switchingRole}
                  value={profile?.email || ""}
                  onChange={(e) => handleQuickSwitchAccount(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#7DD3FC] bg-white text-slate-900 text-xs font-semibold cursor-pointer max-w-[235px] disabled:opacity-60"
                >
                  {[
                    {
                      label: "1. Ban Giám hiệu & Quản trị hệ thống",
                      roles: ["PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN"],
                    },
                    {
                      label: "2. Tổ chuyên môn & Giáo viên giảng dạy",
                      roles: ["HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"],
                    },
                    {
                      label: "3. Bộ phận Nghiệp vụ & Vận hành trường",
                      roles: ["REGISTRAR", "CLERK_SEAL", "ACCOUNTANT", "SCHOOL_NURSE", "ASSET_MANAGER"],
                    },
                    {
                      label: "4. Học sinh",
                      roles: ["STUDENT"],
                    },
                    {
                      label: "5. Phụ huynh học sinh",
                      roles: ["PARENT"],
                    },
                  ].map((grp) => {
                    const groupUsers = (bootstrap?.demoUsers || []).filter((u: any) =>
                      grp.roles.includes(u.primary_role)
                    );
                    if (groupUsers.length === 0) return null;
                    return (
                      <optgroup key={grp.label} label={grp.label}>
                        {groupUsers.map((u: any) => (
                          <option key={u.user_id} value={u.email}>
                            [{u.moet_school_code.split("-").pop()}] {formatRoleName(u.primary_role)} — {u.full_name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    isOfflineLan
                      ? "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]"
                      : "bg-white text-[#0369A1] border-[#7DD3FC] hover:bg-[#E0F2FE]"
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
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]">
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
              key={banner.text}
              role="status"
              className={`ths-toast-enter px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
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
          <div key={`${location.pathname}:${profile?.sub || ""}`} className="ths-page-enter">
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
              path="people-directory"
              element={
                <ProtectedRoute
                  allowedRoles={["SCHOOL_ADMIN", "PRINCIPAL"]}
                  routeLabel="Quản lý thông tin mọi người"
                >
                  <PeopleDirectoryAdminPanel
                    initialData={peopleData}
                    onRefresh={refreshAllWorkspaceData}
                    onDirectoryChanged={forceRefreshBootstrap}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="admin-security"
              element={
                <ProtectedRoute
                  allowedRoles={["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL"]}
                  routeLabel="Quản trị & An toàn số"
                >
                  <AdminArchitectureAndSecurityPanel
                    archData={archData}
                    outboxData={outboxData}
                    wormData={wormData}
                    opsInfraData={opsInfraData}
                    peopleData={peopleData}
                    onRefresh={refreshAllWorkspaceData}
                    onDirectoryChanged={forceRefreshBootstrap}
                    notify={notify}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="class-management"
              element={
                <ProtectedRoute
                  allowedRoles={PORTAL_ROUTES[8].allowedRoles}
                  routeLabel={PORTAL_ROUTES[8].title}
                >
                  <div>
                    <PageHeader
                      title={
                        profile?.primary_role === "HOMEROOM_TEACHER"
                          ? "Lớp chủ nhiệm của tôi · Học sinh & Tài sản phòng học"
                          : "Quản lý Lớp học, Học sinh & Tài sản phòng học"
                      }
                      description={
                        profile?.primary_role === "HOMEROOM_TEACHER"
                          ? "Phạm vi quản lý độc lập theo đúng lớp bạn làm chủ nhiệm: theo dõi danh sách học sinh, hồ sơ chi tiết và tài sản phòng học (Tivi, Quạt, Điều hòa, Bàn ghế...)."
                          : "Toàn quyền quản lý danh sách lớp học, xem hồ sơ chi tiết học sinh theo từng lớp và kiểm kê tài sản phòng học (Tivi, Quạt, Điều hòa, Bàn ghế...)."
                      }
                    />
                    <ClassManagementPanel
                      sisData={sisData}
                      gradebookData={gradebookData}
                      onRefresh={refreshAllWorkspaceData}
                      notify={notify}
                    />
                  </div>
                </ProtectedRoute>
              }
            />

              <Route path="account" element={<AccountSecurityPage notify={notify} sisData={sisData} />} />
              <Route path="*" element={<Navigate to={getHomeRouteForRole(profile?.primary_role)} replace />} />
            </Routes>
          </div>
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
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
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
