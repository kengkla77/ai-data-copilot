import "server-only";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "./session";

const DEFAULT_DEMO_EMAIL = "demo@copilot.demo";

export interface ResolvedActor {
  id: string;
  email: string;
  name: string;
  role: string;
}

/**
 * Resolves the acting user for API routes and Server Actions:
 * 1. Explicit `userId` (if supplied and active)
 * 2. Signed HTTP-only session cookie (`getCurrentUser()`)
 * 3. Seeded `DEMO_USER` account (`demo@copilot.demo`) fallback for direct API testing
 */
export async function resolveApiUser(
  explicitUserId?: string
): Promise<ResolvedActor | null> {
  if (explicitUserId) {
    return prisma.user.findFirst({
      where: { id: explicitUserId, isActive: true },
      select: { id: true, email: true, name: true, role: true },
    });
  }

  try {
    const sessionUser = await getCurrentUser();
    if (sessionUser) {
      const dbUser = await prisma.user.findFirst({
        where: { id: sessionUser.id, isActive: true },
        select: { id: true, email: true, name: true, role: true },
      });
      if (dbUser) {
        return dbUser;
      }
    }
  } catch {
    // cookies() may be unavailable outside request scope (e.g., CLI scripts)
  }

  const demoUser = await prisma.user.findFirst({
    where: { email: DEFAULT_DEMO_EMAIL, isActive: true },
    select: { id: true, email: true, name: true, role: true },
  });

  if (demoUser) {
    return demoUser;
  }

  return prisma.user.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, name: true, role: true },
  });
}
