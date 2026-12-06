"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FileScan,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { useLanguage } from "@/components/i18n/language-provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import type { SessionUser } from "@/lib/auth/session";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function SidebarNav({
  user,
  demoMode = false,
  children,
}: {
  user: SessionUser;
  demoMode?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    {
      href: "/",
      label: t.nav.overview,
      description: t.nav.overviewDesc,
      icon: LayoutDashboard,
      exact: true,
    },
    {
      href: "/copilot",
      label: t.nav.copilot,
      description: t.nav.copilotDesc,
      icon: Sparkles,
      exact: false,
    },
    {
      href: "/documents",
      label: t.nav.documents,
      description: t.nav.documentsDesc,
      icon: FileScan,
      exact: false,
    },
    {
      href: "/admin/usage",
      label: t.nav.adminUsage,
      description: t.nav.adminUsageDesc,
      icon: BarChart3,
      exact: false,
    },
  ] as const;

  const isActive = (href: string, exact: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">
              {t.common.appShortName}
            </div>
            <div className="text-[11px] text-slate-400">
              {t.common.appTagline}
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5 px-3 py-4">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {t.nav.workspace}
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                active
                  ? "bg-indigo-600/20 text-white ring-1 ring-inset ring-indigo-500/40"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? "text-indigo-400"
                    : "text-slate-400 group-hover:text-slate-200"
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{item.label}</div>
                <div className="truncate text-[11px] text-slate-400">
                  {item.description}
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Sidebar Language Toggle & Guardrail Status */}
      <div className="space-y-3 px-4 pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-slate-400">
            Language / ภาษา
          </span>
          <LanguageToggle variant="dark" />
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <div className="min-w-0">
            <div className="font-medium text-emerald-200">
              {t.common.guardActive}
            </div>
            <div className="truncate text-[10px] text-emerald-300/80">
              {t.common.guardSub}
            </div>
          </div>
        </div>
      </div>

      {/* User Profile & Logout */}
      <div className="border-t border-slate-800 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-indigo-300 ring-1 ring-slate-700">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide ${
              user.role === "ADMIN"
                ? "bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/30"
                : "bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/30"
            }`}
          >
            {user.role}
          </span>

          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.common.signOut}
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Top Utility Header (Mobile menu + TH|EN switcher on all viewports) */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
              {t.common.menu}
            </button>

            <span className="hidden text-xs font-medium text-slate-500 lg:inline-flex lg:items-center lg:gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {t.common.guardActive} ({t.common.guardSub})
            </span>

            {demoMode ? (
              <span
                title={t.common.demoSandboxTooltip}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
              >
                <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="truncate max-w-[180px] sm:max-w-none">
                  {t.common.demoSandboxBadge}
                </span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <LanguageToggle variant="light" />
            <span
              className={`hidden rounded-full px-2.5 py-0.5 text-[10px] font-semibold sm:inline-flex ${
                user.role === "ADMIN"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sky-100 text-sky-800"
              }`}
            >
              {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
