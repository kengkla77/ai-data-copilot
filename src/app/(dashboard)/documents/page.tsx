import { Suspense } from "react";
import { listInvoicesAction } from "@/actions/invoices";
import { DocumentParserWorkspace } from "@/components/documents/document-parser-workspace";

async function DocumentsPageContent() {
  const result = await listInvoicesAction();
  const initialInvoices = result.ok ? result.data : [];

  return <DocumentParserWorkspace initialInvoices={initialInvoices} />;
}

export default function DocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <DocumentsPageContent />
    </Suspense>
  );
}
