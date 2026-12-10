import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, TrendingDown, TrendingUp, Minus, X } from "lucide-react";

export type StatCardTone = "primary" | "navy" | "emerald" | "amber" | "violet" | "rose";

const STAT_TONE_STYLES: Record<
  StatCardTone,
  { iconBg: string; iconText: string; trendUp: string; borderHover: string }
> = {
  primary: {
    iconBg: "bg-[#EDF5FD]",
    iconText: "text-[#1677D2]",
    trendUp: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    borderHover: "hover:border-[#1677D2]/50",
  },
  navy: {
    iconBg: "bg-[#EEF3F9]",
    iconText: "text-[#16365C]",
    trendUp: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    borderHover: "hover:border-[#16365C]/40",
  },
  emerald: {
    iconBg: "bg-[#ECFDF5]",
    iconText: "text-[#059669]",
    trendUp: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    borderHover: "hover:border-[#10B981]/50",
  },
  amber: {
    iconBg: "bg-[#FFFBEB]",
    iconText: "text-[#D97706]",
    trendUp: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    borderHover: "hover:border-[#F59E0B]/50",
  },
  violet: {
    iconBg: "bg-[#F5F3FF]",
    iconText: "text-[#6D28D9]",
    trendUp: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    borderHover: "hover:border-[#7C3AED]/40",
  },
  rose: {
    iconBg: "bg-[#FEF2F2]",
    iconText: "text-[#DC2626]",
    trendUp: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    borderHover: "hover:border-[#EF4444]/40",
  },
};

/**
 * Enterprise SaaS Statistic Card:
 * Surface #FFFFFF, Border #E5EAF1, Radius 12px, 8px spacing rhythm, subtle shadow, zero heavy gradients.
 */
export function StatCard({
  label,
  value,
  description,
  trendLabel,
  trendDirection = "up",
  icon: Icon,
  tone = "primary",
  onClick,
}: {
  label: string;
  value: string | number;
  description?: string;
  trendLabel?: string;
  trendDirection?: "up" | "down" | "neutral";
  icon: React.ComponentType<{ className?: string }>;
  tone?: StatCardTone;
  onClick?: () => void;
}) {
  const styles = STAT_TONE_STYLES[tone];
  const trendClass =
    trendDirection === "down"
      ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
      : trendDirection === "neutral"
        ? "bg-[#F5F7FB] text-[#475569] border-[#E5EAF1]"
        : styles.trendUp;

  const TrendIcon =
    trendDirection === "down" ? TrendingDown : trendDirection === "neutral" ? Minus : TrendingUp;

  const content = (
    <div className="flex flex-col gap-3 w-full">
      <div className="flex items-start justify-between gap-3">
        <div className={`w-10 h-10 rounded-[10px] ${styles.iconBg} ${styles.iconText} flex items-center justify-center shrink-0`}>
          <Icon className="w-5 h-5" />
        </div>
        {trendLabel && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${trendClass}`}
          >
            <TrendIcon className="w-3 h-3" />
            {trendLabel}
          </span>
        )}
      </div>

      <div>
        <div className="text-2xl font-bold text-[#16365C] font-mono tracking-tight leading-none">
          {typeof value === "number" ? value.toLocaleString("vi-VN") : value}
        </div>
        <div className="text-sm font-semibold text-slate-700 mt-1.5">{label}</div>
        {description && <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{description}</div>}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-card-btn="true"
        onClick={onClick}
        className={`text-left w-full p-4 rounded-xl bg-white border border-[#E5EAF1] ${styles.borderHover} shadow-[0_1px_2px_rgba(22,54,92,0.04)] hover:shadow-[0_4px_12px_-2px_rgba(22,54,92,0.08)] transition-all cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className="p-4 rounded-xl bg-white border border-[#E5EAF1] shadow-[0_1px_2px_rgba(22,54,92,0.04)]">
      {content}
    </div>
  );
}

export type EnterpriseButtonVariant = "primary" | "navy" | "secondary" | "ghost" | "danger";

export function EnterpriseButton({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: EnterpriseButtonVariant;
  size?: "sm" | "md";
}) {
  const variantCls: Record<EnterpriseButtonVariant, string> = {
    primary: "bg-[#1677D2] hover:bg-[#1261AD] border-[#1677D2] text-white",
    navy: "bg-[#16365C] hover:bg-[#0F2744] border-[#16365C] text-white",
    secondary: "bg-white hover:bg-[#F5F7FB] border-[#E5EAF1] text-[#16365C]",
    ghost: "bg-transparent hover:bg-[#F5F7FB] border-transparent text-slate-600 hover:text-[#16365C] !shadow-none",
    danger: "bg-[#FEF2F2] hover:bg-[#DC2626] border-[#FECACA] hover:border-[#DC2626] text-[#B91C1C] hover:text-white",
  };
  const sizeCls = size === "sm" ? "px-3 py-1.5 text-xs gap-1.5" : "px-4 py-2 text-xs sm:text-sm gap-2";

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center rounded-[10px] border font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${variantCls[variant]} ${sizeCls} ${className}`}
    >
      {children}
    </button>
  );
}

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function EnterpriseBreadcrumb({ items }: { items: BreadcrumbItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1.5">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            {item.to && !isLast ? (
              <Link to={item.to} className="hover:text-[#1677D2] font-medium transition-colors">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? "font-semibold text-[#16365C]" : "font-medium"}>{item.label}</span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function DataTableShell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`w-full overflow-x-auto rounded-xl border border-[#E5EAF1] bg-white ${className}`}>
      {children}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-10 px-6 text-center flex flex-col items-center justify-center">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-[#F5F7FB] border border-[#E5EAF1] text-slate-400 flex items-center justify-center mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <div className="text-sm font-semibold text-[#16365C]">{title}</div>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = "max-w-2xl",
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#16365C]/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} bg-white border border-[#E5EAF1] rounded-xl shadow-[0_16px_40px_-8px_rgba(22,54,92,0.22)] overflow-hidden flex flex-col max-h-[90vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5EAF1] flex items-start justify-between gap-4 bg-white">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#16365C] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-slate-500 hover:text-[#16365C] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-[#E5EAF1] bg-[#F8FAFD] flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
