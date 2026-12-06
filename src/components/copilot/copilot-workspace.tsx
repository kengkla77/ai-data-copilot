"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BarChart2,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Database,
  Download,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Table as TableIcon,
} from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import type { ChartType } from "@/lib/ai/schemas";
import { CopilotChart } from "./copilot-chart";

export interface CopilotDatasetOption {
  id: string;
  name: string;
  description: string | null;
  rowCount: number;
  sourceFileName: string;
}

interface ChatApiSuccess {
  sessionId: string;
  messageId: string;
  datasetId: string;
  sql: string;
  modelSql: string;
  summary: string;
  chart: {
    chartType: ChartType;
    xAxis: string | null;
    yAxis: string | null;
  };
  data: {
    columns: string[];
    rows: Record<string, unknown>[];
    rowCount: number;
    appliedLimit: number;
    executionTimeMs: number;
  };
  usage: {
    logId: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
    latencyMs: number;
  };
}

interface CopilotTurn {
  id: string;
  question: string;
  datasetId: string;
  status: "loading" | "success" | "error";
  response?: ChatApiSuccess;
  error?: {
    code: string;
    message: string;
    generatedSql?: string;
  };
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") {
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  const str = String(value);
  if (/^-?\d+\.\d{2}$/.test(str)) {
    return Number(str).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return str;
}

function downloadCsv(columns: string[], rows: Record<string, unknown>[]) {
  const escapeCsv = (val: unknown) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = columns.map(escapeCsv).join(",");
  const body = rows
    .map((row) => columns.map((col) => escapeCsv(row[col])).join(","))
    .join("\n");

  const blob = new Blob([`\uFEFF${header}\n${body}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `copilot-query-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function CopilotResponseCard({ response }: { response: ChatApiSuccess }) {
  const { t } = useLanguage();
  const [sqlOpen, setSqlOpen] = useState(false);
  const [showScopedSql, setShowScopedSql] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chartOverride, setChartOverride] = useState<ChartType | "auto">(
    "auto"
  );

  const activeChartType: ChartType =
    chartOverride === "auto" ? response.chart.chartType : chartOverride;
  const displayedSql = showScopedSql ? response.sql : response.modelSql;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(displayedSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {/* Natural Language Summary */}
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm leading-relaxed text-slate-800">
            {response.summary}
          </p>

          {/* Execution & Telemetry Pills */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              {t.copilot.verifiedBadge}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono tabular-nums">
              {response.data.rowCount} {t.common.rows} •{" "}
              {response.data.executionTimeMs} ms SQL
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono tabular-nums">
              {response.usage.model} • {response.usage.totalTokens}{" "}
              {t.common.tokens} • ${response.usage.costUsd.toFixed(5)} •{" "}
              {response.usage.latencyMs} ms
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Generated SQL */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
        <button
          type="button"
          onClick={() => setSqlOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-200 transition hover:bg-slate-900 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            {sqlOpen ? (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-400" />
            )}
            <Code2 className="h-4 w-4 text-indigo-400" />
            {t.copilot.viewGeneratedSql}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            LIMIT {response.data.appliedLimit} • {t.copilot.datasetScopedNote}
          </span>
        </button>

        {sqlOpen ? (
          <div className="border-t border-slate-800 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowScopedSql(false)}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    !showScopedSql
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {t.copilot.modelSqlTab}
                </button>
                <button
                  type="button"
                  onClick={() => setShowScopedSql(true)}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    showScopedSql
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {t.copilot.scopedSqlTab}
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    {t.common.copied}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {t.common.copy}
                  </>
                )}
              </button>
            </div>

            <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-slate-900/90 p-3 font-mono text-xs leading-relaxed text-emerald-300">
              {displayedSql}
            </pre>
          </div>
        ) : null}
      </div>

      {/* Chart Switcher + Auto-rendered Recharts Visualization */}
      {response.data.rows.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <BarChart2 className="h-4 w-4 text-indigo-600" />
              {t.copilot.visualization}
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium uppercase text-indigo-700">
                {activeChartType}
              </span>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              {(["auto", "bar", "line", "pie", "table"] as const).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setChartOverride(mode)}
                    className={`rounded-md px-2 py-1 font-medium capitalize transition cursor-pointer ${
                      chartOverride === mode
                        ? "bg-white text-indigo-600 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {mode}
                  </button>
                )
              )}
            </div>
          </div>

          <CopilotChart
            chartType={activeChartType}
            xAxis={response.chart.xAxis}
            yAxis={response.chart.yAxis}
            columns={response.data.columns}
            rows={response.data.rows}
          />
        </div>
      ) : null}

      {/* Data Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <TableIcon className="h-4 w-4 text-slate-500" />
            {t.copilot.queryResults} ({response.data.rowCount} {t.common.rows})
          </div>

          {response.data.rows.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                downloadCsv(response.data.columns, response.data.rows)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {t.common.exportCsv}
            </button>
          ) : null}
        </div>

        {response.data.rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            {t.copilot.zeroRows}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  {response.data.columns.map((col) => (
                    <th
                      key={col}
                      className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-slate-600"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {response.data.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-slate-50/70">
                    {response.data.columns.map((col) => (
                      <td
                        key={col}
                        className="whitespace-nowrap px-3.5 py-2 text-slate-700"
                      >
                        {formatCellValue(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function CopilotWorkspace({
  datasets,
  initialDatasetId,
}: {
  datasets: CopilotDatasetOption[];
  initialDatasetId?: string;
}) {
  const { t } = useLanguage();
  const defaultDatasetId =
    datasets.find((d) => d.id === initialDatasetId)?.id ??
    datasets[0]?.id ??
    "";

  const [selectedDatasetId, setSelectedDatasetId] =
    useState<string>(defaultDatasetId);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<CopilotTurn[]>([]);
  const [isSending, setIsSending] = useState(false);

  const selectedDataset = datasets.find((d) => d.id === selectedDatasetId);

  const handleDatasetChange = (nextDatasetId: string) => {
    setSelectedDatasetId(nextDatasetId);
    setSessionId(undefined);
    setTurns([]);
  };

  const handleNewChat = () => {
    setSessionId(undefined);
    setTurns([]);
    setInput("");
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || !selectedDatasetId || isSending) return;

    const turnId = `turn-${Date.now()}`;
    setInput("");
    setIsSending(true);
    setTurns((prev) => [
      ...prev,
      {
        id: turnId,
        question,
        datasetId: selectedDatasetId,
        status: "loading",
      },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          datasetId: selectedDatasetId,
          sessionId,
        }),
      });

      const payload = await res.json();

      if (!res.ok) {
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === turnId
              ? {
                  ...turn,
                  status: "error",
                  error: {
                    code: payload?.error?.code ?? "REQUEST_FAILED",
                    message:
                      payload?.error?.message ??
                      "Failed to execute AI Text-to-SQL query.",
                    generatedSql: payload?.generatedSql,
                  },
                }
              : turn
          )
        );
        return;
      }

      const data = payload as ChatApiSuccess;
      setSessionId(data.sessionId);
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                status: "success",
                response: data,
              }
            : turn
        )
      );
    } catch (error) {
      setTurns((prev) =>
        prev.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                status: "error",
                error: {
                  code: "NETWORK_ERROR",
                  message:
                    error instanceof Error
                      ? error.message
                      : "Network error while contacting /api/chat.",
                },
              }
            : turn
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div className="space-y-6">
      {/* Header & Dataset Selector */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {t.copilot.title}
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              Gemini 3.5 Flash-Lite
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{t.copilot.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Database className="h-4 w-4 shrink-0 text-indigo-600" />
            <label htmlFor="dataset-select" className="sr-only">
              {t.copilot.selectDatasetLabel}
            </label>
            <select
              id="dataset-select"
              value={selectedDatasetId}
              onChange={(e) => handleDatasetChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.id} • {ds.rowCount} {t.common.rows})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.common.newChat}
          </button>
        </div>
      </div>

      {/* Suggested Sample Questions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
          <span className="text-xs font-semibold text-slate-700">
            {t.copilot.sampleQuestionsTitle}
          </span>
          {selectedDataset ? (
            <span className="font-mono text-[11px] text-slate-400">
              dataset_id = &apos;{selectedDataset.id}&apos;
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {t.copilot.sampleQuestions.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={isSending || !selectedDatasetId}
              onClick={() => void sendQuestion(sample)}
              className="rounded-full border border-indigo-200 bg-indigo-50/50 px-3.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100/70 disabled:opacity-50 cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="space-y-6">
        {turns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">
              {t.copilot.readyPrefix} {selectedDataset?.name ?? ""}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {t.copilot.readySubtitle}
            </p>
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-3">
              {/* User Question Bubble */}
              <div className="flex justify-end">
                <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-3 text-sm text-white shadow-xs">
                  {turn.question}
                </div>
              </div>

              {/* Assistant Loading / Response / Error */}
              {turn.status === "loading" ? (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-xs">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>{t.copilot.thinkingText}</span>
                </div>
              ) : null}

              {turn.status === "error" && turn.error ? (
                <div className="space-y-2 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      {t.copilot.blockedPrefix} ({turn.error.code})
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-red-700">
                    {turn.error.message}
                  </p>
                  {turn.error.generatedSql ? (
                    <pre className="overflow-x-auto rounded-lg bg-red-950/90 p-3 font-mono text-xs text-red-100">
                      {turn.error.generatedSql}
                    </pre>
                  ) : null}
                </div>
              ) : null}

              {turn.status === "success" && turn.response ? (
                <CopilotResponseCard response={turn.response} />
              ) : null}
            </div>
          ))
        )}
      </div>

      {/* Chat Prompt Input */}
      <form
        onSubmit={handleSubmit}
        className="sticky bottom-4 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-lg shadow-slate-200/70"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isSending || !selectedDatasetId}
            placeholder={t.copilot.inputPlaceholder}
            className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim() || !selectedDatasetId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {t.copilot.askBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
