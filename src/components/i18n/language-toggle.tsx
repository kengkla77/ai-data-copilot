"use client";

import { Globe } from "lucide-react";
import { useLanguage } from "./language-provider";

export function LanguageToggle({
  variant = "light",
}: {
  variant?: "light" | "dark";
}) {
  const { locale, setLocale } = useLanguage();

  const containerClass =
    variant === "dark"
      ? "inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-semibold"
      : "inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-0.5 text-[11px] font-semibold shadow-xs";

  const activeClass =
    variant === "dark"
      ? "bg-indigo-600 text-white"
      : "bg-indigo-600 text-white shadow-xs";

  const inactiveClass =
    variant === "dark"
      ? "text-slate-400 hover:text-white"
      : "text-slate-500 hover:text-slate-900";

  return (
    <div
      className={containerClass}
      role="group"
      aria-label="Language switcher (Thai / English)"
    >
      <Globe
        className={`ml-2 h-3.5 w-3.5 shrink-0 ${
          variant === "dark" ? "text-slate-400" : "text-slate-400"
        }`}
      />
      <button
        type="button"
        onClick={() => setLocale("th")}
        aria-pressed={locale === "th"}
        className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
          locale === "th" ? activeClass : inactiveClass
        }`}
      >
        TH
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        aria-pressed={locale === "en"}
        className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
          locale === "en" ? activeClass : inactiveClass
        }`}
      >
        EN
      </button>
    </div>
  );
}
