"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  ArrowRight,
  Database,
  FileSearch,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  credentialsLoginAction,
  demoLoginAction,
  type LoginFormState,
} from "@/actions/auth";
import { useLanguage } from "@/components/i18n/language-provider";

function DemoButton({
  label,
  sublabel,
  variant = "primary",
}: {
  label: string;
  sublabel: string;
  variant?: "primary" | "secondary";
}) {
  const { pending } = useFormStatus();

  if (variant === "secondary") {
    return (
      <button
        type="submit"
        disabled={pending}
        className="w-full flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-60 cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">{label}</div>
            <div className="text-xs text-slate-500">{sublabel}</div>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 text-slate-400" />
      </button>
    );
  }

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full flex items-center justify-between rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-600 px-5 py-4 text-left text-white shadow-lg shadow-indigo-600/20 transition hover:from-indigo-500 hover:to-blue-500 disabled:opacity-70 cursor-pointer"
    >
      <div className="flex items-center gap-3.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
          {pending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Sparkles className="h-5 w-5" />
          )}
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight">{label}</div>
          <div className="text-xs text-indigo-100">{sublabel}</div>
        </div>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0" />
    </button>
  );
}

function CredentialsSubmitButton({
  signInLabel,
  signingInLabel,
}: {
  signInLabel: string;
  signingInLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {signingInLabel}
        </>
      ) : (
        signInLabel
      )}
    </button>
  );
}

const initialState: LoginFormState = { error: null };

export function LoginCard({
  callbackUrl,
  urlError,
}: {
  callbackUrl?: string;
  urlError?: string;
}) {
  const { t } = useLanguage();
  const [state, formAction] = useActionState(
    credentialsLoginAction,
    initialState
  );

  const errorMessage =
    state.error ??
    (urlError === "demo_user_not_seeded"
      ? t.login.demoNotSeededError
      : urlError);

  return (
    <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 lg:grid-cols-12">
      {/* Left Portfolio Showcase Panel */}
      <div className="relative flex flex-col justify-between bg-slate-950 p-8 text-white lg:col-span-5 lg:p-10">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            {t.login.badge}
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t.login.title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {t.login.subtitlePrefix}{" "}
              <span className="font-medium text-white">Gemini 3.5 Flash-Lite</span>{" "}
              {t.login.subtitleMiddle}{" "}
              <span className="font-medium text-white">MySQL 8.0</span>{" "}
              {t.login.subtitleSuffix}
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  {t.login.feature1Title}
                </p>
                <p className="text-xs text-slate-400">{t.login.feature1Desc}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  {t.login.feature2Title}
                </p>
                <p className="text-xs text-slate-400">{t.login.feature2Desc}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <FileSearch className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  {t.login.feature3Title}
                </p>
                <p className="text-xs text-slate-400">{t.login.feature3Desc}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-800 pt-4 text-xs text-slate-400">
          Next.js 16 App Router • Prisma ORM • MySQL 8.0 • @google/genai
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex flex-col justify-center p-8 lg:col-span-7 lg:p-10">
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {t.login.welcomeTitle}
            </h2>
            <p className="text-sm text-slate-500">{t.login.welcomeSubtitle}</p>
          </div>

          {errorMessage ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          ) : null}

          {/* Prominent 1-Click Demo Login */}
          <div className="space-y-3">
            <form action={demoLoginAction}>
              <input type="hidden" name="role" value="DEMO_USER" />
              {callbackUrl ? (
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
              ) : null}
              <DemoButton
                label={t.login.demoBtnTitle}
                sublabel={t.login.demoBtnSubtitle}
                variant="primary"
              />
            </form>

            <form action={demoLoginAction}>
              <input type="hidden" name="role" value="ADMIN" />
              {callbackUrl ? (
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
              ) : null}
              <DemoButton
                label={t.login.adminBtnTitle}
                sublabel={t.login.adminBtnSubtitle}
                variant="secondary"
              />
            </form>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 text-slate-400">
                {t.login.orCredentials}
              </span>
            </div>
          </div>

          <form action={formAction} className="space-y-4">
            {callbackUrl ? (
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-medium text-slate-700"
              >
                {t.login.emailLabel}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="demo@copilot.demo"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-700"
              >
                {t.login.passwordLabel}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <CredentialsSubmitButton
              signInLabel={t.login.signInBtn}
              signingInLabel={t.login.signingInBtn}
            />

            <p className="text-center text-xs text-slate-400">
              {t.login.seededHintLabel}: <code>demo@copilot.demo</code> /{" "}
              <code>Demo@2026!</code> • <code>admin@copilot.demo</code> /{" "}
              <code>Admin@2026!</code>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
