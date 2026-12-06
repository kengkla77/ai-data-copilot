/**
 * Defense-in-depth SQL Guard for AI-generated Text-to-SQL queries.
 *
 * Works alongside MySQL's `ai_readonly` least-privilege user to enforce:
 *  1. Single read-only SELECT (or WITH ... SELECT) statement only
 *  2. Zero SQL comments, stacked statements, locking clauses, or system-schema access
 *  3. Strict table allowlist limited to business analytics tables
 *  4. Row-level tenant/dataset isolation via derived-table scoping when `datasetId` is provided
 *  5. Mandatory row LIMIT enforcement (default 100, hard cap 200)
 */

export const ALLOWED_AI_TABLES = [
  "datasets",
  "sales_records",
  "invoice_documents",
] as const;

export type AllowedAiTable = (typeof ALLOWED_AI_TABLES)[number];

export const DEFAULT_SQL_ROW_LIMIT = 100;
export const MAX_SQL_ROW_LIMIT = 200;
export const MAX_SQL_LENGTH = 4000;

const SAFE_DATASET_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;

export class SqlGuardError extends Error {
  public readonly code:
    | "EMPTY_SQL"
    | "TOO_LONG"
    | "COMMENTS_NOT_ALLOWED"
    | "MULTIPLE_STATEMENTS"
    | "UNCLOSED_STRING"
    | "NOT_SELECT"
    | "FORBIDDEN_KEYWORD"
    | "TABLE_NOT_ALLOWED"
    | "INVALID_DATASET_ID";

  constructor(code: SqlGuardError["code"], message: string) {
    super(message);
    this.name = "SqlGuardError";
    this.code = code;
  }
}

export interface ValidateSqlOptions {
  defaultLimit?: number;
  maxLimit?: number;
  /** Restrict allowed physical tables to a subset (e.g. ["datasets", "sales_records"]). */
  allowedTables?: readonly AllowedAiTable[];
  /**
   * When provided, rewrites every reference to `sales_records` and `datasets`
   * into a dataset-scoped derived table so cross-dataset data leakage is
   * impossible even if the LLM omits or tampers with WHERE clauses.
   */
  datasetId?: string;
}

export interface ValidatedSqlResult {
  sql: string;
  tables: AllowedAiTable[];
  appliedLimit: number;
  scopedDatasetId: string | null;
}

const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "REPLACE",
  "DROP",
  "ALTER",
  "CREATE",
  "TRUNCATE",
  "RENAME",
  "GRANT",
  "REVOKE",
  "LOCK",
  "UNLOCK",
  "CALL",
  "EXECUTE",
  "PREPARE",
  "DEALLOCATE",
  "SET",
  "SHOW",
  "DESCRIBE",
  "EXPLAIN",
  "USE",
  "HANDLER",
  "DO",
  "LOAD",
  "IMPORT",
  "ANALYZE",
  "OPTIMIZE",
  "REPAIR",
  "FLUSH",
  "RESET",
  "PURGE",
  "KILL",
  "SHUTDOWN",
  "COMMIT",
  "ROLLBACK",
  "SAVEPOINT",
  "OUTFILE",
  "DUMPFILE",
  "LOAD_FILE",
  "SLEEP",
  "BENCHMARK",
  "GET_LOCK",
  "RELEASE_LOCK",
  "INFORMATION_SCHEMA",
  "PERFORMANCE_SCHEMA",
  "MYSQL",
  "SYS",
  "USERS",
  "CHAT_SESSIONS",
  "CHAT_MESSAGES",
  "AI_USAGE_LOGS",
  "_PRISMA_MIGRATIONS",
] as const;

const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bINTO\s+OUTFILE\b/i, reason: "INTO OUTFILE is forbidden" },
  { pattern: /\bINTO\s+DUMPFILE\b/i, reason: "INTO DUMPFILE is forbidden" },
  { pattern: /\bFOR\s+UPDATE\b/i, reason: "FOR UPDATE locking is forbidden" },
  { pattern: /\bFOR\s+SHARE\b/i, reason: "FOR SHARE locking is forbidden" },
  {
    pattern: /\bLOCK\s+IN\s+SHARE\s+MODE\b/i,
    reason: "LOCK IN SHARE MODE is forbidden",
  },
];

const SQL_CLAUSE_KEYWORDS = new Set([
  "WHERE",
  "JOIN",
  "INNER",
  "LEFT",
  "RIGHT",
  "FULL",
  "CROSS",
  "OUTER",
  "STRAIGHT_JOIN",
  "NATURAL",
  "ON",
  "USING",
  "GROUP",
  "ORDER",
  "HAVING",
  "LIMIT",
  "OFFSET",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "WINDOW",
  "SET",
  "VALUES",
  "INTO",
  "AS",
  "AND",
  "OR",
  "SELECT",
  "FROM",
]);

/**
 * Strips optional markdown ```sql ... ``` fences when extracting model output.
 */
export function extractSqlFromModelOutput(rawOutput: string): string {
  const trimmed = rawOutput.trim();
  const fencedMatch = trimmed.match(/```(?:sql)?\s*([\s\S]*?)```/i);
  return (fencedMatch ? fencedMatch[1] : trimmed).trim();
}

interface SqlSegment {
  type: "code" | "literal";
  value: string;
}

/**
 * Splits SQL into code segments and quoted string literal segments, throwing
 * if any string literal is unclosed.
 */
function splitSqlSegments(sql: string): SqlSegment[] {
  const segments: SqlSegment[] = [];
  let codeBuffer = "";
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      if (codeBuffer) {
        segments.push({ type: "code", value: codeBuffer });
        codeBuffer = "";
      }

      const quote = ch;
      let literal = ch;
      i += 1;
      let closed = false;

      while (i < sql.length) {
        if (sql[i] === "\\" && i + 1 < sql.length) {
          literal += sql[i] + sql[i + 1];
          i += 2;
          continue;
        }
        if (sql[i] === quote) {
          literal += sql[i];
          if (sql[i + 1] === quote) {
            literal += sql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          closed = true;
          break;
        }
        literal += sql[i];
        i += 1;
      }

      if (!closed) {
        throw new SqlGuardError(
          "UNCLOSED_STRING",
          "SQL query contains an unclosed string literal."
        );
      }

      segments.push({ type: "literal", value: literal });
    } else {
      codeBuffer += ch;
      i += 1;
    }
  }

  if (codeBuffer) {
    segments.push({ type: "code", value: codeBuffer });
  }

  return segments;
}

function getCodeWithoutLiterals(segments: SqlSegment[]): string {
  return segments
    .map((seg) => (seg.type === "literal" ? " '' " : seg.value))
    .join("");
}

/**
 * Collects CTE names defined in a leading WITH clause so they are not treated
 * as unauthorized physical table names.
 */
function extractCteNames(sanitizedNoLiterals: string): Set<string> {
  const cteNames = new Set<string>();
  const cteRegex =
    /(?:^WITH\s+(?:RECURSIVE\s+)?|,\s*)`?([a-zA-Z_][a-zA-Z0-9_]*)`?\s*(?:\([^)]*\))?\s+AS\s*\(/gi;
  let match: RegExpExecArray | null;

  while ((match = cteRegex.exec(sanitizedNoLiterals)) !== null) {
    cteNames.add(match[1].toLowerCase());
  }

  return cteNames;
}

/**
 * Extracts all physical table names referenced in FROM / JOIN clauses and verifies
 * every single one is in the configured allowlist.
 */
function extractAndValidateTables(
  sanitizedNoLiterals: string,
  cteNames: Set<string>,
  allowedTables: readonly AllowedAiTable[]
): AllowedAiTable[] {
  const allowedSet = new Set<string>(allowedTables);
  const referenced = new Set<AllowedAiTable>();
  const tableRefRegex =
    /\b(?:FROM|JOIN)\s+(?!\()(`?[a-zA-Z0-9_]+`?(?:\s*\.\s*`?[a-zA-Z0-9_]+`?)?)/gi;

  let match: RegExpExecArray | null;
  while ((match = tableRefRegex.exec(sanitizedNoLiterals)) !== null) {
    const rawIdentifier = match[1].replace(/\s+/g, "");
    const parts = rawIdentifier
      .split(".")
      .map((part) => part.replace(/^`|`$/g, "").toLowerCase());

    if (parts.length > 2) {
      throw new SqlGuardError(
        "TABLE_NOT_ALLOWED",
        `Invalid table identifier: ${rawIdentifier}`
      );
    }

    if (parts.length === 2) {
      const [schemaName] = parts;
      if (schemaName !== "ai_data_copilot") {
        throw new SqlGuardError(
          "TABLE_NOT_ALLOWED",
          `Cross-schema access to '${schemaName}' is forbidden.`
        );
      }
    }

    const tableName = parts[parts.length - 1];
    if (cteNames.has(tableName)) {
      continue;
    }

    if (!allowedSet.has(tableName)) {
      throw new SqlGuardError(
        "TABLE_NOT_ALLOWED",
        `Access to table '${tableName}' is not permitted. Allowed tables: ${allowedTables.join(", ")}.`
      );
    }

    referenced.add(tableName as AllowedAiTable);
  }

  return Array.from(referenced);
}

/**
 * Rewrites every FROM / JOIN reference to `sales_records` and `datasets`
 * (outside of string literals) into a derived table filtered by `datasetId`.
 * This guarantees hard row-level dataset isolation at SQL execution time.
 */
function applyDatasetIsolation(
  segments: SqlSegment[],
  datasetId: string
): string {
  if (!SAFE_DATASET_ID_REGEX.test(datasetId)) {
    throw new SqlGuardError(
      "INVALID_DATASET_ID",
      `Invalid datasetId format: '${datasetId}'.`
    );
  }

  const scopedTableRegex =
    /\b(FROM|JOIN)\s+(?:`?ai_data_copilot`?\s*\.\s*)?`?(sales_records|datasets)`?(?:\s+(?:(AS)\s+)?(`?[a-zA-Z_][a-zA-Z0-9_]*`?))?/gi;

  return segments
    .map((segment) => {
      if (segment.type === "literal") {
        return segment.value;
      }

      return segment.value.replace(
        scopedTableRegex,
        (
          _fullMatch,
          clause: string,
          rawTable: string,
          explicitAs: string | undefined,
          maybeAlias: string | undefined
        ) => {
          const table = rawTable.toLowerCase();
          const filterColumn = table === "sales_records" ? "dataset_id" : "id";
          const derived = `(SELECT * FROM \`${table}\` WHERE \`${filterColumn}\` = '${datasetId}')`;

          if (!maybeAlias) {
            return `${clause} ${derived} AS \`${table}\``;
          }

          const cleanAlias = maybeAlias.replace(/^`|`$/g, "");
          // If no explicit AS and the next word is a SQL clause keyword (e.g., WHERE/GROUP/LIMIT),
          // keep that keyword intact after aliasing the derived table to its original name.
          if (
            !explicitAs &&
            SQL_CLAUSE_KEYWORDS.has(cleanAlias.toUpperCase())
          ) {
            return `${clause} ${derived} AS \`${table}\` ${maybeAlias}`;
          }

          return `${clause} ${derived} AS ${maybeAlias}`;
        }
      );
    })
    .join("");
}

/**
 * Ensures the top-level query has a bounded LIMIT clause (<= MAX_SQL_ROW_LIMIT).
 */
function enforceRowLimit(
  sql: string,
  maxLimit: number,
  defaultLimit: number
): { sql: string; appliedLimit: number } {
  // Match trailing LIMIT <offset>, <count>
  const limitCommaRegex = /\bLIMIT\s+(\d+)\s*,\s*(\d+)\s*$/i;
  const commaMatch = sql.match(limitCommaRegex);
  if (commaMatch) {
    const offset = Number.parseInt(commaMatch[1], 10);
    const requested = Number.parseInt(commaMatch[2], 10);
    const bounded = Math.min(Math.max(requested, 1), maxLimit);
    return {
      sql: sql.replace(limitCommaRegex, `LIMIT ${offset}, ${bounded}`),
      appliedLimit: bounded,
    };
  }

  // Match trailing LIMIT <count> [OFFSET <offset>]
  const limitOffsetRegex = /\bLIMIT\s+(\d+)(?:\s+OFFSET\s+(\d+))?\s*$/i;
  const offsetMatch = sql.match(limitOffsetRegex);
  if (offsetMatch) {
    const requested = Number.parseInt(offsetMatch[1], 10);
    const offset = offsetMatch[2];
    const bounded = Math.min(Math.max(requested, 1), maxLimit);
    const replacement =
      offset !== undefined
        ? `LIMIT ${bounded} OFFSET ${offset}`
        : `LIMIT ${bounded}`;
    return {
      sql: sql.replace(limitOffsetRegex, replacement),
      appliedLimit: bounded,
    };
  }

  const applied = Math.min(defaultLimit, maxLimit);
  return {
    sql: `${sql}\nLIMIT ${applied}`,
    appliedLimit: applied,
  };
}

/**
 * Validates and sanitizes an AI-generated SQL query for safe read-only execution.
 */
export function validateAndSanitizeSql(
  rawSql: string,
  options?: ValidateSqlOptions
): ValidatedSqlResult {
  const defaultLimit = options?.defaultLimit ?? DEFAULT_SQL_ROW_LIMIT;
  const maxLimit = options?.maxLimit ?? MAX_SQL_ROW_LIMIT;
  const allowedTables = options?.allowedTables ?? ALLOWED_AI_TABLES;

  const trimmed = rawSql.trim().replace(/;+\s*$/, "");

  if (!trimmed) {
    throw new SqlGuardError("EMPTY_SQL", "SQL query cannot be empty.");
  }

  if (trimmed.length > MAX_SQL_LENGTH) {
    throw new SqlGuardError(
      "TOO_LONG",
      `SQL query exceeds maximum length of ${MAX_SQL_LENGTH} characters.`
    );
  }

  const segments = splitSqlSegments(trimmed);
  const noLiterals = getCodeWithoutLiterals(segments);

  // Reject SQL comments anywhere outside string literals
  if (/--|\/\*|\*\/|#/.test(noLiterals)) {
    throw new SqlGuardError(
      "COMMENTS_NOT_ALLOWED",
      "SQL comments (--, /* */, #) are not permitted."
    );
  }

  // Reject stacked / multi-statement queries
  if (noLiterals.includes(";")) {
    throw new SqlGuardError(
      "MULTIPLE_STATEMENTS",
      "Multiple SQL statements are not permitted."
    );
  }

  // Must begin with SELECT or WITH (... SELECT)
  if (!/^(?:SELECT|WITH)\b/i.test(noLiterals)) {
    throw new SqlGuardError(
      "NOT_SELECT",
      "Only read-only SELECT (or WITH ... SELECT) statements are permitted."
    );
  }

  if (/^WITH\b/i.test(noLiterals) && !/\bSELECT\b/i.test(noLiterals)) {
    throw new SqlGuardError(
      "NOT_SELECT",
      "CTE query must contain a SELECT statement."
    );
  }

  // Reject forbidden keywords
  for (const keyword of FORBIDDEN_KEYWORDS) {
    const keywordRegex = new RegExp(`\\b${keyword}\\b`, "i");
    if (keywordRegex.test(noLiterals)) {
      throw new SqlGuardError(
        "FORBIDDEN_KEYWORD",
        `Forbidden SQL keyword or restricted object detected: ${keyword}.`
      );
    }
  }

  // Reject forbidden multi-word clauses
  for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
    if (pattern.test(noLiterals)) {
      throw new SqlGuardError("FORBIDDEN_KEYWORD", reason);
    }
  }

  // Validate table allowlist
  const cteNames = extractCteNames(noLiterals);
  const tables = extractAndValidateTables(noLiterals, cteNames, allowedTables);

  // Apply hard dataset/tenant isolation if requested
  const isolatedSql = options?.datasetId
    ? applyDatasetIsolation(segments, options.datasetId)
    : trimmed;

  // Enforce row limit
  const { sql, appliedLimit } = enforceRowLimit(
    isolatedSql,
    maxLimit,
    defaultLimit
  );

  return {
    sql,
    tables,
    appliedLimit,
    scopedDatasetId: options?.datasetId ?? null,
  };
}
