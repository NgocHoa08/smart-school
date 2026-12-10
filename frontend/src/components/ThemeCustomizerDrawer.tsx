import React from "react";
import { Check, LayoutGrid, Moon, Palette, RotateCcw, Sparkles, Sun, X } from "lucide-react";
import {
  ACCENT_PALETTES,
  useUiTheme,
  type AccentThemeKey,
  type DensityMode,
  type SidebarThemeMode,
  type UiStylePreset,
} from "../context/UiThemeContext";

export function ThemeCustomizerDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, palette, updateSettings, resetSettings } = useUiTheme();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Tùy biến giao diện">
      <div className="fixed inset-0 bg-[#16365C]/25 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-sm bg-white h-full border-l border-[#E5EAF1] shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between gap-2 bg-[#F8FAFD]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-[10px] text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: palette.primary }}
            >
              <Palette className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#16365C]">Tùy biến giao diện</h2>
              <p className="text-xs text-[#64748B]">Áp dụng tức thì · Giữ nguyên 100% chức năng</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#526580] cursor-pointer"
            aria-label="Đóng bảng tùy biến"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 1. Kiểu giao diện tổng thể */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">1. Phong cách giao diện</div>
            <div className="grid grid-cols-1 gap-2.5">
              {(
                [
                  {
                    id: "SIMS_MODERN" as UiStylePreset,
                    title: "Enterprise SaaS Hiện đại (Mặc định)",
                    desc: "Thiết kế doanh nghiệp chuẩn #1677D2 / #16365C, thẻ số liệu & biểu đồ trực quan.",
                  },
                  {
                    id: "CLASSIC_COLORFUL" as UiStylePreset,
                    title: "Trường học số Cổ điển",
                    desc: "Thanh menu nhiều màu nổi bật theo từng phân hệ quen thuộc.",
                  },
                ] as const
              ).map((opt) => {
                const active = settings.stylePreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-card-btn="true"
                    onClick={() => updateSettings({ stylePreset: opt.id })}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? "border-[#1677D2] bg-[#EDF5FD]/80 ring-1 ring-[#1677D2]/20"
                        : "border-[#E5EAF1] bg-white hover:border-[#C8D5E6]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#16365C] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#1677D2]" />
                        {opt.title}
                      </span>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#1677D2] text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#526580] mt-1 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Màu thanh Menu bên trái */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">2. Màu thanh Menu trái</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "CLEAN_LIGHT" as SidebarThemeMode, label: "Trắng sáng", icon: Sun },
                  { id: "AUTO_BY_ROLE" as SidebarThemeMode, label: "Theo vai trò", icon: LayoutGrid },
                  { id: "NAVY_DARK" as SidebarThemeMode, label: "Navy đậm", icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = settings.sidebarMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ sidebarMode: opt.id })}
                    className={`p-2.5 rounded-xl border text-center cursor-pointer transition-colors flex flex-col items-center gap-1.5 ${
                      active
                        ? "border-[#1677D2] bg-[#EDF5FD] text-[#1677D2] font-bold"
                        : "border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#526580] font-medium"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Màu chủ đạo */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">3. Màu chủ đạo (Accent)</div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(ACCENT_PALETTES) as AccentThemeKey[]).map((key) => {
                const item = ACCENT_PALETTES[key];
                const active = settings.accent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateSettings({ accent: key })}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      active
                        ? "border-[#16365C] bg-[#F5F7FB] font-bold"
                        : "border-[#E5EAF1] bg-white hover:border-[#C8D5E6] font-medium"
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-white"
                      style={{ backgroundColor: item.primary }}
                    >
                      {active && <Check className="w-3 h-3" />}
                    </span>
                    <span className="text-xs text-slate-800 truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Mật độ & Nút lối tắt */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">4. Bố cục &amp; Nút thao tác</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "COMFORTABLE" as DensityMode, label: "Thoáng rộng" },
                  { id: "COMPACT" as DensityMode, label: "Gọn gàng" },
                ] as const
              ).map((d) => {
                const active = settings.density === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => updateSettings({ density: d.id })}
                    className={`py-2 px-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                      active
                        ? "border-[#1677D2] bg-[#EDF5FD] text-[#1677D2] font-bold"
                        : "border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#526580] font-medium"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-[10px] border border-[#E5EAF1] bg-[#F8FAFD] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#16365C]">Hiện thanh nút lối tắt nhanh</div>
                <div className="text-[11px] text-[#64748B]">Các phím mở nhanh phân hệ ngay trên Tổng quan</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showQuickActionBar}
                onChange={(e) => updateSettings({ showQuickActionBar: e.target.checked })}
                className="w-4 h-4 accent-[#1677D2] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-[10px] border border-[#E5EAF1] bg-[#F8FAFD] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#16365C]">Thu gọn thanh Menu trái</div>
                <div className="text-[11px] text-[#64748B]">Mở rộng tối đa diện tích bảng dữ liệu</div>
              </div>
              <input
                type="checkbox"
                checked={settings.sidebarCollapsed}
                onChange={(e) => updateSettings({ sidebarCollapsed: e.target.checked })}
                className="w-4 h-4 accent-[#1677D2] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="p-4 border-t border-[#E5EAF1] bg-[#F8FAFD] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-xs font-semibold text-[#16365C] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mặc định Enterprise
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[10px] text-white text-xs font-bold cursor-pointer"
            style={{ backgroundColor: palette.primary }}
          >
            Áp dụng &amp; Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
