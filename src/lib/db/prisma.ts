import "server-only";
import { PrismaClient } from "@prisma/client";
import { createDemoPrismaClient } from "./demo-prisma";
import { isDemoMode } from "./mode";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  demoPrisma: PrismaClient | undefined;
};

function getRealPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({
      log:
        process.env.NODE_ENV === "development"
          ? ["warn", "error"]
          : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

function getDemoPrismaClient(): PrismaClient {
  if (!globalForPrisma.demoPrisma) {
    globalForPrisma.demoPrisma = createDemoPrismaClient();
  }
  return globalForPrisma.demoPrisma;
}

function getActivePrismaClient(): PrismaClient {
  return isDemoMode() ? getDemoPrismaClient() : getRealPrismaClient();
}

/**
 * Main Read/Write Prisma Client proxy.
 * - Production / Local Docker MySQL: connects via DATABASE_URL (`copilot_app`).
 * - Zero-Config Vercel Demo Mode (`DEMO_MODE=true` or omitted `DATABASE_URL`):
 *   transparently delegates to the in-memory Thai/English demo store.
 *
 * Never pass untrusted AI-generated raw SQL through this client; always use
 * `executeReadOnlyQuery` from `@/lib/db/readonly-pool`.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const active = getActivePrismaClient();
    const value = Reflect.get(active, prop, receiver);
    return typeof value === "function" ? value.bind(active) : value;
  },
});
