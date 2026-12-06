import "server-only";
import mysql, {
  type FieldPacket,
  type Pool,
  type RowDataPacket,
} from "mysql2/promise";
import {
  validateAndSanitizeSql,
  type AllowedAiTable,
} from "@/lib/ai/sql-guard";
import { getServerEnv } from "@/lib/env";
import { executeDemoReadOnlySql } from "./demo-store";
import { isDemoMode } from "./mode";

const globalForReadOnlyPool = globalThis as unknown as {
  aiReadOnlyPool: Pool | undefined;
};

const READONLY_QUERY_TIMEOUT_MS = 5000;

/**
 * Dedicated `mysql2/promise` pool authenticated strictly as `ai_readonly`
 * (`DATABASE_READONLY_URL`), which holds SELECT-only privileges on
 * `datasets`, `sales_records`, and `invoice_documents`.
 */
export function getReadOnlyPool(): Pool {
  if (globalForReadOnlyPool.aiReadOnlyPool) {
    return globalForReadOnlyPool.aiReadOnlyPool;
  }

  const { DATABASE_READONLY_URL } = getServerEnv();
  const parsed = new URL(DATABASE_READONLY_URL);

  const pool = mysql.createPool({
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ""),
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 20,
    connectTimeout: 5000,
    // Strictly prevent stacked/multi-statement queries at the driver level
    multipleStatements: false,
    // Return DECIMAL columns as strings to preserve financial precision
    decimalNumbers: false,
    namedPlaceholders: false,
  });

  if (process.env.NODE_ENV !== "production") {
    globalForReadOnlyPool.aiReadOnlyPool = pool;
  }

  return pool;
}

export interface ReadOnlyQueryResult<
  TRow extends Record<string, unknown> = Record<string, unknown>,
> {
  rows: TRow[];
  columns: string[];
  rowCount: number;
  sanitizedSql: string;
  tables: AllowedAiTable[];
  appliedLimit: number;
  scopedDatasetId: string | null;
  executionTimeMs: number;
}

/**
 * Executes an AI-generated SQL query against the restricted read-only plane.
 * Every query is ALWAYS validated and dataset-scoped by `sql-guard` BEFORE
 * execution—both in MySQL mode (`ai_readonly` pool) and in Demo Mode (AlaSQL).
 */
export async function executeReadOnlyQuery<
  TRow extends Record<string, unknown> = Record<string, unknown>,
>(
  rawSql: string,
  options?: {
    defaultLimit?: number;
    maxLimit?: number;
    timeoutMs?: number;
    datasetId?: string;
    allowedTables?: readonly AllowedAiTable[];
  }
): Promise<ReadOnlyQueryResult<TRow>> {
  const validated = validateAndSanitizeSql(rawSql, {
    defaultLimit: options?.defaultLimit,
    maxLimit: options?.maxLimit,
    datasetId: options?.datasetId,
    allowedTables: options?.allowedTables,
  });

  if (isDemoMode()) {
    const demoResult = executeDemoReadOnlySql<TRow>(validated.sql);
    return {
      rows: demoResult.rows,
      columns: demoResult.columns,
      rowCount: demoResult.rowCount,
      sanitizedSql: validated.sql,
      tables: validated.tables,
      appliedLimit: validated.appliedLimit,
      scopedDatasetId: validated.scopedDatasetId,
      executionTimeMs: demoResult.executionTimeMs,
    };
  }

  const pool = getReadOnlyPool();
  const startedAt = performance.now();

  const [rows, fields] = await pool.query<RowDataPacket[]>({
    sql: validated.sql,
    timeout: options?.timeoutMs ?? READONLY_QUERY_TIMEOUT_MS,
  });

  const executionTimeMs = Math.round(performance.now() - startedAt);
  const columns = (fields as FieldPacket[]).map((field) => field.name);

  return {
    rows: rows as unknown as TRow[],
    columns,
    rowCount: rows.length,
    sanitizedSql: validated.sql,
    tables: validated.tables,
    appliedLimit: validated.appliedLimit,
    scopedDatasetId: validated.scopedDatasetId,
    executionTimeMs,
  };
}

/**
 * Lightweight connectivity ping for health checks.
 */
export async function pingReadOnlyPool(): Promise<{
  ok: boolean;
  latencyMs: number;
  currentUser?: string;
}> {
  if (isDemoMode()) {
    return {
      ok: true,
      latencyMs: 1,
      currentUser: "ai_readonly@demo-sandbox",
    };
  }

  const startedAt = performance.now();
  const pool = getReadOnlyPool();
  const [rows] = await pool.query<RowDataPacket[]>({
    sql: "SELECT CURRENT_USER() AS currentUser",
    timeout: 3000,
  });
  const latencyMs = Math.round(performance.now() - startedAt);
  const firstRow = rows[0] as { currentUser?: string } | undefined;

  return {
    ok: true,
    latencyMs,
    currentUser: firstRow?.currentUser,
  };
}
