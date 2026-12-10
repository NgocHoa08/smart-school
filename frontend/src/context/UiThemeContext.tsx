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
    label: "Enterprise Blue (#1677D2)",
    primary: "#1677D2",
    hover: "#1261AD",
    soft: "#EDF5FD",
    softBorder: "#C8E0F8",
    text: "#1677D2",
    ring: "rgba(22, 119, 210, 0.24)",
  },
  OCEAN_TEAL: {
    key: "OCEAN_TEAL",
    label: "Navy Authority (#16365C)",
    primary: "#16365C",
    hover: "#0F2744",
    soft: "#EEF3F9",
    softBorder: "#C5D4E8",
    text: "#16365C",
    ring: "rgba(22, 54, 92, 0.24)",
  },
  INDIGO: {
    key: "INDIGO",
    label: "Tím Chàm (#4F46E5)",
    primary: "#4F46E5",
    hover: "#4338CA",
    soft: "#EEF2FF",
    softBorder: "#C7D2FE",
    text: "#4338CA",
    ring: "rgba(79, 70, 229, 0.24)",
  },
  EMERALD: {
    key: "EMERALD",
    label: "Xanh Lục (#059669)",
    primary: "#059669",
    hover: "#047857",
    soft: "#ECFDF5",
    softBorder: "#A7F3D0",
    text: "#047857",
    ring: "rgba(5, 150, 105, 0.24)",
  },
};

const STORAGE_KEY = "ths_ui_theme_v4";

const DEFAULT_SETTINGS: UiThemeSettings = {
  stylePreset: "SIMS_MODERN",
  sidebarMode: "CLEAN_LIGHT",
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
        parsed?.sidebarMode === "NAVY_DARK" || parsed?.sidebarMode === "AUTO_BY_ROLE"
          ? parsed.sidebarMode
          : "CLEAN_LIGHT",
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
    root.style.setProperty("--bg-paper", settings.stylePreset === "SIMS_MODERN" ? "#F5F7FB" : "#F4F9FF");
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
