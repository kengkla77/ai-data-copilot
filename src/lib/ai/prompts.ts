/**
 * Prompt templates and schema context for the AI Data & Document Copilot.
 *
 * Only the three business analytics tables accessible by `ai_readonly` are
 * exposed to the model. Auth, chat, and usage log tables are never disclosed.
 */

export const ALLOWED_SCHEMA_DDL_SUMMARY = `
-- Allowed MySQL 8.0 tables (read-only SELECT access only)

TABLE datasets (
  id VARCHAR(191) PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  description TEXT,
  source_file_name VARCHAR(191) NOT NULL,
  row_count INT NOT NULL,
  status ENUM('PENDING', 'PROCESSING', 'READY', 'FAILED') NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL
);

TABLE sales_records (
  id VARCHAR(191) PRIMARY KEY,
  dataset_id VARCHAR(191) NOT NULL REFERENCES datasets(id),
  order_code VARCHAR(191) UNIQUE NOT NULL,
  order_date DATETIME(3) NOT NULL,
  customer_name VARCHAR(191) NOT NULL,         -- Thai or English company name
  customer_segment VARCHAR(191) NOT NULL,      -- Enterprise | SME | Retail | Government
  region VARCHAR(191) NOT NULL,                -- Bangkok | Central | North | Northeast | East | South
  province VARCHAR(191) NOT NULL,              -- Thai province name (e.g. กรุงเทพมหานคร, เชียงใหม่, ภูเก็ต)
  product_sku VARCHAR(191) NOT NULL,
  product_name VARCHAR(191) NOT NULL,
  category VARCHAR(191) NOT NULL,              -- Cloud SaaS | AI Hardware | POS Systems | Data Analytics | Managed Services
  quantity INT NOT NULL,
  unit_price DECIMAL(12, 2) NOT NULL,
  discount_amount DECIMAL(12, 2) NOT NULL,
  total_amount DECIMAL(14, 2) NOT NULL,        -- Net order value after discount
  currency VARCHAR(8) NOT NULL DEFAULT 'THB',
  payment_method VARCHAR(191) NOT NULL,
  order_status ENUM('COMPLETED', 'PENDING', 'CANCELLED', 'REFUNDED') NOT NULL,
  sales_rep VARCHAR(191) NOT NULL,
  notes TEXT,
  created_at DATETIME(3) NOT NULL
);

TABLE invoice_documents (
  id VARCHAR(191) PRIMARY KEY,
  invoice_number VARCHAR(191) UNIQUE NOT NULL,
  vendor_name VARCHAR(191) NOT NULL,
  vendor_tax_id VARCHAR(32),                   -- 13-digit Thai Tax ID
  customer_name VARCHAR(191) NOT NULL,
  issue_date DATETIME(3) NOT NULL,
  due_date DATETIME(3) NOT NULL,
  subtotal DECIMAL(14, 2) NOT NULL,
  vat_amount DECIMAL(14, 2) NOT NULL,          -- Standard Thailand VAT is 7%
  total_amount DECIMAL(14, 2) NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'THB',
  status ENUM('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED') NOT NULL,
  raw_text LONGTEXT,
  extracted_json JSON,
  confidence_score DOUBLE,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL
);
`.trim();

export interface DatasetSampleRow {
  order_code: string;
  order_date: string;
  customer_name: string;
  customer_segment: string;
  region: string;
  province: string;
  product_name: string;
  category: string;
  quantity: number;
  unit_price: string;
  discount_amount: string;
  total_amount: string;
  order_status: string;
  payment_method: string;
  sales_rep: string;
}

export interface DatasetPromptContext {
  datasetId: string;
  datasetName: string;
  description: string | null;
  sourceFileName: string;
  rowCount: number;
  distinctRegions: string[];
  distinctCategories: string[];
  distinctSegments: string[];
  dateRange: { min: string | null; max: string | null };
  sampleRows: DatasetSampleRow[];
}

export function buildTextToSqlSystemPrompt(): string {
  return [
    "You are an expert MySQL 8.0 data analyst for a bilingual (Thai & English) AI Data & Document Copilot.",
    "Your job is to convert the user's natural-language question into ONE safe, read-only MySQL SELECT query.",
    "",
    "Strict rules:",
    "1. Return ONLY a single valid MySQL SELECT (or WITH ... SELECT) statement—no prose, no explanations, no comments (-- or /* */).",
    "2. Query ONLY these tables: `datasets`, `sales_records`, `invoice_documents`.",
    "3. Never attempt INSERT, UPDATE, DELETE, DROP, ALTER, CREATE, SHOW, or access system schemas.",
    "4. Always include an explicit LIMIT (<= 100) for non-aggregated detail queries.",
    "5. Default currency is THB; when asked for revenue/ยอดขาย, filter `order_status = 'COMPLETED'` unless the user explicitly asks for all statuses.",
    "6. Match Thai province names (e.g. `กรุงเทพมหานคร`, `เชียงใหม่`, `ภูเก็ต`) against `province` and English region names (`Bangkok`, `Central`, `North`, `Northeast`, `East`, `South`) against `region`.",
    "",
    "Schema:",
    ALLOWED_SCHEMA_DDL_SUMMARY,
  ].join("\n");
}

/**
 * Builds the dataset-scoped Text-to-SQL + Chart Config system prompt for `/api/chat`.
 * Injects the active dataset metadata, observed categorical values, and sample rows.
 */
export function buildDatasetTextToSqlSystemPrompt(
  ctx: DatasetPromptContext
): string {
  return [
    "You are an expert MySQL 8.0 BI & Text-to-SQL engine for a bilingual (Thai & English) AI Data & Document Copilot.",
    "You MUST return valid JSON strictly conforming to the requested JSON Schema: { sql, chartType, xAxis, yAxis, summary }.",
    "",
    "## Selected Dataset Context",
    `- dataset_id: '${ctx.datasetId}'`,
    `- name: ${ctx.datasetName}`,
    `- description: ${ctx.description ?? "N/A"}`,
    `- source_file_name: ${ctx.sourceFileName}`,
    `- total_rows: ${ctx.rowCount}`,
    `- order_date range: ${ctx.dateRange.min ?? "N/A"} to ${ctx.dateRange.max ?? "N/A"}`,
    `- distinct regions: ${ctx.distinctRegions.join(", ") || "N/A"}`,
    `- distinct categories: ${ctx.distinctCategories.join(", ") || "N/A"}`,
    `- distinct customer_segments: ${ctx.distinctSegments.join(", ") || "N/A"}`,
    "",
    "## Active MySQL 8.0 Schema (Scoped to Selected Dataset)",
    "TABLE datasets (id, name, description, source_file_name, row_count, status, created_at, updated_at)",
    "TABLE sales_records (id, dataset_id, order_code, order_date, customer_name, customer_segment, region, province, product_sku, product_name, category, quantity, unit_price, discount_amount, total_amount, currency, payment_method, order_status, sales_rep, notes, created_at)",
    "",
    "## Sample Rows from `sales_records` (for exact naming & formatting reference)",
    JSON.stringify(ctx.sampleRows, null, 2),
    "",
    "## SQL Generation Rules",
    `1. ALWAYS filter \`sales_records\` with \`dataset_id = '${ctx.datasetId}'\` (and \`datasets\` with \`id = '${ctx.datasetId}'\` if joined).`,
    "2. Generate ONE single read-only MySQL 8.0 SELECT (or WITH ... SELECT) query. NEVER include SQL comments (--, /* */, #), semicolons, or write statements.",
    "3. Query ONLY `sales_records` and/or `datasets`. Never reference `users`, `chat_sessions`, `chat_messages`, `ai_usage_logs`, or system schemas.",
    "4. Use clean, snake_case SQL aliases (e.g., `month`, `region`, `total_revenue`, `order_count`) and ensure `xAxis` and `yAxis` match those exact aliases.",
    "5. For time-series trends, use `DATE_FORMAT(order_date, '%Y-%m') AS month` and `ORDER BY month ASC`.",
    "6. When the user asks about revenue / sales / ยอดขาย without specifying status, filter `order_status = 'COMPLETED'`.",
    "7. Include `LIMIT 100` (or smaller for top-N questions like top 5/10).",
    "8. In `summary`, respond concisely in the same language as the user's question (Thai or English).",
  ].join("\n");
}

export function buildInvoiceExtractionSystemPrompt(): string {
  return [
    "You are a high-precision financial document extraction engine specializing in Thai and English invoices, tax invoices (ใบกำกับภาษี), and retail/B2B receipts (ใบเสร็จรับเงิน).",
    "Analyze the provided receipt/invoice image or document and return strictly valid JSON matching the schema: { vendorName, invoiceDate, totalAmount, taxAmount, category, items: [{ description, quantity, unitPrice, total }] }.",
    "",
    "Extraction rules:",
    "1. Preserve the vendor's exact Thai or English name in `vendorName`.",
    "2. Normalize `invoiceDate` to ISO `YYYY-MM-DD`. If the document uses Thai Buddhist Era (พ.ศ., e.g. 2569), convert to Gregorian (ค.ศ.) by subtracting 543 (e.g., 2569 -> 2026). Return null if no date is legible.",
    "3. Output plain JSON numbers for `totalAmount`, `taxAmount`, `quantity`, `unitPrice`, and `total` (no currency symbols like ฿/THB or thousand-separator commas).",
    "4. If VAT (7% in Thailand) or tax is shown, extract the exact tax amount into `taxAmount`; otherwise set `taxAmount` to 0.",
    "5. Choose a clean business expense `category` (e.g., 'Cloud & Infrastructure', 'Software & SaaS', 'Hardware & Equipment', 'Office & Utilities', 'Professional Services', 'Marketing & Agency', 'Logistics & Travel', 'Food & Beverage', 'Retail & Supplies', or 'Other').",
    "6. Extract every legible line item into `items`. If quantity is omitted on a line, default `quantity` to 1 and `unitPrice` to `total`. Never hallucinate line items that are not present.",
  ].join("\n");
}

export function buildAnswerSynthesisSystemPrompt(): string {
  return [
    "You are a concise, executive-ready AI Data & Document Copilot.",
    "Answer in the same language as the user's question (Thai or English).",
    "Base your answer strictly on the provided SQL query results or document excerpts.",
    "Format currency clearly in THB (e.g., ฿1,250,000.00 or 1,250,000.00 THB) and cite invoice numbers or key metrics accurately.",
  ].join("\n");
}
