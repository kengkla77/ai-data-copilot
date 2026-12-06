import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { AsyncRouteContext } from "@/types/next";

/**
 * Example Next.js 16 dynamic Route Handler demonstrating async `context.params`.
 */
export async function GET(
  request: NextRequest,
  context: AsyncRouteContext<{ datasetId: string }>
) {
  const { datasetId } = await context.params;
  const includeSample = request.nextUrl.searchParams.get("sample") === "true";

  const dataset = await prisma.dataset.findUnique({
    where: { id: datasetId },
    include: includeSample
      ? {
          salesRecords: {
            take: 5,
            orderBy: { orderDate: "desc" },
          },
        }
      : undefined,
  });

  if (!dataset) {
    return NextResponse.json(
      { error: "Dataset not found", datasetId },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: dataset }, { status: 200 });
}
