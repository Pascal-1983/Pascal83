"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

export function ThemeToggle({ inline = false }: { inline?: boolean }) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(current);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pascal83-theme", next);
    setTheme(next);
  }

  const dark = theme === "dark";
  return <button
    type="button"
    className={`theme-toggle${inline ? " theme-toggle-inline" : ""}`}
    onClick={toggle}
    aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
    title={dark ? "Switch to light mode" : "Switch to dark mode"}
  >
    <span className="theme-toggle-icon">{dark ? <Sun size={20} /> : <Moon size={20} />}</span>
    <span className="theme-toggle-label">{dark ? "Light" : "Dark"}</span>
  </button>;
}
