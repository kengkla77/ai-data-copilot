import "server-only";
import {
  GoogleGenAI,
  type ContentListUnion,
  type GenerateContentConfig,
} from "@google/genai";
import type { z } from "zod";
import { getServerEnv } from "@/lib/env";

const globalForGemini = globalThis as unknown as {
  geminiClient: GoogleGenAI | undefined;
};

/**
 * Default model for structured Text-to-SQL and Multimodal document extraction.
 * Can be overridden at runtime via `GEMINI_MODEL` in `.env`.
 */
export const GEMINI_FLASH_MODEL =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

export interface ModelPricingPerMillion {
  inputUsd: number;
  outputUsd: number;
}

/**
 * Standard Gemini Developer API paid-tier pricing (USD per 1M tokens)
 * used for estimating `AiUsageLog.cost`.
 */
export const GEMINI_MODEL_PRICING: Record<string, ModelPricingPerMillion> = {
  "gemini-3.5-flash-lite": { inputUsd: 0.3, outputUsd: 2.5 },
  "gemini-3.6-flash": { inputUsd: 0.5, outputUsd: 2.5 },
  "gemini-3.8-flash": { inputUsd: 0.75, outputUsd: 3.75 },
};

const DEFAULT_FALLBACK_PRICING: ModelPricingPerMillion = {
  inputUsd: 0.3,
  outputUsd: 2.5,
};

/**
 * Estimates USD cost for a Gemini API call (6-decimal precision matching
 * Prisma `AiUsageLog.cost` @db.Decimal(10, 6)).
 */
export function calculateGeminiCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const pricing = GEMINI_MODEL_PRICING[model] ?? DEFAULT_FALLBACK_PRICING;
  const inputCost = (promptTokens / 1_000_000) * pricing.inputUsd;
  const outputCost = (completionTokens / 1_000_000) * pricing.outputUsd;
  return Number((inputCost + outputCost).toFixed(6));
}

/**
 * Lazily returns the singleton `@google/genai` client.
 * Throws a clear error if `GEMINI_API_KEY` has not been configured yet.
 */
export function getGeminiClient(): GoogleGenAI {
  if (globalForGemini.geminiClient) {
    return globalForGemini.geminiClient;
  }

  const { GEMINI_API_KEY } = getServerEnv();
  if (!GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Set GEMINI_API_KEY in your .env file before invoking Gemini models."
    );
  }

  const client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

  if (process.env.NODE_ENV !== "production") {
    globalForGemini.geminiClient = client;
  }

  return client;
}

export function getDefaultGeminiModel(): string {
  return (
    process.env.GEMINI_MODEL?.trim() ||
    getServerEnv().GEMINI_MODEL ||
    "gemini-3.5-flash-lite"
  );
}

export interface GeminiUsageMetrics {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
}

export interface GeminiGenerationResult extends GeminiUsageMetrics {
  text: string;
}

export interface GenerateTextParams {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "text/plain" | "application/json";
}

/**
 * Thin instrumented wrapper around `ai.models.generateContent` that captures
 * exact token usage, estimated USD cost, and latency for `AiUsageLog`.
 */
export async function generateGeminiText(
  params: GenerateTextParams
): Promise<GeminiGenerationResult> {
  const ai = getGeminiClient();
  const model = params.model ?? getDefaultGeminiModel();

  const config: GenerateContentConfig = {
    systemInstruction: params.systemInstruction,
    temperature: params.temperature ?? 0.1,
    maxOutputTokens: params.maxOutputTokens ?? 2048,
    responseMimeType: params.responseMimeType,
  };

  const startedAt = performance.now();
  const response = await ai.models.generateContent({
    model,
    contents: params.prompt,
    config,
  });
  const latencyMs = Math.round(performance.now() - startedAt);

  const promptTokens = response.usageMetadata?.promptTokenCount ?? 0;
  const completionTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
  const totalTokens =
    response.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens;
  const costUsd = calculateGeminiCostUsd(model, promptTokens, completionTokens);

  return {
    text: response.text ?? "",
    model,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd,
    latencyMs,
  };
}

export interface GenerateStructuredParams<T> {
  contents: ContentListUnion;
  systemInstruction?: string;
  responseJsonSchema: Record<string, unknown>;
  schema: z.ZodType<T>;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface GeminiStructuredResult<T> extends GeminiUsageMetrics {
  data: T;
  rawText: string;
}

/**
 * Invokes Gemini with Structured Outputs (`responseMimeType: "application/json"`
 * + `responseJsonSchema`), validates the parsed JSON against a Zod schema, and
 * returns typed data alongside full usage/cost/latency metrics.
 */
export async function generateGeminiStructured<T>(
  params: GenerateStructuredParams<T>
): Promise<GeminiStructuredResult<T>> {
  const ai = getGeminiClient();
  const model = params.model ?? getDefaultGeminiModel();

  const config: GenerateContentConfig = {
    systemInstruction: params.systemInstruction,
    temperature: params.temperature ?? 0.1,
    maxOutputTokens: params.maxOutputTokens ?? 2048,
    responseMimeType: "application/json",
    responseJsonSchema: params.responseJsonSchema,
  };

  const startedAt = performance.now();
  const response = await ai.models.generateContent({
    model,
    contents: params.contents,
    config,
  });
  const latencyMs = Math.round(performance.now() - startedAt);

  const promptTokens = response.usageMetadata?.promptTokenCount ?? 0;
  const completionTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
  const totalTokens =
    response.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens;
  const costUsd = calculateGeminiCostUsd(model, promptTokens, completionTokens);

  const rawText = (response.text ?? "").trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty structured response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Gemini structured output was not valid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const data = params.schema.parse(parsedJson);

  return {
    data,
    rawText,
    model,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd,
    latencyMs,
  };
}
