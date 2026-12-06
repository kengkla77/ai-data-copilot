export {
  GEMINI_FLASH_MODEL,
  getGeminiClient,
  getDefaultGeminiModel,
  generateGeminiText,
  generateGeminiStructured,
  calculateGeminiCostUsd,
  GEMINI_MODEL_PRICING,
  type GeminiUsageMetrics,
  type GeminiGenerationResult,
  type GenerateTextParams,
  type GenerateStructuredParams,
  type GeminiStructuredResult,
  type ModelPricingPerMillion,
} from "./client";

export {
  ALLOWED_SCHEMA_DDL_SUMMARY,
  buildTextToSqlSystemPrompt,
  buildDatasetTextToSqlSystemPrompt,
  buildInvoiceExtractionSystemPrompt,
  buildAnswerSynthesisSystemPrompt,
  type DatasetSampleRow,
  type DatasetPromptContext,
} from "./prompts";

export {
  CHART_TYPES,
  textToSqlOutputSchema,
  textToSqlResponseJsonSchema,
  parsedInvoiceItemSchema,
  parsedInvoiceOutputSchema,
  parsedInvoiceResponseJsonSchema,
  type ChartType,
  type TextToSqlOutput,
  type ParsedInvoiceItem,
  type ParsedInvoiceOutput,
} from "./schemas";

export {
  ALLOWED_AI_TABLES,
  DEFAULT_SQL_ROW_LIMIT,
  MAX_SQL_ROW_LIMIT,
  MAX_SQL_LENGTH,
  SqlGuardError,
  extractSqlFromModelOutput,
  validateAndSanitizeSql,
  type AllowedAiTable,
  type ValidateSqlOptions,
  type ValidatedSqlResult,
} from "./sql-guard";
