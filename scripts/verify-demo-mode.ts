import assert from "node:assert/strict";

// Force Zero-Config Vercel Demo Mode BEFORE importing db modules
process.env.DEMO_MODE = "true";
delete process.env.DATABASE_URL;
delete process.env.DATABASE_READONLY_URL;

async function main() {
  const { isDemoMode, prisma, executeReadOnlyQuery, pingReadOnlyPool } =
    await import("../src/lib/db");
  const { SqlGuardError } = await import("../src/lib/ai/sql-guard");

  assert.equal(isDemoMode(), true, "Expected isDemoMode() to be true");
  console.log("[PASS] isDemoMode() detected zero-DATABASE_URL Demo Mode");

  // 1. Verify Demo Prisma read queries
  const [userCount, datasetCount, salesCount, invoiceCount, logCount] =
    await Promise.all([
      prisma.user.count(),
      prisma.dataset.count(),
      prisma.salesRecord.count(),
      prisma.invoiceDocument.count(),
      prisma.aiUsageLog.count(),
    ]);

  assert.equal(userCount, 2);
  assert.equal(datasetCount, 2);
  assert.equal(salesCount, 120);
  assert.equal(invoiceCount, 12);
  assert.equal(logCount, 3);
  console.log("[PASS] Demo Prisma seeded counts:", {
    userCount,
    datasetCount,
    salesCount,
    invoiceCount,
    logCount,
  });

  // 2. Verify Demo Prisma write + persistence in-memory
  const createdInvoice = await prisma.invoiceDocument.create({
    data: {
      invoiceNumber: "INV-DEMO-TEST-9999",
      vendorName: "บริษัท ทดสอบเดโม จำกัด",
      customerName: "Demo Analyst",
      issueDate: new Date("2026-12-01T00:00:00.000Z"),
      dueDate: new Date("2026-12-31T00:00:00.000Z"),
      subtotal: "1000.00",
      vatAmount: "70.00",
      totalAmount: "1070.00",
      currency: "THB",
      status: "ISSUED",
      uploadedById: "usr_demo_analyst",
    },
  });
  assert.equal(createdInvoice.invoiceNumber, "INV-DEMO-TEST-9999");
  assert.equal(await prisma.invoiceDocument.count(), 13);
  console.log("[PASS] Demo Prisma invoice create persisted in-memory");

  // 3. Verify AlaSQL read-only SQL + dataset isolation + GROUP BY + DATE_FORMAT
  const ping = await pingReadOnlyPool();
  assert.equal(ping.ok, true);
  assert.equal(ping.currentUser, "ai_readonly@demo-sandbox");

  const byCategory = await executeReadOnlyQuery(
    "SELECT category, COUNT(*) AS order_count, SUM(total_amount) AS revenue FROM sales_records WHERE order_status = 'COMPLETED' GROUP BY category ORDER BY revenue DESC",
    {
      datasetId: "ds_thailand_sales_fy2526",
      allowedTables: ["datasets", "sales_records"],
    }
  );
  assert(byCategory.rowCount > 0, "Expected non-empty category aggregation");
  console.log(
    `[PASS] AlaSQL GROUP BY category returned ${byCategory.rowCount} rows in ${byCategory.executionTimeMs} ms`
  );

  // Verify dataset scoping isolates 80 rows (not 120)
  const scopedCount = await executeReadOnlyQuery<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM sales_records",
    {
      datasetId: "ds_thailand_sales_fy2526",
      allowedTables: ["datasets", "sales_records"],
    }
  );
  assert.equal(Number(scopedCount.rows[0]?.cnt), 80);
  console.log("[PASS] AlaSQL dataset isolation returned exactly 80 rows");

  // Verify cross-dataset attempt returns 0
  const crossAttempt = await executeReadOnlyQuery<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM sales_records WHERE dataset_id = 'ds_enterprise_b2b_2026'",
    {
      datasetId: "ds_thailand_sales_fy2526",
      allowedTables: ["datasets", "sales_records"],
    }
  );
  assert.equal(Number(crossAttempt.rows[0]?.cnt), 0);
  console.log("[PASS] AlaSQL blocked cross-dataset WHERE clause (0 rows)");

  // Verify DATE_FORMAT MySQL compatibility function
  const monthly = await executeReadOnlyQuery(
    "SELECT DATE_FORMAT(order_date, '%Y-%m') AS month, SUM(total_amount) AS total_revenue FROM sales_records WHERE order_status = 'COMPLETED' GROUP BY DATE_FORMAT(order_date, '%Y-%m') ORDER BY month ASC",
    {
      datasetId: "ds_thailand_sales_fy2526",
      allowedTables: ["datasets", "sales_records"],
    }
  );
  assert(monthly.rowCount > 0, "Expected monthly DATE_FORMAT series");
  console.log(
    `[PASS] AlaSQL MySQL DATE_FORMAT() returned ${monthly.rowCount} monthly buckets`
  );

  // Verify sql-guard still blocks mutations & sensitive tables in Demo Mode
  await assert.rejects(
    () =>
      executeReadOnlyQuery("SELECT * FROM users", {
        datasetId: "ds_thailand_sales_fy2526",
        allowedTables: ["datasets", "sales_records"],
      }),
    (err: unknown) => err instanceof SqlGuardError
  );
  console.log("[PASS] sql-guard still blocks users/mutations in Demo Mode");

  console.log("\nAll Zero-Config Demo Mode verifications passed!");
}

main().catch((error) => {
  console.error("Demo mode verification failed:", error);
  process.exitCode = 1;
});
