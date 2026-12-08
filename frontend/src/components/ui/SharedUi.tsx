import React from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";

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
      return "bg-[#1D4ED8] text-white border-[#1E3A8A]";
    case "VICE_PRINCIPAL":
      return "bg-[#0284C7] text-white border-[#075985]";
    case "SCHOOL_ADMIN":
      return "bg-[#7C3AED] text-white border-[#4C1D95]";
    case "HEAD_OF_DEPT":
      return "bg-[#4F46E5] text-white border-[#312E81]";
    case "HOMEROOM_TEACHER":
      return "bg-[#0D9488] text-white border-[#134E4A]";
    case "SUBJECT_TEACHER":
      return "bg-[#0369A1] text-white border-[#082F49]";
    case "STUDENT":
      return "bg-[#059669] text-white border-[#064E3B]";
    case "PARENT":
      return "bg-[#D97706] text-white border-[#78350F]";
    case "REGISTRAR":
      return "bg-[#CFFAFE] text-[#155E75] border-[#06B6D4]";
    case "CLERK_SEAL":
      return "bg-[#FFE4E6] text-[#9F1239] border-[#F43F5E]";
    case "ACCOUNTANT":
      return "bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]";
    case "SCHOOL_NURSE":
      return "bg-[#FCE7F3] text-[#9D174D] border-[#EC4899]";
    case "ASSET_MANAGER":
      return "bg-[#E0E7FF] text-[#312E81] border-[#6366F1]";
    default:
      return "bg-[#E2E8F0] text-slate-800 border-slate-400";
  }
}

export function StatusBadge({ code, customLabel }: { code?: string | null; customLabel?: string }) {
  const mapped = (code && STATUS_MAP[code]) || {
    label: customLabel || code || "Đang cập nhật",
    tone: "neutral" as const,
  };

  const toneClasses: Record<string, string> = {
    success: "bg-[#D1FAE5] text-[#064E3B] border-[#34D399]",
    warning: "bg-[#FEF3C7] text-[#78350F] border-[#FBBF24]",
    danger: "bg-[#FEE2E2] text-[#7F1D1D] border-[#F87171]",
    info: "bg-[#DBEAFE] text-[#1E3A8A] border-[#60A5FA]",
    neutral: "bg-[#E2E8F0] text-slate-800 border-slate-400",
  };

  const dotClasses: Record<string, string> = {
    success: "bg-[#059669]",
    warning: "bg-[#D97706]",
    danger: "bg-[#DC2626]",
    info: "bg-[#2563EB]",
    neutral: "bg-slate-600",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 shadow-2xs ${toneClasses[mapped.tone]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClasses[mapped.tone]}`} />
      {customLabel || mapped.label}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#E0F2FE] via-[#F0F9FF] to-white border-2 border-[#7DD3FC] shadow-2xs mb-6">
      <div>
        <h1 className="text-xl font-extrabold text-[#0C4A6E] tracking-tight">{title}</h1>
        <p className="text-sm text-slate-700 font-medium mt-1 max-w-3xl">{description}</p>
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
  const TAB_ACCENTS = [
    {
      inactive: "bg-[#E0F2FE] text-[#0C4A6E] border-[#38BDF8] hover:bg-[#BAE6FD] hover:border-[#0284C7]",
      active: "bg-[#0284C7] text-white border-[#075985] shadow-md ring-2 ring-[#7DD3FC]",
      badgeInactive: "bg-[#0284C7] text-white",
      badgeActive: "bg-white text-[#075985]",
    },
    {
      inactive: "bg-[#EEF2FF] text-[#312E81] border-[#818CF8] hover:bg-[#E0E7FF] hover:border-[#4F46E5]",
      active: "bg-[#4F46E5] text-white border-[#312E81] shadow-md ring-2 ring-[#A5B4FC]",
      badgeInactive: "bg-[#4F46E5] text-white",
      badgeActive: "bg-white text-[#312E81]",
    },
    {
      inactive: "bg-[#D1FAE5] text-[#064E3B] border-[#34D399] hover:bg-[#A7F3D0] hover:border-[#059669]",
      active: "bg-[#059669] text-white border-[#064E3B] shadow-md ring-2 ring-[#6EE7B7]",
      badgeInactive: "bg-[#059669] text-white",
      badgeActive: "bg-white text-[#064E3B]",
    },
    {
      inactive: "bg-[#FEF3C7] text-[#78350F] border-[#FBBF24] hover:bg-[#FDE68A] hover:border-[#D97706]",
      active: "bg-[#D97706] text-white border-[#78350F] shadow-md ring-2 ring-[#FCD34D]",
      badgeInactive: "bg-[#D97706] text-white",
      badgeActive: "bg-white text-[#78350F]",
    },
    {
      inactive: "bg-[#F3E8FF] text-[#4C1D95] border-[#A78BFA] hover:bg-[#E9D5FF] hover:border-[#7C3AED]",
      active: "bg-[#7C3AED] text-white border-[#4C1D95] shadow-md ring-2 ring-[#C4B5FD]",
      badgeInactive: "bg-[#7C3AED] text-white",
      badgeActive: "bg-white text-[#4C1D95]",
    },
    {
      inactive: "bg-[#CCFBF1] text-[#134E4A] border-[#2DD4BF] hover:bg-[#99F6E4] hover:border-[#0D9488]",
      active: "bg-[#0D9488] text-white border-[#134E4A] shadow-md ring-2 ring-[#5EEAD4]",
      badgeInactive: "bg-[#0D9488] text-white",
      badgeActive: "bg-white text-[#134E4A]",
    },
  ];

  return (
    <div
      role="tablist"
      className="inline-flex flex-wrap items-center gap-2.5 p-2.5 rounded-2xl bg-white border-2 border-[#93C5FD] shadow-xs mb-6"
    >
      {tabs.map((t, idx) => {
        const isSelected = active === t.id;
        const pal = TAB_ACCENTS[idx % TAB_ACCENTS.length];
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border-2 transition-all cursor-pointer ${
              isSelected ? pal.active : pal.inactive
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && Number(t.badge) > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono leading-none ${
                  isSelected ? pal.badgeActive : pal.badgeInactive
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
  return (
    <section className="bg-white border-2 border-[#93C5FD] rounded-2xl overflow-hidden shadow-xs">
      <div className="px-5 py-4 bg-gradient-to-r from-[#E0F2FE] via-[#EEF7FF] to-[#F8FBFF] border-b-2 border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-extrabold text-[#0C4A6E]">{title}</h2>
            {moduleTag && (
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold font-mono text-white bg-[#0284C7] border border-[#075985] shadow-2xs">
                {moduleTag}
              </span>
            )}
          </div>
          {subtitle && <p className="text-sm text-slate-700 font-medium mt-0.5">{subtitle}</p>}
        </div>
        {headerRight && (
          <div className="px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#60A5FA] shadow-2xs flex flex-wrap items-center gap-2">
            {headerRight}
          </div>
        )}
      </div>
      <div className={noPadding ? "" : "p-5"}>{children}</div>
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
  const hasActiveFilter =
    searchValue.trim().length > 0 || selects.some((s) => s.value !== "" && s.value !== "ALL");

  return (
    <div
      className={`p-3.5 rounded-xl bg-[#E0F2FE]/80 border-2 border-[#60A5FA] flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#0284C7] border border-[#075985] px-2.5 py-1.5 rounded-lg shadow-2xs">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Bộ lọc
        </span>

        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#0284C7] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border-2 border-[#60A5FA] focus:border-[#0284C7] rounded-lg bg-white text-slate-900 font-semibold placeholder:text-slate-500 shadow-2xs"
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
              className={`px-3 py-1.5 text-xs sm:text-sm border-2 rounded-lg font-bold cursor-pointer shadow-2xs transition-colors ${
                isFiltered
                  ? "bg-[#1D4ED8] text-white border-[#1E3A8A]"
                  : "bg-white text-[#0C4A6E] border-[#60A5FA] hover:bg-[#F0F9FF] hover:border-[#0284C7]"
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
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-[#B91C1C] bg-[#FEE2E2] hover:bg-[#DC2626] hover:text-white text-[#991B1B] text-xs font-bold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Xóa lọc
          </button>
        )}
      </div>

      {resultCount !== undefined && totalCount !== undefined && (
        <span className="px-3.5 py-1.5 rounded-full bg-[#0369A1] border-2 border-[#075985] text-xs text-white font-bold shrink-0 shadow-2xs">
          Hiển thị <strong className="text-[#FDE047] font-mono">{resultCount}</strong> /{" "}
          <span className="font-mono">{totalCount}</span> mục
        </span>
      )}
    </div>
  );
}
