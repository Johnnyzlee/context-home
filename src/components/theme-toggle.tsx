"use client";
import { useTranslations } from "@/lib/i18n/client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";

const THEME_STORAGE_KEY = "context-home-theme";

type Theme = "light" | "dark";

function getCurrentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme: Theme, persist: boolean) {
  const root = document.documentElement;

  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;

  if (persist) {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
}

type ThemeToggleProps = {
  showLabel?: boolean;
};

export function ThemeToggle({ showLabel = false }: ThemeToggleProps) {
  const tr = useTranslations();
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = (event: MediaQueryListEvent) => {
      if (localStorage.getItem(THEME_STORAGE_KEY)) {
        return;
      }

      const nextTheme = event.matches ? "dark" : "light";
      applyTheme(nextTheme, false);
    };

    media.addEventListener("change", handleSystemChange);
    return () => media.removeEventListener("change", handleSystemChange);
  }, []);

  const toggleTheme = () => {
    const nextTheme = getCurrentTheme() === "dark" ? "light" : "dark";
    applyTheme(nextTheme, true);
  };

  return (
    <button
      className={`icon-button${showLabel ? " icon-button-labeled" : ""}`}
      type="button"
      onClick={toggleTheme}
      aria-label={tr("Toggle light or dark theme")}
      title={tr("Toggle light or dark theme")}
    >
      <Moon className="theme-icon-light" aria-hidden="true" />
      <Sun className="theme-icon-dark" aria-hidden="true" />
      {showLabel ? (
        <>
          <span className="theme-label-light">{tr("Light")}</span>
          <span className="theme-label-dark">{tr("Dark")}</span>
        </>
      ) : null}
    </button>
  );
}
