import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UiStylePreset = "SIMS_MODERN" | "CLASSIC_COLORFUL";
export type SidebarThemeMode = "AUTO_BY_ROLE" | "NAVY_DARK" | "CLEAN_LIGHT";
export type AccentThemeKey = "ROYAL_BLUE" | "OCEAN_TEAL" | "INDIGO" | "EMERALD";
export type DensityMode = "COMFORTABLE" | "COMPACT";

export interface UiThemeSettings {
  stylePreset: UiStylePreset;
  sidebarMode: SidebarThemeMode;
  accent: AccentThemeKey;
  density: DensityMode;
  showQuickActionBar: boolean;
  sidebarCollapsed: boolean;
}

export interface AccentPalette {
  key: AccentThemeKey;
  label: string;
  primary: string;
  hover: string;
  soft: string;
  softBorder: string;
  text: string;
  ring: string;
}

export const ACCENT_PALETTES: Record<AccentThemeKey, AccentPalette> = {
  ROYAL_BLUE: {
    key: "ROYAL_BLUE",
    label: "Xanh Royal (SIMS)",
    primary: "#2563EB",
    hover: "#1D4ED8",
    soft: "#EFF6FF",
    softBorder: "#BFDBFE",
    text: "#1D4ED8",
    ring: "rgba(37, 99, 235, 0.28)",
  },
  OCEAN_TEAL: {
    key: "OCEAN_TEAL",
    label: "Xanh Ngọc Dương",
    primary: "#0284C7",
    hover: "#0369A1",
    soft: "#E0F2FE",
    softBorder: "#7DD3FC",
    text: "#0369A1",
    ring: "rgba(2, 132, 199, 0.28)",
  },
  INDIGO: {
    key: "INDIGO",
    label: "Tím Chàm Hiện Đại",
    primary: "#4F46E5",
    hover: "#4338CA",
    soft: "#EEF2FF",
    softBorder: "#C7D2FE",
    text: "#4338CA",
    ring: "rgba(79, 70, 229, 0.28)",
  },
  EMERALD: {
    key: "EMERALD",
    label: "Xanh Lục Giáo Dục",
    primary: "#059669",
    hover: "#047857",
    soft: "#ECFDF5",
    softBorder: "#A7F3D0",
    text: "#047857",
    ring: "rgba(5, 150, 105, 0.28)",
  },
};

const STORAGE_KEY = "ths_ui_theme_v2";

const DEFAULT_SETTINGS: UiThemeSettings = {
  stylePreset: "SIMS_MODERN",
  sidebarMode: "AUTO_BY_ROLE",
  accent: "ROYAL_BLUE",
  density: "COMFORTABLE",
  showQuickActionBar: true,
  sidebarCollapsed: false,
};

interface UiThemeContextValue {
  settings: UiThemeSettings;
  palette: AccentPalette;
  updateSettings: (patch: Partial<UiThemeSettings>) => void;
  resetSettings: () => void;
  toggleStylePreset: () => void;
  resolveSidebarTone: (role?: string | null) => "NAVY_DARK" | "CLEAN_LIGHT";
}

const UiThemeContext = createContext<UiThemeContextValue | undefined>(undefined);

function loadStoredSettings(): UiThemeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      stylePreset: parsed?.stylePreset === "CLASSIC_COLORFUL" ? "CLASSIC_COLORFUL" : "SIMS_MODERN",
      sidebarMode:
        parsed?.sidebarMode === "NAVY_DARK" || parsed?.sidebarMode === "CLEAN_LIGHT"
          ? parsed.sidebarMode
          : "AUTO_BY_ROLE",
      accent: parsed?.accent && parsed.accent in ACCENT_PALETTES ? parsed.accent : "ROYAL_BLUE",
      density: parsed?.density === "COMPACT" ? "COMPACT" : "COMFORTABLE",
      showQuickActionBar: parsed?.showQuickActionBar !== false,
      sidebarCollapsed: Boolean(parsed?.sidebarCollapsed),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function UiThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UiThemeSettings>(() => loadStoredSettings());
  const palette = ACCENT_PALETTES[settings.accent] || ACCENT_PALETTES.ROYAL_BLUE;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    const root = document.documentElement;
    root.dataset.uiPreset = settings.stylePreset;
    root.dataset.uiDensity = settings.density;
    root.style.setProperty("--brand-primary", palette.primary);
    root.style.setProperty("--brand-primary-hover", palette.hover);
    root.style.setProperty("--brand-primary-text", palette.text);
    root.style.setProperty("--brand-primary-soft", palette.soft);
    root.style.setProperty("--bg-paper", settings.stylePreset === "SIMS_MODERN" ? "#F4F7FC" : "#F4F9FF");
  }, [settings, palette]);

  const updateSettings = useCallback((patch: Partial<UiThemeSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const toggleStylePreset = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      stylePreset: prev.stylePreset === "SIMS_MODERN" ? "CLASSIC_COLORFUL" : "SIMS_MODERN",
    }));
  }, []);

  const resolveSidebarTone = useCallback(
    (role?: string | null): "NAVY_DARK" | "CLEAN_LIGHT" => {
      if (settings.sidebarMode === "NAVY_DARK") return "NAVY_DARK";
      if (settings.sidebarMode === "CLEAN_LIGHT") return "CLEAN_LIGHT";
      return role === "STUDENT" || role === "PARENT" ? "CLEAN_LIGHT" : "NAVY_DARK";
    },
    [settings.sidebarMode]
  );

  return (
    <UiThemeContext.Provider
      value={{
        settings,
        palette,
        updateSettings,
        resetSettings,
        toggleStylePreset,
        resolveSidebarTone,
      }}
    >
      {children}
    </UiThemeContext.Provider>
  );
}

export function useUiTheme(): UiThemeContextValue {
  const ctx = useContext(UiThemeContext);
  if (!ctx) {
    throw new Error("useUiTheme phải được dùng bên trong <UiThemeProvider>");
  }
  return ctx;
}
