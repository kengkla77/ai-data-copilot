"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLanguage } from "@/components/i18n/language-provider";

export interface FeatureUsageBreakdown {
  feature: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  avgLatencyMs: number;
}

export interface LatencySeriesPoint {
  label: string;
  feature: string;
  latencyMs: number;
  costUsd: number;
  totalTokens: number;
}

export function UsageCharts({
  byFeature,
  latencySeries,
}: {
  byFeature: FeatureUsageBreakdown[];
  latencySeries: LatencySeriesPoint[];
}) {
  const { t } = useLanguage();

  if (byFeature.length === 0 && latencySeries.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Token Breakdown by Feature */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            {t.admin.tokenChartTitle}
          </h2>
          <p className="text-xs text-slate-500">{t.admin.tokenChartSub}</p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={byFeature}
              margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="feature"
                tick={{ fontSize: 11, fill: "#475569" }}
              />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar
                dataKey="promptTokens"
                name={t.admin.promptLegend}
                stackId="tokens"
                fill="#4f46e5"
                radius={[0, 0, 4, 4]}
              />
              <Bar
                dataKey="completionTokens"
                name={t.admin.completionLegend}
                stackId="tokens"
                fill="#0ea5e9"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Latency Trend Across Recent Calls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            {t.admin.latencyChartTitle}
          </h2>
          <p className="text-xs text-slate-500">{t.admin.latencyChartSub}</p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={latencySeries}
              margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit="ms" />
              <Tooltip
                formatter={(val) => [
                  `${Number(val).toLocaleString()} ms`,
                  t.admin.colLatency,
                ]}
              />
              <Line
                type="monotone"
                dataKey="latencyMs"
                name={t.admin.colLatency}
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#10b981" }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
