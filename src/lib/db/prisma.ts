import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Main Read/Write Prisma Client singleton.
 * Connects via DATABASE_URL (`copilot_app` user).
 * Never pass untrusted AI-generated raw SQL through this client; use
 * `executeReadOnlyQuery` from `@/lib/db/readonly-pool` instead.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
