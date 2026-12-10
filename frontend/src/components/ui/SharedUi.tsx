import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useUiTheme } from "../../context/UiThemeContext";
import { EnterpriseBreadcrumb, type BreadcrumbItem } from "./EnterpriseUi";

export * from "./EnterpriseUi";

const ROUTE_BREADCRUMB_LABELS: Record<string, string> = {
  "/overview": "Tổng quan",
  "/executive": "Điều hành nhà trường",
  "/class-management": "Quản lý lớp học & Tài sản",
  "/sis-transcript": "Học vụ & Học bạ số",
  "/lms-smartclass": "Dạy học & Khảo thí",
  "/ai-ews": "Trợ lý AI & Cảnh báo",
  "/parent-finance": "Đơn từ, Thu phí & Y tế",
  "/mail-feedback": "Cài đặt Gmail & Phản ánh",
  "/people-directory": "Quản lý thông tin mọi người",
  "/admin-security": "Quản trị & An toàn số",
  "/account": "Hồ sơ cá nhân",
};

export const ROLE_VI_LABELS: Record<string, string> = {
  PRINCIPAL: "Hiệu trưởng",
  VICE_PRINCIPAL: "Phó Hiệu trưởng",
  HEAD_OF_DEPT: "Tổ trưởng chuyên môn",
  HOMEROOM_TEACHER: "Giáo viên chủ nhiệm",
  SUBJECT_TEACHER: "Giáo viên bộ môn",
  REGISTRAR: "Giáo vụ",
  CLERK_SEAL: "Văn thư giữ dấu số",
  ACCOUNTANT: "Kế toán",
  SCHOOL_NURSE: "Y tế học đường",
  ASSET_MANAGER: "Quản lý thiết bị",
  STUDENT: "Học sinh",
  PARENT: "Phụ huynh",
  SCHOOL_ADMIN: "Quản trị CNTT",
};

const STATUS_MAP: Record<
  string,
  { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }
> = {
  // Học bạ số & Sổ điểm
  DRAFT_VALIDATED: { label: "Đã kiểm tra điều kiện", tone: "info" },
  SUBJECT_SIGNING: { label: "Chờ GV bộ môn ký", tone: "warning" },
  SUBJECT_SIGNED: { label: "Chờ GVCN ký xác nhận", tone: "info" },
  HOMEROOM_SIGNED: { label: "Chờ Hiệu trưởng duyệt", tone: "info" },
  PRINCIPAL_SIGNED: { label: "Chờ đóng dấu nhà trường", tone: "warning" },
  ISSUED_LOCKED: { label: "Đã đóng dấu phát hành", tone: "success" },
  SUPERSEDED: { label: "Bản cũ (đã thay thế)", tone: "neutral" },
  OPEN: { label: "Đang mở", tone: "success" },
  SUBJECT_LOCKED: { label: "Đã khóa môn", tone: "warning" },
  TERM_LOCKED: { label: "Đã khóa sổ kỳ", tone: "neutral" },

  // Kho học liệu LCMS & Bài tập LMS
  DRAFT_CLEAN: { label: "Bản nháp sạch", tone: "neutral" },
  DEPT_REVIEW_PENDING: { label: "Chờ Tổ CM thẩm định", tone: "warning" },
  BGH_APPROVAL_PENDING: { label: "Chờ BGH phê duyệt", tone: "info" },
  PUBLISHED_APPROVED: { label: "Đã phát hành chuẩn", tone: "success" },
  KHOI_DONG: { label: "Khởi động", tone: "info" },
  KIEN_THUC_MOI: { label: "Hình thành kiến thức", tone: "info" },
  LUYEN_TAP: { label: "Luyện tập", tone: "warning" },
  VAN_DUNG: { label: "Vận dụng thực tế", tone: "success" },
  HOMEWORK_ACTIVE: { label: "Đang mở nhận bài", tone: "success" },
  HOMEWORK_CLOSED: { label: "Đã đóng nhận bài", tone: "neutral" },
  SUBMITTED_PENDING_GRADE: { label: "Đã nộp · Chờ chấm", tone: "info" },
  GRADED: { label: "Đã chấm điểm", tone: "success" },

  // Cảnh báo sớm & AI
  PENDING_TEACHER_REVIEW: { label: "Chờ giáo viên xem xét", tone: "danger" },
  CONFIRMED_SUPPORTING: { label: "Đang hỗ trợ sư phạm", tone: "success" },
  DISMISSED_FALSE_POSITIVE: { label: "Đã đóng (có lý do hợp lệ)", tone: "neutral" },
  ALLOWED_RAG_GROUNDED: { label: "Hợp lệ · Trích dẫn kho chuẩn", tone: "success" },
  PASSED: { label: "Hợp lệ · Trích dẫn kho chuẩn", tone: "success" },
  BLOCKED_HOMEWORK_CHEAT: { label: "Đã chặn làm bài hộ", tone: "warning" },
  BLOCKED_UNSAFE: { label: "Đã chặn nội dung không an toàn", tone: "danger" },
  BLOCKED_EXAM_LOCK: { label: "Khóa trong giờ thi", tone: "danger" },

  // Tài chính, Đơn từ, Thiết bị, Tích hợp, Chuyên cần
  UNPAID: { label: "Chưa thanh toán", tone: "warning" },
  PAID: { label: "Đã thanh toán", tone: "success" },
  RECONCILING: { label: "Đang đối soát", tone: "info" },
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED: { label: "Đã duyệt", tone: "success" },
  REJECTED: { label: "Từ chối", tone: "danger" },
  GOOD: { label: "Hoạt động tốt", tone: "success" },
  MAINTENANCE_NEEDED: { label: "Cần kiểm tra", tone: "warning" },
  OFFLINE: { label: "Mất kết nối", tone: "danger" },
  SENT_ACKED: { label: "Đã đồng bộ", tone: "success" },
  DELIVERED: { label: "Đã đồng bộ", tone: "success" },
  RETRY_BACKOFF: { label: "Đang thử lại", tone: "warning" },
  DLQ: { label: "Lỗi đồng bộ (cần xử lý)", tone: "danger" },
  AT_RISK: { label: "Cần đôn đốc", tone: "danger" },
  ON_TRACK: { label: "Đúng tiến độ", tone: "success" },
  COMPLETED: { label: "Đã hoàn thành", tone: "success" },
  PRESENT: { label: "Có mặt", tone: "success" },
  LATE: { label: "Đi muộn", tone: "warning" },
  EXCUSED_ABSENT: { label: "Nghỉ có phép", tone: "info" },
  UNEXCUSED_ABSENT: { label: "Vắng không phép", tone: "danger" },

  // Trạng thái tài khoản & vòng đời học sinh
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  LOCKED: { label: "Tạm khóa", tone: "danger" },
  INACTIVE: { label: "Ngừng hoạt động", tone: "neutral" },
  RESERVED: { label: "Bảo lưu", tone: "warning" },
  TRANSFERRED_OUT: { label: "Đã chuyển trường", tone: "neutral" },
  GRADUATED: { label: "Đã tốt nghiệp", tone: "info" },
};

export function formatRoleName(role?: string | null): string {
  if (!role) return "Người dùng";
  return ROLE_VI_LABELS[role] || role;
}

export function getRoleBadgeClasses(role?: string | null): string {
  switch (role) {
    case "PRINCIPAL":
      return "bg-[#1D4ED8] text-white border-[#1D4ED8]";
    case "VICE_PRINCIPAL":
      return "bg-[#0284C7] text-white border-[#0284C7]";
    case "SCHOOL_ADMIN":
      return "bg-[#7C3AED] text-white border-[#7C3AED]";
    case "HEAD_OF_DEPT":
      return "bg-[#4F46E5] text-white border-[#4F46E5]";
    case "HOMEROOM_TEACHER":
      return "bg-[#0D9488] text-white border-[#0D9488]";
    case "SUBJECT_TEACHER":
      return "bg-[#0369A1] text-white border-[#0369A1]";
    case "STUDENT":
      return "bg-[#059669] text-white border-[#059669]";
    case "PARENT":
      return "bg-[#D97706] text-white border-[#D97706]";
    case "REGISTRAR":
      return "bg-[#CFFAFE] text-[#155E75] border-[#67E8F9]";
    case "CLERK_SEAL":
      return "bg-[#FFE4E6] text-[#9F1239] border-[#FDA4AF]";
    case "ACCOUNTANT":
      return "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]";
    case "SCHOOL_NURSE":
      return "bg-[#FCE7F3] text-[#9D174D] border-[#F9A8D4]";
    case "ASSET_MANAGER":
      return "bg-[#E0E7FF] text-[#312E81] border-[#A5B4FC]";
    default:
      return "bg-[#F1F5F9] text-slate-700 border-slate-300";
  }
}

export function StatusBadge({ code, customLabel }: { code?: string | null; customLabel?: string }) {
  const mapped = (code && STATUS_MAP[code]) || {
    label: customLabel || code || "Đang cập nhật",
    tone: "neutral" as const,
  };

  const toneClasses: Record<string, string> = {
    success: "bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]",
    warning: "bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]",
    danger: "bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]",
    info: "bg-[#EFF6FF] text-[#1E40AF] border-[#93C5FD]",
    neutral: "bg-slate-100 text-slate-700 border-slate-300",
  };

  const dotClasses: Record<string, string> = {
    success: "bg-[#059669]",
    warning: "bg-[#D97706]",
    danger: "bg-[#DC2626]",
    info: "bg-[#2563EB]",
    neutral: "bg-slate-500",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${toneClasses[mapped.tone]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClasses[mapped.tone]}`} />
      {customLabel || mapped.label}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
}: {
  title: string;
  description: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}) {
  const { settings } = useUiTheme();
  const location = useLocation();
  const isSims = settings.stylePreset === "SIMS_MODERN";
  const isCompact = settings.density === "COMPACT";

  const resolvedBreadcrumbs: BreadcrumbItem[] = breadcrumbs || [
    { label: "Trang chủ", to: "/overview" },
    { label: ROUTE_BREADCRUMB_LABELS[location.pathname] || title },
  ];

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
        isCompact ? "p-4 mb-4" : "p-5 mb-6"
      } ${
        isSims
          ? "rounded-xl bg-white border border-[#E5EAF1] shadow-[0_1px_2px_rgba(22,54,92,0.04)]"
          : "rounded-xl bg-gradient-to-r from-[#EAF6FF] via-[#F5FAFF] to-white border border-[#BAE6FD] shadow-2xs"
      }`}
    >
      <div className="min-w-0">
        {isSims && <EnterpriseBreadcrumb items={resolvedBreadcrumbs} />}
        <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${isSims ? "text-[#16365C]" : "text-[#0C4A6E]"}`}>
          {title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-3xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; badge?: number | string }>;
  active: T;
  onChange: (next: T) => void;
}) {
  const { settings, palette } = useUiTheme();
  const isEnterprise = settings.stylePreset === "SIMS_MODERN";

  const TAB_ACCENTS = [
    {
      inactive: "bg-[#E0F2FE]/75 text-[#0C4A6E] border-[#7DD3FC] hover:bg-[#BAE6FD]/75 hover:border-[#38BDF8]",
      activeFallback: "bg-[#0284C7] text-white border-[#0284C7]",
      activeHex: "#0284C7",
      badgeInactive: "bg-[#0284C7] text-white",
      badgeActive: "bg-white text-[#075985]",
    },
    {
      inactive: "bg-[#EEF2FF]/80 text-[#312E81] border-[#A5B4FC] hover:bg-[#E0E7FF] hover:border-[#818CF8]",
      activeFallback: "bg-[#4F46E5] text-white border-[#4F46E5]",
      activeHex: "#4F46E5",
      badgeInactive: "bg-[#4F46E5] text-white",
      badgeActive: "bg-white text-[#312E81]",
    },
    {
      inactive: "bg-[#ECFDF5]/90 text-[#064E3B] border-[#6EE7B7] hover:bg-[#D1FAE5] hover:border-[#34D399]",
      activeFallback: "bg-[#059669] text-white border-[#059669]",
      activeHex: "#059669",
      badgeInactive: "bg-[#059669] text-white",
      badgeActive: "bg-white text-[#064E3B]",
    },
    {
      inactive: "bg-[#FFFBEB] text-[#78350F] border-[#FCD34D] hover:bg-[#FEF3C7] hover:border-[#FBBF24]",
      activeFallback: "bg-[#D97706] text-white border-[#D97706]",
      activeHex: "#D97706",
      badgeInactive: "bg-[#D97706] text-white",
      badgeActive: "bg-white text-[#78350F]",
    },
    {
      inactive: "bg-[#F5F3FF] text-[#4C1D95] border-[#C4B5FD] hover:bg-[#EDE9FE] hover:border-[#A78BFA]",
      activeFallback: "bg-[#7C3AED] text-white border-[#7C3AED]",
      activeHex: "#7C3AED",
      badgeInactive: "bg-[#7C3AED] text-white",
      badgeActive: "bg-white text-[#4C1D95]",
    },
    {
      inactive: "bg-[#F0FDFA] text-[#134E4A] border-[#5EEAD4] hover:bg-[#CCFBF1] hover:border-[#2DD4BF]",
      activeFallback: "bg-[#0D9488] text-white border-[#0D9488]",
      activeHex: "#0D9488",
      badgeInactive: "bg-[#0D9488] text-white",
      badgeActive: "bg-white text-[#134E4A]",
    },
  ];

  const tablistRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasMeasuredRef = useRef(false);
  const prevActiveRef = useRef<T>(active);
  const [pill, setPill] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
    bg: string;
    ready: boolean;
    animate: boolean;
  }>({ x: 0, y: 0, w: 0, h: 0, bg: palette.primary, ready: false, animate: false });

  const updatePillPosition = (shouldAnimate: boolean) => {
    const activeIdx = Math.max(
      0,
      tabs.findIndex((t) => t.id === active)
    );
    const el = btnRefs.current[active];
    if (!el) return;
    const pal = TAB_ACCENTS[activeIdx % TAB_ACCENTS.length];
    setPill({
      x: el.offsetLeft,
      y: el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight,
      bg: isEnterprise ? palette.primary : pal.activeHex,
      ready: true,
      animate: shouldAnimate,
    });
  };

  useLayoutEffect(() => {
    const isSwitch = hasMeasuredRef.current && prevActiveRef.current !== active;
    updatePillPosition(isSwitch);

    if (isSwitch && typeof window !== "undefined") {
      const prevIdx = tabs.findIndex((t) => t.id === prevActiveRef.current);
      const nextIdx = tabs.findIndex((t) => t.id === active);
      const dir = nextIdx >= prevIdx ? 1 : -1;
      const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

      if (!prefersReduced && tablistRef.current) {
        let sib = tablistRef.current.nextElementSibling as HTMLElement | null;
        while (sib) {
          if (typeof sib.animate === "function") {
            sib.animate(
              [
                { opacity: 0, transform: `translate3d(${dir * 12}px, 3px, 0)` },
                { opacity: 1, transform: "none" },
              ],
              { duration: 210, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
            );
          }
          sib = sib.nextElementSibling as HTMLElement | null;
        }
      }
    }

    hasMeasuredRef.current = true;
    prevActiveRef.current = active;
  }, [active, tabs.length, isEnterprise, palette.primary]);

  useEffect(() => {
    const container = tablistRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      updatePillPosition(false);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [active, tabs, isEnterprise, palette.primary]);

  return (
    <div
      ref={tablistRef}
      role="tablist"
      className={`relative inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-white shadow-[0_1px_2px_rgba(22,54,92,0.04)] mb-6 ${
        isEnterprise ? "border border-[#E5EAF1]" : "border border-[#BAE6FD]"
      }`}
    >
      {pill.ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 rounded-[10px] shadow-[0_2px_6px_-1px_rgba(22,119,210,0.28)]"
          style={{
            width: `${pill.w}px`,
            height: `${pill.h}px`,
            transform: `translate3d(${pill.x}px, ${pill.y}px, 0)`,
            backgroundColor: pill.bg,
            transition: pill.animate
              ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1), height 240ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease"
              : "none",
          }}
        />
      )}

      {tabs.map((t, idx) => {
        const isSelected = active === t.id;
        const pal = TAB_ACCENTS[idx % TAB_ACCENTS.length];
        const inactiveClass = isEnterprise
          ? "bg-transparent text-slate-600 border-transparent hover:bg-[#F5F7FB] hover:text-[#16365C] !shadow-none"
          : pal.inactive;
        const selectedFallbackClass = isEnterprise
          ? "bg-[#1677D2] text-white border-transparent"
          : pal.activeFallback;

        return (
          <button
            key={t.id}
            ref={(node) => {
              btnRefs.current[t.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(t.id)}
            className={`relative z-10 inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
              isSelected
                ? pill.ready
                  ? "bg-transparent text-white border-transparent !shadow-none"
                  : selectedFallbackClass
                : inactiveClass
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && Number(t.badge) > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono leading-none ${
                  isSelected
                    ? isEnterprise
                      ? "bg-white/20 text-white ths-badge-pop"
                      : `${pal.badgeActive} ths-badge-pop`
                    : isEnterprise
                      ? "bg-[#EDF5FD] text-[#1677D2]"
                      : pal.badgeInactive
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  moduleTag,
  headerRight,
  children,
  noPadding = false,
}: {
  title: string;
  subtitle?: string;
  moduleTag?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  noPadding?: boolean;
}) {
  const { settings, palette } = useUiTheme();
  const isSims = settings.stylePreset === "SIMS_MODERN";
  const isCompact = settings.density === "COMPACT";

  return (
    <section
      className={`bg-white overflow-hidden shadow-[0_1px_2px_rgba(22,54,92,0.04)] ${
        isSims ? "border border-[#E5EAF1] rounded-xl" : "border border-[#BAE6FD] rounded-xl"
      }`}
    >
      <div
        className={`${isCompact ? "px-4 py-3" : "px-5 py-4"} flex flex-wrap items-center justify-between gap-3 ${
          isSims
            ? "bg-white border-b border-[#E5EAF1]"
            : "bg-gradient-to-r from-[#EAF6FF] via-[#F2F9FF] to-white border-b border-[#CDE6FE]"
        }`}
      >
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className={`text-base font-bold ${isSims ? "text-[#16365C]" : "text-[#0C4A6E]"}`}>{title}</h2>
            {moduleTag && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  isSims ? "border" : "font-mono text-white bg-[#0284C7]"
                }`}
                style={
                  isSims
                    ? { backgroundColor: palette.soft, borderColor: palette.softBorder, color: palette.text }
                    : undefined
                }
              >
                {moduleTag}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {headerRight && (
          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
          </div>
        )}
      </div>
      <div className={noPadding ? "" : isCompact ? "p-4" : "p-5"}>{children}</div>
    </section>
  );
}

function foldVietnamese(input: string): string {
  return input
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export function matchesVietnameseSearch(
  parts: Array<string | number | null | undefined>,
  query: string
): boolean {
  const q = query.trim();
  if (!q) return true;
  const foldedQuery = foldVietnamese(q);
  return parts.some((p) => {
    if (p === null || p === undefined) return false;
    return foldVietnamese(String(p)).includes(foldedQuery);
  });
}

export function cleanMojibakeDisplay(text?: string | null): string {
  if (!text) return "";
  return text
    .normalize("NFC")
    .replace(
      /B[^\s]*i t\?p [^\s]*n t\?p H[^\s]*m s\? b\?c hai & B\?t phuong tr[^\s]*nh b\?c hai/g,
      "Bài tập ôn tập Hàm số bậc hai & Bất phương trình bậc hai"
    );
}

export interface FilterSelectOption {
  value: string;
  label: string;
}

export interface FilterSelectConfig {
  id: string;
  value: string;
  onChange: (next: string) => void;
  options: FilterSelectOption[];
  ariaLabel?: string;
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Tìm kiếm nhanh...",
  selects = [],
  resultCount,
  totalCount,
  onReset,
  className = "mb-4",
}: {
  searchValue: string;
  onSearchChange: (next: string) => void;
  searchPlaceholder?: string;
  selects?: FilterSelectConfig[];
  resultCount?: number;
  totalCount?: number;
  onReset?: () => void;
  className?: string;
}) {
  const { settings } = useUiTheme();
  const isEnterprise = settings.stylePreset === "SIMS_MODERN";
  const hasActiveFilter =
    searchValue.trim().length > 0 || selects.some((s) => s.value !== "" && s.value !== "ALL");

  return (
    <div
      className={`p-3 rounded-xl flex flex-wrap items-center justify-between gap-2.5 ${
        isEnterprise
          ? "bg-[#F8FAFD] border border-[#E5EAF1]"
          : "bg-[#F0F8FF] border border-[#BAE6FD]"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        <span
          className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-[10px] ${
            isEnterprise
              ? "text-[#16365C] bg-white border border-[#E5EAF1]"
              : "text-white bg-[#0284C7]"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1677D2]" />
          Bộ lọc
        </span>

        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search
            className={`w-3.5 h-3.5 absolute left-3 top-2.5 pointer-events-none ${
              isEnterprise ? "text-slate-400" : "text-[#0284C7]"
            }`}
          />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className={`w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm rounded-[10px] bg-white text-slate-900 placeholder:text-slate-400 border ${
              isEnterprise
                ? "border-[#E5EAF1] focus:border-[#1677D2]"
                : "border-[#93C5FD] focus:border-[#0284C7]"
            }`}
          />
        </div>

        {selects.map((sel) => {
          const isFiltered = sel.value !== "" && sel.value !== "ALL";
          return (
            <select
              key={sel.id}
              aria-label={sel.ariaLabel || sel.id}
              value={sel.value}
              onChange={(e) => sel.onChange(e.target.value)}
              className={`px-3 py-1.5 text-xs sm:text-sm border rounded-[10px] font-medium cursor-pointer transition-colors ${
                isFiltered
                  ? "bg-[#1677D2] text-white border-[#1677D2]"
                  : isEnterprise
                    ? "bg-white text-[#16365C] border-[#E5EAF1] hover:border-[#1677D2]/50"
                    : "bg-white text-[#0C4A6E] border-[#93C5FD] hover:bg-[#F0F9FF] hover:border-[#38BDF8]"
              }`}
            >
              {sel.options.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
                  {opt.label}
                </option>
              ))}
            </select>
          );
        })}

        {hasActiveFilter && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-semibold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Xóa lọc
          </button>
        )}
      </div>

      {resultCount !== undefined && totalCount !== undefined && (
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
            isEnterprise
              ? "bg-white border border-[#E5EAF1] text-slate-600"
              : "bg-[#0369A1] text-white"
          }`}
        >
          Hiển thị{" "}
          <strong className={`font-mono ${isEnterprise ? "text-[#1677D2]" : "text-[#FDE047]"}`}>
            {resultCount}
          </strong>{" "}
          / <span className="font-mono">{totalCount}</span> mục
        </span>
      )}
    </div>
  );
}
