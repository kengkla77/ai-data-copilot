import { NextResponse } from "next/server";
import { pingReadOnlyPool, prisma } from "@/lib/db";

/**
 * Verifies both database connection planes:
 * 1. Main Prisma RW pool (`copilot_app`)
 * 2. Restricted `mysql2` read-only pool (`ai_readonly`)
 */
export async function GET() {
  try {
    const prismaStart = performance.now();
    await prisma.$queryRaw`SELECT 1`;
    const prismaLatencyMs = Math.round(performance.now() - prismaStart);

    const readonlyStatus = await pingReadOnlyPool();

    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
        databases: {
          prismaReadWrite: {
            ok: true,
            latencyMs: prismaLatencyMs,
          },
          aiReadOnlyPool: readonlyStatus,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Database health check failed";

    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        error: message,
      },
      { status: 503 }
    );
  }
}
