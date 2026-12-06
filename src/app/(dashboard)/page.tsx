import { Suspense } from "react";
import { OrderStatus } from "@prisma/client";
import { OverviewClient } from "@/components/overview/overview-client";
import { requireCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

async function OverviewContent() {
  const [
    user,
    salesCount,
    completedSalesAgg,
    invoiceCount,
    overdueInvoiceAgg,
    aiUsageAgg,
    datasets,
  ] = await Promise.all([
    requireCurrentUser(),
    prisma.salesRecord.count(),
    prisma.salesRecord.aggregate({
      where: { orderStatus: OrderStatus.COMPLETED },
      _sum: { totalAmount: true },
    }),
    prisma.invoiceDocument.count(),
    prisma.invoiceDocument.aggregate({
      where: { status: "OVERDUE" },
      _count: { id: true },
      _sum: { totalAmount: true },
    }),
    prisma.aiUsageLog.aggregate({
      _count: { id: true },
      _sum: { totalTokens: true, cost: true },
      _avg: { latency: true },
    }),
    prisma.dataset.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        sourceFileName: true,
        rowCount: true,
      },
    }),
  ]);

  return (
    <OverviewClient
      data={{
        userFirstName: user.name.split(" ")[0] ?? user.name,
        salesCount,
        completedRevenue: Number(completedSalesAgg._sum.totalAmount ?? 0),
        invoiceCount,
        overdueCount: overdueInvoiceAgg._count.id ?? 0,
        overdueTotal: Number(overdueInvoiceAgg._sum.totalAmount ?? 0),
        totalAiQueries: aiUsageAgg._count.id ?? 0,
        totalTokens: aiUsageAgg._sum.totalTokens ?? 0,
        totalCostUsd: Number(aiUsageAgg._sum.cost ?? 0),
        avgLatencyMs: Math.round(aiUsageAgg._avg.latency ?? 0),
        datasets,
      }}
    />
  );
}

export default function DashboardOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-2xl bg-slate-200/80"
              />
            ))}
          </div>
        </div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
