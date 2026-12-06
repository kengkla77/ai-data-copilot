import { Suspense } from "react";
import {
  getSingleSearchParam,
  type AsyncPageProps,
} from "@/types/next";

type DatasetDetailPageProps = AsyncPageProps<
  { datasetId: string },
  { page?: string | string[]; region?: string | string[] }
>;

async function DatasetDetailStub({
  params,
  searchParams,
}: DatasetDetailPageProps) {
  const [{ datasetId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);

  const page = getSingleSearchParam(resolvedSearchParams.page) ?? "1";
  const region = getSingleSearchParam(resolvedSearchParams.region) ?? "all";

  return (
    <section className="space-y-2">
      <h1 className="text-xl font-semibold">Dataset: {datasetId}</h1>
      <p className="text-sm text-neutral-600">
        Dynamic route stub (page={page}, region={region}).
      </p>
    </section>
  );
}

export default function DatasetDetailPage({
  params,
  searchParams,
}: DatasetDetailPageProps) {
  return (
    <Suspense fallback={<div className="text-sm">Loading dataset...</div>}>
      <DatasetDetailStub params={params} searchParams={searchParams} />
    </Suspense>
  );
}
