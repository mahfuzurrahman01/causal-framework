"use client";

import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className="theme-toggle"
      data-theme={theme}
      onClick={toggleTheme}
      aria-pressed={theme === "dark"}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      <span className="theme-toggle-glider" aria-hidden="true" />
      <span className={`theme-toggle-segment${theme === "dark" ? " active" : ""}`} aria-hidden="true">
        <Moon size={13} />
      </span>
      <span className={`theme-toggle-segment${theme === "light" ? " active" : ""}`} aria-hidden="true">
        <Sun size={13} />
      </span>
    </button>
  );
}
