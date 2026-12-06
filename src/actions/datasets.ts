"use server";

import { prisma } from "@/lib/db";
import { actionError, actionOk, type ActionResult } from "./types";

export interface DatasetSummary {
  id: string;
  name: string;
  description: string | null;
  sourceFileName: string;
  rowCount: number;
  status: string;
  createdAt: string;
}

/**
 * Lists uploaded datasets (server action stub ready for dashboard UI phase).
 */
export async function listDatasetsAction(): Promise<
  ActionResult<DatasetSummary[]>
> {
  try {
    const datasets = await prisma.dataset.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        sourceFileName: true,
        rowCount: true,
        status: true,
        createdAt: true,
      },
    });

    return actionOk(
      datasets.map((ds) => ({
        ...ds,
        createdAt: ds.createdAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error("listDatasetsAction failed:", error);
    return actionError("DATABASE_ERROR", "Unable to load datasets.");
  }
}
