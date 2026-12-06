import { Suspense } from "react";
import { AiLogStatus } from "@prisma/client";
import { AdminUsageClient } from "@/components/admin/admin-usage-client";
import type {
  FeatureUsageBreakdown,
  LatencySeriesPoint,
} from "@/components/admin/usage-charts";
import { prisma } from "@/lib/db";

async function AdminUsageContent() {
  const [agg, featureGroups, statusGroups, recentLogs] = await Promise.all([
    prisma.aiUsageLog.aggregate({
      _count: { id: true },
      _sum: {
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
        cost: true,
      },
      _avg: { latency: true },
    }),
    prisma.aiUsageLog.groupBy({
      by: ["feature"],
      _count: { id: true },
      _sum: {
        promptTokens: true,
        completionTokens: true,
        cost: true,
      },
      _avg: { latency: true },
      orderBy: { feature: "asc" },
    }),
    prisma.aiUsageLog.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
    prisma.aiUsageLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        user: {
          select: { name: true, role: true },
        },
      },
    }),
  ]);

  const totalCalls = agg._count.id ?? 0;
  const statusCounts = new Map<AiLogStatus, number>();
  for (const row of statusGroups) {
    statusCounts.set(row.status, row._count.id);
  }
  const successCount = statusCounts.get(AiLogStatus.SUCCESS) ?? 0;
  const blockedCount = statusCounts.get(AiLogStatus.BLOCKED) ?? 0;
  const errorCount = statusCounts.get(AiLogStatus.ERROR) ?? 0;

  const byFeature: FeatureUsageBreakdown[] = featureGroups.map((group) => ({
    feature: group.feature,
    calls: group._count.id,
    promptTokens: group._sum.promptTokens ?? 0,
    completionTokens: group._sum.completionTokens ?? 0,
    costUsd: Number(group._sum.cost ?? 0),
    avgLatencyMs: Math.round(group._avg.latency ?? 0),
  }));

  const latencySeries: LatencySeriesPoint[] = [...recentLogs]
    .slice(0, 15)
    .reverse()
    .map((log, idx) => ({
      label: `#${idx + 1}`,
      feature: log.feature,
      latencyMs: log.latency,
      costUsd: Number(log.cost),
      totalTokens: log.totalTokens,
    }));

  return (
    <AdminUsageClient
      data={{
        totalCalls,
        totalPromptTokens: agg._sum.promptTokens ?? 0,
        totalCompletionTokens: agg._sum.completionTokens ?? 0,
        totalTokens: agg._sum.totalTokens ?? 0,
        totalCostUsd: Number(agg._sum.cost ?? 0),
        avgLatencyMs: Math.round(agg._avg.latency ?? 0),
        successCount,
        blockedCount,
        errorCount,
        successRate:
          totalCalls > 0 ? Math.round((successCount / totalCalls) * 100) : 100,
        byFeature,
        latencySeries,
        recentLogs: recentLogs.map((log) => ({
          id: log.id,
          createdAt: log.createdAt.toISOString().replace("T", " ").slice(0, 19),
          userName: log.user.name,
          userRole: log.user.role,
          feature: log.feature,
          model: log.model,
          promptTokens: log.promptTokens,
          completionTokens: log.completionTokens,
          costUsd: Number(log.cost),
          latencyMs: log.latency,
          status: log.status,
          errorMessage: log.errorMessage,
        })),
      }}
    />
  );
}

export default function AdminUsagePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-72 animate-pulse rounded-xl bg-slate-200" />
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
      <AdminUsageContent />
    </Suspense>
  );
}
