import { Suspense } from "react";
import {
  getSingleSearchParam,
  type AsyncPageProps,
} from "@/types/next";

type ChatSessionPageProps = AsyncPageProps<
  { sessionId: string },
  { mode?: string | string[] }
>;

async function ChatSessionStub({
  params,
  searchParams,
}: ChatSessionPageProps) {
  const [{ sessionId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const mode = getSingleSearchParam(resolvedSearchParams.mode) ?? "HYBRID";

  return (
    <section className="space-y-2">
      <h1 className="text-xl font-semibold">Chat Session: {sessionId}</h1>
      <p className="text-sm text-neutral-600">
        Dynamic route stub (mode={mode}).
      </p>
    </section>
  );
}

export default function ChatSessionPage({
  params,
  searchParams,
}: ChatSessionPageProps) {
  return (
    <Suspense fallback={<div className="text-sm">Loading chat session...</div>}>
      <ChatSessionStub params={params} searchParams={searchParams} />
    </Suspense>
  );
}
