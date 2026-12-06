import { NextResponse } from "next/server";
import { isDemoMode, pingReadOnlyPool, prisma } from "@/lib/db";

/**
 * Verifies both database connection planes:
 * 1. Main Prisma RW pool (`copilot_app`, or Demo Sandbox in-memory adapter)
 * 2. Restricted read-only SQL plane (`ai_readonly` mysql2 pool, or AlaSQL sandbox)
 */
export async function GET() {
  try {
    const demoMode = isDemoMode();
    const prismaStart = performance.now();
    await prisma.$queryRaw`SELECT 1`;
    const prismaLatencyMs = Math.round(performance.now() - prismaStart);

    const readonlyStatus = await pingReadOnlyPool();

    return NextResponse.json(
      {
        status: "ok",
        mode: demoMode ? "demo-sandbox" : "mysql",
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
