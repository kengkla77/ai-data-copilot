"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileScan,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { InvoiceStatus } from "@prisma/client";
import {
  saveParsedInvoiceAction,
  type InvoiceLineItem,
  type InvoiceSummary,
} from "@/actions/invoices";
import { useLanguage } from "@/components/i18n/language-provider";
import type { ParsedInvoiceOutput } from "@/lib/ai/schemas";

const EXPENSE_CATEGORIES = [
  "Cloud & Infrastructure",
  "Software & SaaS",
  "Hardware & Equipment",
  "Office & Utilities",
  "Professional Services",
  "Marketing & Agency",
  "Logistics & Travel",
  "Food & Beverage",
  "Retail & Supplies",
  "Other",
] as const;

interface ParseDocApiSuccess {
  status: "pending_review";
  file: {
    name: string;
    mimeType: string;
    sizeBytes: number;
  };
  extracted: ParsedInvoiceOutput;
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

function formatMoney(value: string | number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "OVERDUE":
      return "bg-red-50 text-red-700 ring-red-600/20";
    case "ISSUED":
      return "bg-sky-50 text-sky-700 ring-sky-600/20";
    case "DRAFT":
      return "bg-slate-100 text-slate-600 ring-slate-500/20";
    default:
      return "bg-amber-50 text-amber-700 ring-amber-600/20";
  }
}

export function DocumentParserWorkspace({
  initialInvoices,
}: {
  initialInvoices: InvoiceSummary[];
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [invoices, setInvoices] = useState<InvoiceSummary[]>(initialInvoices);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(
    null
  );

  // Upload & Parse state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadedSampleHref, setLoadedSampleHref] = useState<string | null>(null);
  const [loadingSampleKey, setLoadingSampleKey] = useState<
    "th-pdf" | "en-jpg" | null
  >(null);
  const [hint, setHint] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseUsage, setParseUsage] = useState<
    ParseDocApiSuccess["usage"] | null
  >(null);

  // Editable review form state
  const [hasExtracted, setHasExtracted] = useState(false);
  const [vendorName, setVendorName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [totalAmount, setTotalAmount] = useState<string>("0");
  const [taxAmount, setTaxAmount] = useState<string>("0");
  const [category, setCategory] = useState<string>("Other");
  const [status, setStatus] = useState<InvoiceStatus>(InvoiceStatus.ISSUED);
  const [items, setItems] = useState<InvoiceLineItem[]>([]);

  // Save state
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const attachFile = (file: File | null, sampleHref: string | null = null) => {
    setParseError(null);
    setSaveMessage(null);
    setLoadedSampleHref(sampleHref);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (!file) {
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleLoadSample = async (sampleKey: "th-pdf" | "en-jpg") => {
    if (loadingSampleKey || isParsing) return;

    const sampleConfig =
      sampleKey === "th-pdf"
        ? {
            url: "/samples/sample-tax-invoice-th.pdf",
            fileName: "sample-tax-invoice-th.pdf",
            mimeType: "application/pdf",
          }
        : {
            url: "/samples/sample-receipt-en.jpg",
            fileName: "sample-receipt-en.jpg",
            mimeType: "image/jpeg",
          };

    setLoadingSampleKey(sampleKey);
    setParseError(null);
    setSaveMessage(null);

    try {
      const response = await fetch(sampleConfig.url);
      if (!response.ok) {
        throw new Error(`Failed to fetch sample (${response.status})`);
      }
      const blob = await response.blob();
      const file = new File([blob], sampleConfig.fileName, {
        type: sampleConfig.mimeType,
      });
      attachFile(file, sampleConfig.url);
    } catch (error) {
      setParseError(
        error instanceof Error
          ? error.message
          : "Unable to load sample document."
      );
    } finally {
      setLoadingSampleKey(null);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    attachFile(file);
  };

  const handleParseDocument = async () => {
    if (!selectedFile || isParsing) return;

    setIsParsing(true);
    setParseError(null);
    setSaveMessage(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (hint.trim()) {
        formData.append("hint", hint.trim());
      }

      const res = await fetch("/api/parse-doc", {
        method: "POST",
        body: formData,
      });

      const payload = await res.json();

      if (!res.ok) {
        setParseError(
          payload?.error?.message ?? "Failed to extract fields from document."
        );
        return;
      }

      const parsed = payload as ParseDocApiSuccess;
      setHasExtracted(true);
      setParseUsage(parsed.usage);
      setVendorName(parsed.extracted.vendorName);
      setInvoiceDate(parsed.extracted.invoiceDate ?? "");
      setTotalAmount(String(parsed.extracted.totalAmount));
      setTaxAmount(String(parsed.extracted.taxAmount));
      setCategory(parsed.extracted.category || "Other");
      setItems(parsed.extracted.items);
      setInvoiceNumber("");
      setStatus(InvoiceStatus.ISSUED);
    } catch (error) {
      setParseError(
        error instanceof Error
          ? error.message
          : "Network error while contacting /api/parse-doc."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleItemChange = (
    index: number,
    field: keyof InvoiceLineItem,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === "description") {
          return { ...item, description: value };
        }
        const numeric = Number(value) || 0;
        const updated = { ...item, [field]: numeric };
        if (field === "quantity" || field === "unitPrice") {
          updated.total = Number(
            (updated.quantity * updated.unitPrice).toFixed(2)
          );
        }
        return updated;
      })
    );
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { description: "", quantity: 1, unitPrice: 0, total: 0 },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveToDatabase = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    setSaveMessage(null);

    try {
      const cleanedItems = items
        .filter((item) => item.description.trim().length > 0)
        .map((item) => ({
          description: item.description.trim(),
          quantity: Number(item.quantity) || 0,
          unitPrice: Number(item.unitPrice) || 0,
          total: Number(item.total) || 0,
        }));

      const result = await saveParsedInvoiceAction({
        vendorName: vendorName.trim(),
        invoiceNumber: invoiceNumber.trim() || undefined,
        invoiceDate: invoiceDate.trim() || null,
        totalAmount: Number(totalAmount) || 0,
        taxAmount: Number(taxAmount) || 0,
        category: category.trim() || "Other",
        status,
        sourceFileName: selectedFile?.name,
        items: cleanedItems,
      });

      if (!result.ok) {
        setSaveMessage({ type: "error", text: result.error.message });
        return;
      }

      setInvoices((prev) => [result.data, ...prev]);
      setSaveMessage({
        type: "success",
        text: `Saved ${result.data.invoiceNumber} (${result.data.vendorName})`,
      });
      setHasExtracted(false);
      attachFile(null);
      setHint("");
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {t.documents.title}
            </h1>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
              {t.documents.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{t.documents.subtitle}</p>
        </div>
      </div>

      {/* Upload + Editable Review Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Drag-and-Drop Uploader */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <UploadCloud className="h-4 w-4 text-indigo-600" />
            {t.documents.step1Title}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
              onChange={(e) => attachFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />

            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Uploaded receipt preview"
                className="max-h-48 rounded-xl border border-slate-200 object-contain shadow-xs"
              />
            ) : selectedFile ? (
              <div className="flex flex-col items-center gap-2">
                <FileText className="h-10 w-10 text-indigo-600" />
                <p className="text-xs font-semibold text-slate-800">
                  {selectedFile.name}
                </p>
              </div>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100/70 text-indigo-600">
                  <FileScan className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  {t.documents.dropTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {t.documents.dropSubtitle}
                </p>
              </>
            )}
          </div>

          {/* 1-Click Sample Quick-Test Bar */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 space-y-2">
            <div className="text-[11px] font-semibold text-slate-600">
              {t.documents.sampleQuickTestLabel}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loadingSampleKey !== null || isParsing}
                onClick={() => void handleLoadSample("th-pdf")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50 cursor-pointer"
              >
                {loadingSampleKey === "th-pdf" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-rose-500" />
                )}
                {loadingSampleKey === "th-pdf"
                  ? t.documents.loadingSample
                  : t.documents.loadSampleThaiPdf}
              </button>

              <button
                type="button"
                disabled={loadingSampleKey !== null || isParsing}
                onClick={() => void handleLoadSample("en-jpg")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50 cursor-pointer"
              >
                {loadingSampleKey === "en-jpg" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5 text-sky-500" />
                )}
                {loadingSampleKey === "en-jpg"
                  ? t.documents.loadingSample
                  : t.documents.loadSampleEnglishJpg}
              </button>
            </div>
          </div>

          {selectedFile ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
              <span className="truncate font-medium text-slate-700">
                {selectedFile.name}
              </span>
              <div className="flex shrink-0 items-center gap-2.5">
                {loadedSampleHref ? (
                  <a
                    href={loadedSampleHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-500"
                  >
                    {t.documents.openPreview}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
                <span className="font-mono tabular-nums text-slate-500">
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="parse-hint"
              className="block text-xs font-medium text-slate-700"
            >
              {t.documents.hintLabel}
            </label>
            <input
              id="parse-hint"
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder={t.documents.hintPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {parseError ? (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          ) : null}

          <button
            type="button"
            disabled={!selectedFile || isParsing}
            onClick={() => void handleParseDocument()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
          >
            {isParsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t.documents.extractingBtn}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {t.documents.extractBtn}
              </>
            )}
          </button>

          {parseUsage ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 font-mono text-[11px] tabular-nums text-emerald-800">
              {t.documents.extractedVia} <strong>{parseUsage.model}</strong> •{" "}
              {parseUsage.totalTokens.toLocaleString("en-US")} {t.common.tokens}{" "}
              • ${parseUsage.costUsd.toFixed(5)} • {parseUsage.latencyMs} ms
            </div>
          ) : null}
        </div>

        {/* Right: Editable Extracted Invoice Form */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-indigo-600" />
              {t.documents.step2Title}
            </div>
            {hasExtracted ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                {t.documents.pendingReview}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setHasExtracted(true);
                  if (items.length === 0) {
                    setItems([
                      { description: "", quantity: 1, unitPrice: 0, total: 0 },
                    ]);
                  }
                }}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500 cursor-pointer"
              >
                {t.documents.enterManually}
              </button>
            )}
          </div>

          {saveMessage ? (
            <div
              className={`mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                saveMessage.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {saveMessage.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{saveMessage.text}</span>
            </div>
          ) : null}

          {!hasExtracted ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
              <Sparkles className="h-7 w-7 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                {t.documents.emptyTitle}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {t.documents.emptySubtitle}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSaveToDatabase} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.vendorName}
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g., บริษัท สยามเทค จำกัด"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.invoiceNumber}
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="INV-SCAN-20261206-..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.invoiceDate}
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.expenseCategory}
                  </label>
                  <select
                    value={
                      EXPENSE_CATEGORIES.includes(
                        category as (typeof EXPENSE_CATEGORIES)[number]
                      )
                        ? category
                        : "Other"
                    }
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.totalAmount}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t.documents.taxAmount}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              {/* Line Items Editor */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    {t.documents.lineItemsTitle} ({items.length})
                  </label>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    {t.common.addItem}
                  </button>
                </div>

                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2"
                    >
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          handleItemChange(idx, "description", e.target.value)
                        }
                        placeholder={t.documents.itemDescPlaceholder}
                        className="col-span-5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(idx, "quantity", e.target.value)
                        }
                        placeholder="Qty"
                        className="col-span-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.unitPrice}
                        onChange={(e) =>
                          handleItemChange(idx, "unitPrice", e.target.value)
                        }
                        placeholder="Unit Price"
                        className="col-span-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.total}
                        onChange={(e) =>
                          handleItemChange(idx, "total", e.target.value)
                        }
                        placeholder="Total"
                        className="col-span-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="col-span-1 flex justify-center rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-600">
                    {t.common.status}:
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as InvoiceStatus)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                  >
                    <option value={InvoiceStatus.ISSUED}>ISSUED</option>
                    <option value={InvoiceStatus.PAID}>PAID</option>
                    <option value={InvoiceStatus.DRAFT}>DRAFT</option>
                    <option value={InvoiceStatus.OVERDUE}>OVERDUE</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t.documents.savingBtn}
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      {t.documents.saveToDb}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Saved Invoices Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t.documents.savedListTitle} ({invoices.length})
            </h2>
            <p className="text-xs text-slate-500">
              {t.documents.savedListSubtitle}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-8 px-4 py-3" />
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.documents.colInvoiceNo}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.documents.colVendor}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.documents.colIssueDate}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.documents.colVat}
                </th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600">
                  {t.documents.colTotal}
                </th>
                <th className="px-4 py-3 font-semibold text-slate-600">
                  {t.documents.colStatus}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {invoices.map((inv) => {
                const isExpanded = expandedInvoiceId === inv.id;
                return (
                  <tr
                    key={inv.id}
                    onClick={() =>
                      setExpandedInvoiceId(isExpanded ? null : inv.id)
                    }
                    className="cursor-pointer transition hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3 text-slate-400">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-900">
                      {inv.invoiceNumber}
                      {isExpanded && inv.items.length > 0 ? (
                        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 font-sans text-[11px] font-normal text-slate-600">
                          {inv.category ? (
                            <div className="font-semibold text-indigo-700">
                              {t.documents.categoryLabel}: {inv.category}
                            </div>
                          ) : null}
                          {inv.items.map((item, idx) => (
                            <div key={idx}>
                              • {item.description} ({item.quantity} &times;{" "}
                              {formatMoney(item.unitPrice)} ={" "}
                              {formatMoney(item.total)} THB)
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      <div className="font-medium">{inv.vendorName}</div>
                      {inv.category ? (
                        <div className="text-[11px] text-slate-400">
                          {inv.category}
                        </div>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {inv.issueDate}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {formatMoney(inv.vatAmount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                      {formatMoney(inv.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${getStatusBadgeClass(inv.status)}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
