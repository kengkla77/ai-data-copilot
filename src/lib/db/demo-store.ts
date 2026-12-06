import "server-only";
import alasql from "alasql";
import {
  createDemoDatabaseState,
  type DemoDatabaseState,
} from "./demo-seed-data";

const globalForDemo = globalThis as unknown as {
  copilotDemoState: DemoDatabaseState | undefined;
  copilotAlasqlInitialized: boolean | undefined;
};

/**
 * Returns the singleton in-memory Demo Mode database state, initialized once
 * per Node/Fluid Compute instance with the deterministic Thai/English dataset.
 */
export function getDemoStore(): DemoDatabaseState {
  if (!globalForDemo.copilotDemoState) {
    globalForDemo.copilotDemoState = createDemoDatabaseState();
  }
  return globalForDemo.copilotDemoState;
}

function parseDateValue(val: unknown): Date | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val;
  }
  if (typeof val === "string" || typeof val === "number") {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return null;
}

function registerMysqlCompatFunctions() {
  if (globalForDemo.copilotAlasqlInitialized) {
    return;
  }

  const fnRegistry = alasql.fn as Record<
    string,
    (...args: unknown[]) => unknown
  >;

  const dateFormat = (val: unknown, fmt: unknown): string | null => {
    const d = parseDateValue(val);
    if (!d) return null;
    const format = String(fmt ?? "%Y-%m-%d");
    const pad2 = (n: number) => String(n).padStart(2, "0");
    return format
      .replace(/%Y/g, String(d.getUTCFullYear()))
      .replace(/%m/g, pad2(d.getUTCMonth() + 1))
      .replace(/%d/g, pad2(d.getUTCDate()))
      .replace(/%H/g, pad2(d.getUTCHours()))
      .replace(/%i/g, pad2(d.getUTCMinutes()))
      .replace(/%s/g, pad2(d.getUTCSeconds()));
  };

  fnRegistry.DATE_FORMAT = dateFormat;
  fnRegistry.date_format = dateFormat;

  const yearFn = (val: unknown) => {
    const d = parseDateValue(val);
    return d ? d.getUTCFullYear() : null;
  };
  fnRegistry.YEAR = yearFn;
  fnRegistry.year = yearFn;

  const monthFn = (val: unknown) => {
    const d = parseDateValue(val);
    return d ? d.getUTCMonth() + 1 : null;
  };
  fnRegistry.MONTH = monthFn;
  fnRegistry.month = monthFn;

  const dayFn = (val: unknown) => {
    const d = parseDateValue(val);
    return d ? d.getUTCDate() : null;
  };
  fnRegistry.DAY = dayFn;
  fnRegistry.day = dayFn;

  const quarterFn = (val: unknown) => {
    const d = parseDateValue(val);
    return d ? Math.floor(d.getUTCMonth() / 3) + 1 : null;
  };
  fnRegistry.QUARTER = quarterFn;
  fnRegistry.quarter = quarterFn;

  const ifNullFn = (a: unknown, b: unknown) =>
    a === null || a === undefined ? b : a;
  fnRegistry.IFNULL = ifNullFn;
  fnRegistry.ifnull = ifNullFn;

  const coalesceFn = (...args: unknown[]) =>
    args.find((item) => item !== null && item !== undefined) ?? null;
  fnRegistry.COALESCE = coalesceFn;
  fnRegistry.coalesce = coalesceFn;

  const roundFn = (val: unknown, digits: unknown = 0) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return null;
    const dec = Number(digits) || 0;
    const factor = 10 ** dec;
    return Math.round(num * factor) / factor;
  };
  fnRegistry.ROUND = roundFn;
  fnRegistry.round = roundFn;

  globalForDemo.copilotAlasqlInitialized = true;
}

/**
 * Normalizes MySQL-style backticks and `LIMIT offset, count` syntax into
 * AlaSQL-compatible SQL without altering quoted string literals.
 */
function adaptMysqlToAlasql(sql: string): string {
  let result = "";
  let i = 0;

  // Strip MySQL backticks outside single/double-quoted string literals
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      const quote = ch;
      result += ch;
      i += 1;
      while (i < sql.length) {
        if (sql[i] === "\\" && i + 1 < sql.length) {
          result += sql[i] + sql[i + 1];
          i += 2;
          continue;
        }
        result += sql[i];
        if (sql[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
    } else if (ch === "`") {
      i += 1;
    } else {
      result += ch;
      i += 1;
    }
  }

  // Strip optional ai_data_copilot. schema prefix
  result = result.replace(/\bai_data_copilot\./gi, "");

  // Convert MySQL `LIMIT offset, count` -> `LIMIT count OFFSET offset`
  result = result.replace(
    /\bLIMIT\s+(\d+)\s*,\s*(\d+)\s*$/i,
    "LIMIT $2 OFFSET $1"
  );

  return result;
}

function buildReadOnlyAlasqlDatabase(): InstanceType<typeof alasql.Database> {
  registerMysqlCompatFunctions();
  const state = getDemoStore();

  // Isolated per-query sandbox containing ONLY the 3 read-only business tables
  // (never exposes users, chat_sessions, chat_messages, or ai_usage_logs).
  const db = new alasql.Database("ai_readonly_sandbox");

  db.tables.datasets = {
    data: state.datasets.map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      source_file_name: d.sourceFileName,
      row_count: d.rowCount,
      status: d.status,
      uploaded_by_id: d.uploadedById,
      created_at: d.createdAt.toISOString(),
      updated_at: d.updatedAt.toISOString(),
    })),
  };

  db.tables.sales_records = {
    data: state.salesRecords.map((r) => ({
      id: r.id,
      dataset_id: r.datasetId,
      order_code: r.orderCode,
      order_date: r.orderDate.toISOString(),
      customer_name: r.customerName,
      customer_segment: r.customerSegment,
      region: r.region,
      province: r.province,
      product_sku: r.productSku,
      product_name: r.productName,
      category: r.category,
      quantity: r.quantity,
      unit_price: Number(r.unitPrice),
      discount_amount: Number(r.discountAmount),
      total_amount: Number(r.totalAmount),
      currency: r.currency,
      payment_method: r.paymentMethod,
      order_status: r.orderStatus,
      sales_rep: r.salesRep,
      notes: r.notes,
      created_at: r.createdAt.toISOString(),
    })),
  };

  db.tables.invoice_documents = {
    data: state.invoiceDocuments.map((inv) => ({
      id: inv.id,
      invoice_number: inv.invoiceNumber,
      vendor_name: inv.vendorName,
      vendor_tax_id: inv.vendorTaxId,
      customer_name: inv.customerName,
      issue_date: inv.issueDate.toISOString(),
      due_date: inv.dueDate.toISOString(),
      subtotal: Number(inv.subtotal),
      vat_amount: Number(inv.vatAmount),
      total_amount: Number(inv.totalAmount),
      currency: inv.currency,
      status: inv.status,
      file_url: inv.fileUrl,
      raw_text: inv.rawText,
      extracted_json: inv.extractedJson,
      confidence_score: inv.confidenceScore,
      uploaded_by_id: inv.uploadedById,
      created_at: inv.createdAt.toISOString(),
      updated_at: inv.updatedAt.toISOString(),
    })),
  };

  return db;
}

/**
 * Executes a `sql-guard`-validated SELECT query against the in-memory AlaSQL
 * business tables in Demo Mode.
 */
export function executeDemoReadOnlySql<
  TRow extends Record<string, unknown> = Record<string, unknown>,
>(
  sanitizedSql: string
): {
  rows: TRow[];
  columns: string[];
  rowCount: number;
  executionTimeMs: number;
} {
  const startedAt = performance.now();
  const db = buildReadOnlyAlasqlDatabase();
  const adaptedSql = adaptMysqlToAlasql(sanitizedSql);

  const rawResult = db.exec(adaptedSql) as unknown;
  const rowsArray = Array.isArray(rawResult)
    ? (rawResult as Record<string, unknown>[])
    : [];

  // Normalize floating-point noise (e.g. 12345.000000000002 -> 12345)
  const normalizedRows = rowsArray.map((row) => {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(row)) {
      if (typeof val === "number" && !Number.isInteger(val)) {
        clean[key] = Number(val.toFixed(2));
      } else {
        clean[key] = val;
      }
    }
    return clean as TRow;
  });

  const columns =
    normalizedRows.length > 0 ? Object.keys(normalizedRows[0]) : [];
  const executionTimeMs = Math.max(
    1,
    Math.round(performance.now() - startedAt)
  );

  return {
    rows: normalizedRows,
    columns,
    rowCount: normalizedRows.length,
    executionTimeMs,
  };
}
