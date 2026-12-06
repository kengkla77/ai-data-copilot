import { Suspense } from "react";
import {
  getSingleSearchParam,
  type AsyncPageProps,
} from "@/types/next";

type InvoiceDetailPageProps = AsyncPageProps<
  { invoiceId: string },
  { view?: string | string[] }
>;

async function InvoiceDetailStub({
  params,
  searchParams,
}: InvoiceDetailPageProps) {
  const [{ invoiceId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const view = getSingleSearchParam(resolvedSearchParams.view) ?? "summary";

  return (
    <section className="space-y-2">
      <h1 className="text-xl font-semibold">Invoice: {invoiceId}</h1>
      <p className="text-sm text-neutral-600">
        Dynamic route stub (view={view}).
      </p>
    </section>
  );
}

export default function InvoiceDetailPage({
  params,
  searchParams,
}: InvoiceDetailPageProps) {
  return (
    <Suspense fallback={<div className="text-sm">Loading invoice...</div>}>
      <InvoiceDetailStub params={params} searchParams={searchParams} />
    </Suspense>
  );
}
