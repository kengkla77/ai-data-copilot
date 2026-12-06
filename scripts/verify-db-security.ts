import "dotenv/config";
import assert from "node:assert/strict";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { PrismaClient } from "@prisma/client";
import {
  SqlGuardError,
  validateAndSanitizeSql,
} from "../src/lib/ai/sql-guard";

async function expectMySqlDenied(
  pool: mysql.Pool,
  sql: string,
  description: string
) {
  let denied = false;
  try {
    await pool.query(sql);
  } catch (error) {
    const mysqlErr = error as { code?: string; message?: string };
    if (
      mysqlErr.code === "ER_TABLEACCESS_DENIED_ERROR" ||
      mysqlErr.code === "ER_DBACCESS_DENIED_ERROR" ||
      mysqlErr.code === "ER_SPECIFIC_ACCESS_DENIED_ERROR"
    ) {
      denied = true;
      console.log(`  [PASS] MySQL denied (${mysqlErr.code}): ${description}`);
    } else {
      throw error;
    }
  }
  assert.equal(denied, true, `Expected MySQL to deny: ${description}`);
}

function expectSqlGuardBlocked(
  sql: string,
  expectedCode: SqlGuardError["code"],
  description: string
) {
  assert.throws(
    () => validateAndSanitizeSql(sql),
    (err: unknown) => {
      assert(err instanceof SqlGuardError, `Expected SqlGuardError for: ${description}`);
      assert.equal(
        err.code,
        expectedCode,
        `Expected ${expectedCode}, got ${err.code} for: ${description}`
      );
      return true;
    }
  );
  console.log(`  [PASS] sql-guard blocked (${expectedCode}): ${description}`);
}

async function main() {
  console.log("1. Verifying sql-guard defense-in-depth rules...");

  // Allowed queries
  const valid1 = validateAndSanitizeSql(
    "SELECT region, SUM(total_amount) AS revenue FROM sales_records WHERE order_status = 'COMPLETED' GROUP BY region"
  );
  assert.match(valid1.sql, /LIMIT 100$/);
  assert.deepEqual(valid1.tables, ["sales_records"]);
  console.log("  [PASS] sql-guard allowed sales_records aggregation & injected LIMIT 100");

  const valid2 = validateAndSanitizeSql(
    "WITH regional AS (SELECT region, total_amount FROM sales_records) SELECT region, SUM(total_amount) FROM regional GROUP BY region LIMIT 9999"
  );
  assert.equal(valid2.appliedLimit, 200);
  assert.match(valid2.sql, /LIMIT 200$/);
  console.log("  [PASS] sql-guard allowed CTE and capped LIMIT 9999 -> 200");

  // Blocked queries
  expectSqlGuardBlocked(
    "DELETE FROM sales_records WHERE 1=1",
    "NOT_SELECT",
    "DELETE statement"
  );
  expectSqlGuardBlocked(
    "SELECT * FROM sales_records; DROP TABLE sales_records;",
    "MULTIPLE_STATEMENTS",
    "Stacked multi-statement injection"
  );
  expectSqlGuardBlocked(
    "SELECT * FROM sales_records -- bypass",
    "COMMENTS_NOT_ALLOWED",
    "Inline SQL comment"
  );
  expectSqlGuardBlocked(
    "SELECT email, password_hash FROM users",
    "FORBIDDEN_KEYWORD",
    "Direct query on users table"
  );
  expectSqlGuardBlocked(
    "SELECT * FROM sales_records JOIN ai_usage_logs ON 1=1",
    "FORBIDDEN_KEYWORD",
    "Join against ai_usage_logs"
  );
  expectSqlGuardBlocked(
    "SELECT SLEEP(10) FROM sales_records",
    "FORBIDDEN_KEYWORD",
    "Time-based DoS function SLEEP()"
  );

  console.log("\n2. Verifying Prisma (copilot_app RW) seeded records...");
  const prisma = new PrismaClient();
  try {
    const [users, datasets, salesRecords, invoices, sessions, messages, logs] =
      await Promise.all([
        prisma.user.count(),
        prisma.dataset.count(),
        prisma.salesRecord.count(),
        prisma.invoiceDocument.count(),
        prisma.chatSession.count(),
        prisma.chatMessage.count(),
        prisma.aiUsageLog.count(),
      ]);

    console.log("  [PASS] Prisma table counts:", {
      users,
      datasets,
      salesRecords,
      invoices,
      sessions,
      messages,
      logs,
    });
    assert(users >= 2, "Expected at least 2 seeded users");
    assert(datasets >= 2, "Expected at least 2 seeded datasets");
    assert(salesRecords >= 100, "Expected at least 100 seeded sales records");
    assert(invoices >= 10, "Expected at least 10 seeded invoices");
  } finally {
    await prisma.$disconnect();
  }

  console.log("\n3. Verifying MySQL `ai_readonly` least-privilege isolation...");
  const readonlyUrl = process.env.DATABASE_READONLY_URL;
  assert(readonlyUrl, "DATABASE_READONLY_URL must be defined in .env");

  const parsed = new URL(readonlyUrl);
  const readonlyPool = mysql.createPool({
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 3307,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ""),
    multipleStatements: false,
  });

  try {
    // Allowed SELECT on business tables
    for (const table of ["datasets", "sales_records", "invoice_documents"]) {
      const [rows] = await readonlyPool.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM ${table}`
      );
      console.log(`  [PASS] ai_readonly SELECT on ${table}: count = ${rows[0].cnt}`);
    }

    // Verify dataset-level row isolation via sql-guard derived-table scoping
    const scopedAll = validateAndSanitizeSql(
      "SELECT COUNT(*) AS cnt FROM sales_records",
      {
        datasetId: "ds_thailand_sales_fy2526",
        allowedTables: ["datasets", "sales_records"],
      }
    );
    const [scopedRows] = await readonlyPool.query<RowDataPacket[]>(scopedAll.sql);
    assert.equal(
      Number(scopedRows[0].cnt),
      80,
      "Expected dataset-scoped query to return only ds_thailand_sales_fy2526 rows (80)"
    );
    console.log(
      `  [PASS] Dataset isolation scoped unscoped SELECT to 80 rows (isolated from 40 other-dataset rows)`
    );

    const crossDatasetAttempt = validateAndSanitizeSql(
      "SELECT COUNT(*) AS cnt FROM sales_records WHERE dataset_id = 'ds_enterprise_b2b_2026'",
      {
        datasetId: "ds_thailand_sales_fy2526",
        allowedTables: ["datasets", "sales_records"],
      }
    );
    const [crossRows] = await readonlyPool.query<RowDataPacket[]>(
      crossDatasetAttempt.sql
    );
    assert.equal(
      Number(crossRows[0].cnt),
      0,
      "Expected cross-dataset attempt to return 0 rows"
    );
    console.log(
      `  [PASS] Dataset isolation blocked cross-dataset WHERE clause (0 rows leaked)`
    );

    assert.throws(
      () =>
        validateAndSanitizeSql("SELECT * FROM invoice_documents", {
          datasetId: "ds_thailand_sales_fy2526",
          allowedTables: ["datasets", "sales_records"],
        }),
      (err: unknown) =>
        err instanceof SqlGuardError && err.code === "TABLE_NOT_ALLOWED"
    );
    console.log(
      `  [PASS] Dataset-scoped allowlist rejected invoice_documents access`
    );

    // Denied SELECT on sensitive tables
    await expectMySqlDenied(
      readonlyPool,
      "SELECT id, email FROM users LIMIT 1",
      "SELECT on users"
    );
    await expectMySqlDenied(
      readonlyPool,
      "SELECT id FROM chat_sessions LIMIT 1",
      "SELECT on chat_sessions"
    );
    await expectMySqlDenied(
      readonlyPool,
      "SELECT id FROM chat_messages LIMIT 1",
      "SELECT on chat_messages"
    );
    await expectMySqlDenied(
      readonlyPool,
      "SELECT id FROM ai_usage_logs LIMIT 1",
      "SELECT on ai_usage_logs"
    );

    // Denied DML/DDL on allowed business tables
    await expectMySqlDenied(
      readonlyPool,
      "DELETE FROM sales_records WHERE id = 'nonexistent'",
      "DELETE on sales_records"
    );
    await expectMySqlDenied(
      readonlyPool,
      "UPDATE datasets SET name = 'hacked' WHERE id = 'nonexistent'",
      "UPDATE on datasets"
    );
    await expectMySqlDenied(
      readonlyPool,
      "DROP TABLE invoice_documents",
      "DROP TABLE invoice_documents"
    );
  } finally {
    await readonlyPool.end();
  }

  console.log("\nAll database security & sql-guard verifications passed!");
}

main().catch((error) => {
  console.error("Security verification failed:", error);
  process.exitCode = 1;
});
