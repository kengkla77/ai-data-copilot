"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  FileScan,
  FileText,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";

export interface OverviewDatasetCard {
  id: string;
  name: string;
  description: string | null;
  sourceFileName: string;
  rowCount: number;
}

export interface OverviewMetricsData {
  userFirstName: string;
  salesCount: number;
  completedRevenue: number;
  invoiceCount: number;
  overdueCount: number;
  overdueTotal: number;
  totalAiQueries: number;
  totalTokens: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  datasets: OverviewDatasetCard[];
}

function formatThb(value: number): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(value);
}

export function OverviewClient({ data }: { data: OverviewMetricsData }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {t.overview.sectionTag}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t.overview.welcomePrefix} {data.userFirstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.overview.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/copilot"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500"
          >
            <Sparkles className="h-4 w-4" />
            {t.overview.launchCopilot}
          </Link>
          <Link
            href="/documents"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <FileScan className="h-4 w-4 text-indigo-600" />
            {t.overview.parseDocument}
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.kpiSales}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Database className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {data.salesCount.toLocaleString("en-US")}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {t.overview.kpiSalesSubPrefix} {data.datasets.length}{" "}
            {t.overview.kpiSalesSubSuffix}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.kpiInvoices}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {data.invoiceCount.toLocaleString("en-US")}
          </div>
          <p className="mt-1 text-xs tabular-nums text-amber-600">
            {data.overdueCount} {t.overview.kpiInvoicesOverdue} (
            {formatThb(data.overdueTotal)})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.kpiAiQueries}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {data.totalAiQueries.toLocaleString("en-US")}
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {data.totalTokens.toLocaleString("en-US")} {t.common.tokens} •{" "}
            {t.overview.kpiAvg} {data.avgLatencyMs} ms • $
            {data.totalCostUsd.toFixed(4)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.kpiRevenue}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatThb(data.completedRevenue)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {t.overview.kpiRevenueSub}
          </p>
        </div>
      </div>

      {/* How It Works / Architecture Highlights */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-950 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold">
                  {t.overview.archTitle}
                </h2>
                <p className="text-xs text-slate-400">
                  {t.overview.archSubtitle}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              {t.overview.archBadge}
            </span>
          </div>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[11px] text-white">
                1
              </span>
              {t.overview.step1Title}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {t.overview.step1Desc}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] text-white">
                2
              </span>
              {t.overview.step2Title}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {t.overview.step2Desc}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-[11px] text-white">
                3
              </span>
              {t.overview.step3Title}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {t.overview.step3Desc}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-[11px] text-white">
                4
              </span>
              {t.overview.step4Title}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {t.overview.step4Desc}
            </p>
          </div>
        </div>
      </section>

      {/* Seeded Datasets Quick Access */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t.overview.datasetsTitle}
            </h2>
            <p className="text-xs text-slate-500">
              {t.overview.datasetsSubtitle}
            </p>
          </div>
          <Link
            href="/admin/usage"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            <Cpu className="h-3.5 w-3.5" />
            {t.overview.viewTelemetry}
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {data.datasets.map((dataset) => (
            <div
              key={dataset.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                    {dataset.id}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {dataset.rowCount.toLocaleString("en-US")} {t.common.rows}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  {dataset.name}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {dataset.description ?? dataset.sourceFileName}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="truncate text-[11px] text-slate-400">
                  {dataset.sourceFileName}
                </span>
                <Link
                  href={`/copilot?datasetId=${encodeURIComponent(dataset.id)}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                >
                  {t.overview.analyzeInCopilot}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
