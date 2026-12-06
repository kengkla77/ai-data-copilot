"use client";

import {
  Activity,
  Clock,
  Cpu,
  DollarSign,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AiLogStatus } from "@prisma/client";
import { useLanguage } from "@/components/i18n/language-provider";
import {
  UsageCharts,
  type FeatureUsageBreakdown,
  type LatencySeriesPoint,
} from "./usage-charts";

export interface SerializedUsageLogRow {
  id: string;
  createdAt: string;
  userName: string;
  userRole: string;
  feature: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  latencyMs: number;
  status: AiLogStatus;
  errorMessage: string | null;
}

export interface AdminUsageDashboardData {
  totalCalls: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  successCount: number;
  blockedCount: number;
  errorCount: number;
  successRate: number;
  byFeature: FeatureUsageBreakdown[];
  latencySeries: LatencySeriesPoint[];
  recentLogs: SerializedUsageLogRow[];
}

function getLogStatusClass(status: AiLogStatus): string {
  switch (status) {
    case AiLogStatus.SUCCESS:
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case AiLogStatus.BLOCKED:
      return "bg-amber-50 text-amber-700 ring-amber-600/20";
    case AiLogStatus.ERROR:
      return "bg-red-50 text-red-700 ring-red-600/20";
  }
}

export function AdminUsageClient({ data }: { data: AdminUsageDashboardData }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {t.admin.title}
            </h1>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {t.admin.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{t.admin.subtitle}</p>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.admin.totalTokens}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {data.totalTokens.toLocaleString("en-US")}
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {t.admin.promptLabel}:{" "}
            {data.totalPromptTokens.toLocaleString("en-US")} •{" "}
            {t.admin.completionLabel}:{" "}
            {data.totalCompletionTokens.toLocaleString("en-US")}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.admin.estimatedSpend}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            ${data.totalCostUsd.toFixed(5)}
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {t.admin.totalInvocationsPrefix}{" "}
            {data.totalCalls.toLocaleString("en-US")}{" "}
            {t.admin.totalInvocationsSuffix}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.admin.avgLatency}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {data.avgLatencyMs.toLocaleString("en-US")} ms
          </div>
          <p className="mt-1 text-xs text-slate-500">{t.admin.avgLatencySub}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.admin.reliability}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              {data.blockedCount > 0 ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <Activity className="h-4 w-4" />
              )}
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {data.successRate}%
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {data.successCount} {t.admin.okLabel} • {data.blockedCount}{" "}
            {t.admin.blockedLabel} • {data.errorCount} {t.admin.errorsLabel}
          </p>
        </div>
      </div>

      {/* Recharts Visualizations */}
      <UsageCharts
        byFeature={data.byFeature}
        latencySeries={data.latencySeries}
      />

      {/* Feature Breakdown Summary Strip */}
      <div className="grid gap-4 md:grid-cols-3">
        {data.byFeature.map((item) => (
          <div
            key={item.feature}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                {item.feature}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {item.calls} {t.admin.callsSuffix}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div>
                <div className="text-[11px] text-slate-400">
                  {t.common.tokens}
                </div>
                <div className="font-mono font-semibold text-slate-800">
                  {(item.promptTokens + item.completionTokens).toLocaleString(
                    "en-US"
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {t.admin.costLabel}
                </div>
                <div className="font-mono font-semibold text-slate-800">
                  ${item.costUsd.toFixed(5)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {t.admin.avgLatency}
                </div>
                <div className="font-mono font-semibold text-slate-800">
                  {item.avgLatencyMs} ms
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent AI Calls Log Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {t.admin.recentCallsTitle} ({data.recentLogs.length})
          </h2>
          <p className="text-xs text-slate-500">{t.admin.recentCallsSub}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.admin.colTimestamp}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.admin.colUser}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.admin.colFeature}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.admin.colModel}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.admin.colPrompt}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.admin.colCompletion}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.admin.colCost}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.admin.colLatency}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.admin.colStatus}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {data.recentLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-500">
                    {log.createdAt}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-medium text-slate-800">
                      {log.userName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {log.userRole}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-indigo-700">
                    {log.feature}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                    {log.model}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                    {log.promptTokens.toLocaleString("en-US")}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                    {log.completionTokens.toLocaleString("en-US")}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-medium text-slate-900">
                    ${log.costUsd.toFixed(6)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                    {log.latencyMs.toLocaleString("en-US")} ms
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      title={log.errorMessage ?? undefined}
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${getLogStatusClass(log.status)}`}
                    >
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
