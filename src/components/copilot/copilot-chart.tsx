"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartType } from "@/lib/ai/schemas";

const CHART_PALETTE = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

function toNumeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatCompactNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(0)}K`;
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatFullNumber(value: unknown): string {
  const num = toNumeric(value);
  if (num === null) return String(value ?? "");
  return num.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function resolveColumnKey(
  columns: string[],
  requested: string | null,
  preferNumeric: boolean,
  rows: Record<string, unknown>[]
): string | null {
  if (requested) {
    const exact = columns.find((col) => col === requested);
    if (exact) return exact;
    const ci = columns.find(
      (col) => col.toLowerCase() === requested.toLowerCase()
    );
    if (ci) return ci;
  }

  if (rows.length === 0) return columns[0] ?? null;

  const sample = rows[0];
  if (preferNumeric) {
    const numericCol = columns.find((col) => toNumeric(sample[col]) !== null);
    return numericCol ?? null;
  }

  const labelCol = columns.find((col) => toNumeric(sample[col]) === null);
  return labelCol ?? columns[0] ?? null;
}

export interface CopilotChartProps {
  chartType: ChartType;
  xAxis: string | null;
  yAxis: string | null;
  columns: string[];
  rows: Record<string, unknown>[];
}

export function CopilotChart({
  chartType,
  xAxis,
  yAxis,
  columns,
  rows,
}: CopilotChartProps) {
  if (rows.length === 0 || chartType === "table") {
    return null;
  }

  // KPI Card Mode (1 row or explicit kpi chartType)
  if (chartType === "kpi" || (rows.length === 1 && columns.length <= 4)) {
    const row = rows[0];
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {columns.map((col) => (
          <div
            key={col}
            className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-white p-4"
          >
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {col.replace(/_/g, " ")}
            </div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatFullNumber(row[col])}
            </div>
          </div>
        ))}
      </div>
    );
  }

  const xKey = resolveColumnKey(columns, xAxis, false, rows);
  const yKey = resolveColumnKey(columns, yAxis, true, rows);

  if (!xKey || !yKey) {
    return null;
  }

  const chartData = rows.slice(0, 30).map((row) => {
    const rawLabel = row[xKey];
    const labelStr =
      rawLabel === null || rawLabel === undefined ? "N/A" : String(rawLabel);
    return {
      ...row,
      __label: labelStr.length > 26 ? `${labelStr.slice(0, 24)}…` : labelStr,
      __fullLabel: labelStr,
      __value: toNumeric(row[yKey]) ?? 0,
    };
  });

  if (chartType === "pie") {
    const pieData = chartData.slice(0, 10);
    return (
      <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="__value"
              nameKey="__label"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={104}
              paddingAngle={2}
            >
              {pieData.map((_, idx) => (
                <Cell
                  key={`slice-${idx}`}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(val) => [
                formatFullNumber(val),
                yKey.replace(/_/g, " "),
              ]}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === "line") {
    return (
      <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 20, left: 10, bottom: 20 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="__label"
              tick={{ fontSize: 11, fill: "#475569" }}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#475569" }}
              tickFormatter={(val) => formatCompactNumber(Number(val))}
            />
            <Tooltip
              formatter={(val) => [
                formatFullNumber(val),
                yKey.replace(/_/g, " "),
              ]}
              labelFormatter={(_label, payload) =>
                String(payload?.[0]?.payload?.__fullLabel ?? "")
              }
            />
            <Line
              type="monotone"
              dataKey="__value"
              name={yKey.replace(/_/g, " ")}
              stroke="#4f46e5"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#4f46e5" }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === "area") {
    return (
      <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 20, left: 10, bottom: 20 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="__label"
              tick={{ fontSize: 11, fill: "#475569" }}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#475569" }}
              tickFormatter={(val) => formatCompactNumber(Number(val))}
            />
            <Tooltip
              formatter={(val) => [
                formatFullNumber(val),
                yKey.replace(/_/g, " "),
              ]}
              labelFormatter={(_label, payload) =>
                String(payload?.[0]?.payload?.__fullLabel ?? "")
              }
            />
            <Area
              type="monotone"
              dataKey="__value"
              name={yKey.replace(/_/g, " ")}
              stroke="#4f46e5"
              fill="#6366f1"
              fillOpacity={0.18}
              strokeWidth={2.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Default: Bar Chart
  return (
    <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="__label"
            tick={{ fontSize: 11, fill: "#475569" }}
            interval={0}
            angle={chartData.length > 6 ? -18 : 0}
            textAnchor={chartData.length > 6 ? "end" : "middle"}
            height={chartData.length > 6 ? 55 : 30}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#475569" }}
            tickFormatter={(val) => formatCompactNumber(Number(val))}
          />
          <Tooltip
            formatter={(val) => [
              formatFullNumber(val),
              yKey.replace(/_/g, " "),
            ]}
            labelFormatter={(_label, payload) =>
              String(payload?.[0]?.payload?.__fullLabel ?? "")
            }
          />
          <Bar
            dataKey="__value"
            name={yKey.replace(/_/g, " ")}
            radius={[6, 6, 0, 0]}
          >
            {chartData.map((_, idx) => (
              <Cell
                key={`bar-${idx}`}
                fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
