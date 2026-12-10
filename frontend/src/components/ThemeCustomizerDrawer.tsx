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
      <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-sm bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: palette.primary }}
            >
              <Palette className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tùy biến giao diện</h2>
              <p className="text-xs text-slate-500">Áp dụng tức thì · Giữ nguyên 100% chức năng</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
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
                    title: "SIMS Sáng hiện đại (Mặc định)",
                    desc: "Giao diện sáng tinh gọn, lời chào tên người dùng, thẻ pastel & biểu đồ trực quan.",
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
                        ? "border-[#2563EB] bg-[#EFF6FF]/70 ring-1 ring-[#2563EB]/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                        {opt.title}
                      </span>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{opt.desc}</p>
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
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] font-bold"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium"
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
                        ? "border-slate-900 bg-slate-50 font-bold"
                        : "border-slate-200 bg-white hover:border-slate-300 font-medium"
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
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] font-bold"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">Hiện thanh nút lối tắt nhanh</div>
                <div className="text-[11px] text-slate-500">Các phím mở nhanh phân hệ ngay trên Tổng quan</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showQuickActionBar}
                onChange={(e) => updateSettings({ showQuickActionBar: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">Thu gọn thanh Menu trái</div>
                <div className="text-[11px] text-slate-500">Mở rộng tối đa diện tích bảng dữ liệu</div>
              </div>
              <input
                type="checkbox"
                checked={settings.sidebarCollapsed}
                onChange={(e) => updateSettings({ sidebarCollapsed: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mặc định SIMS
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
            style={{ backgroundColor: palette.primary }}
          >
            Áp dụng &amp; Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
