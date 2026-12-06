import { z } from "zod";

// ============================================================================
// 1. /api/chat — Text-to-SQL Structured Output Schema
// ============================================================================

export const CHART_TYPES = [
  "bar",
  "line",
  "pie",
  "area",
  "table",
  "kpi",
] as const;

export type ChartType = (typeof CHART_TYPES)[number];

export const textToSqlOutputSchema = z.object({
  sql: z.string().min(1, "Generated SQL cannot be empty"),
  chartType: z.enum(CHART_TYPES),
  xAxis: z.string().nullable(),
  yAxis: z.string().nullable(),
  summary: z.string().min(1, "Summary cannot be empty"),
});

export type TextToSqlOutput = z.infer<typeof textToSqlOutputSchema>;

/**
 * Standard JSON Schema passed to Gemini `config.responseJsonSchema`
 * for guaranteed structured decoding on `/api/chat`.
 */
export const textToSqlResponseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["sql", "chartType", "xAxis", "yAxis", "summary"],
  properties: {
    sql: {
      type: "string",
      description:
        "A single safe, read-only MySQL 8.0 SELECT (or WITH ... SELECT) query strictly scoped to the selected dataset_id. Must not include comments or semicolons.",
    },
    chartType: {
      type: "string",
      enum: [...CHART_TYPES],
      description:
        "Best visualization type for the query result: 'bar' for categorical comparisons, 'line' or 'area' for time series, 'pie' for share/distribution (<= 8 slices), 'kpi' for single scalar aggregates, or 'table' for detailed multi-column rows.",
    },
    xAxis: {
      type: ["string", "null"],
      description:
        "Exact column name or SQL alias from the SELECT clause to map to the X-axis or category labels. Set to null for 'table' or 'kpi'.",
    },
    yAxis: {
      type: ["string", "null"],
      description:
        "Exact numeric column name or SQL alias from the SELECT clause to map to the Y-axis or metric value. Set to null for 'table'.",
    },
    summary: {
      type: "string",
      description:
        "A concise executive summary in the same language as the user's question (Thai or English) explaining what the query measures and how to interpret the chart.",
    },
  },
} as const;

// ============================================================================
// 2. /api/parse-doc — Smart Invoice / Receipt Extractor Schema
// ============================================================================

export const parsedInvoiceItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().finite(),
  unitPrice: z.number().finite(),
  total: z.number().finite(),
});

export const parsedInvoiceOutputSchema = z.object({
  vendorName: z.string().min(1),
  invoiceDate: z.string().nullable(),
  totalAmount: z.number().finite(),
  taxAmount: z.number().finite(),
  category: z.string().min(1),
  items: z.array(parsedInvoiceItemSchema),
});

export type ParsedInvoiceItem = z.infer<typeof parsedInvoiceItemSchema>;
export type ParsedInvoiceOutput = z.infer<typeof parsedInvoiceOutputSchema>;

/**
 * Standard JSON Schema passed to Gemini `config.responseJsonSchema`
 * for guaranteed structured extraction on `/api/parse-doc`.
 */
export const parsedInvoiceResponseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "vendorName",
    "invoiceDate",
    "totalAmount",
    "taxAmount",
    "category",
    "items",
  ],
  properties: {
    vendorName: {
      type: "string",
      description:
        "Merchant, supplier, or vendor legal/display name extracted from the receipt or tax invoice.",
    },
    invoiceDate: {
      type: ["string", "null"],
      description:
        "Document issue date normalized to ISO YYYY-MM-DD (convert Thai Buddhist Era พ.ศ. years by subtracting 543). Return null if not present.",
    },
    totalAmount: {
      type: "number",
      description:
        "Grand total payable amount including tax/VAT as a plain numeric value (no currency symbols or commas).",
    },
    taxAmount: {
      type: "number",
      description:
        "VAT or sales tax amount as a plain numeric value. Use 0 if no tax is itemized or applicable.",
    },
    category: {
      type: "string",
      description:
        "Best-fit expense category (e.g., 'Cloud & Infrastructure', 'Software & SaaS', 'Hardware & Equipment', 'Office & Utilities', 'Professional Services', 'Marketing & Agency', 'Logistics & Travel', 'Food & Beverage', 'Retail & Supplies', or 'Other').",
    },
    items: {
      type: "array",
      description: "Individual line items listed on the invoice or receipt.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "quantity", "unitPrice", "total"],
        properties: {
          description: {
            type: "string",
            description: "Line item product or service description.",
          },
          quantity: {
            type: "number",
            description: "Item quantity (default to 1 if omitted).",
          },
          unitPrice: {
            type: "number",
            description: "Unit price per item.",
          },
          total: {
            type: "number",
            description: "Line item total amount (quantity * unitPrice).",
          },
        },
      },
    },
  },
} as const;
