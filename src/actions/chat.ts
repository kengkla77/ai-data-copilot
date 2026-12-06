"use server";

import { prisma } from "@/lib/db";
import { actionError, actionOk, type ActionResult } from "./types";

export interface ChatSessionSummary {
  id: string;
  title: string;
  mode: string;
  updatedAt: string;
}

/**
 * Lists recent copilot chat sessions (server action stub ready for chat UI phase).
 */
export async function listChatSessionsAction(
  userId?: string
): Promise<ActionResult<ChatSessionSummary[]>> {
  try {
    const sessions = await prisma.chatSession.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { updatedAt: "desc" },
      take: 25,
      select: {
        id: true,
        title: true,
        mode: true,
        updatedAt: true,
      },
    });

    return actionOk(
      sessions.map((session) => ({
        ...session,
        updatedAt: session.updatedAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error("listChatSessionsAction failed:", error);
    return actionError("DATABASE_ERROR", "Unable to load chat sessions.");
  }
}
