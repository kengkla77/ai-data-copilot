import { Suspense } from "react";
import { CopilotWorkspace } from "@/components/copilot/copilot-workspace";
import { prisma } from "@/lib/db";
import { getSingleSearchParam, type AsyncPageProps } from "@/types/next";

type CopilotPageProps = AsyncPageProps<
  Record<string, never>,
  { datasetId?: string | string[] }
>;

async function CopilotPageContent({
  searchParams,
}: Pick<CopilotPageProps, "searchParams">) {
  const [resolvedSearchParams, datasets] = await Promise.all([
    searchParams,
    prisma.dataset.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        rowCount: true,
        sourceFileName: true,
      },
    }),
  ]);

  const initialDatasetId = getSingleSearchParam(resolvedSearchParams.datasetId);

  return (
    <CopilotWorkspace
      datasets={datasets}
      initialDatasetId={initialDatasetId}
    />
  );
}

export default function CopilotPage({ searchParams }: CopilotPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/80" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" />
        </div>
      }
    >
      <CopilotPageContent searchParams={searchParams} />
    </Suspense>
  );
}
