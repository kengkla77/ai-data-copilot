import { NextRequest, NextResponse } from "next/server";
import {
  AiLogStatus,
  CopilotMode,
  MessageRole,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import {
  SqlGuardError,
  buildDatasetTextToSqlSystemPrompt,
  extractSqlFromModelOutput,
  generateGeminiStructured,
  getDefaultGeminiModel,
  textToSqlOutputSchema,
  textToSqlResponseJsonSchema,
  type DatasetPromptContext,
} from "@/lib/ai";
import { resolveApiUser } from "@/lib/auth/resolve-user";
import { executeReadOnlyQuery, prisma } from "@/lib/db";

const chatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Question must be at least 2 characters.")
    .max(2000, "Question cannot exceed 2000 characters."),
  datasetId: z
    .string()
    .trim()
    .min(1, "datasetId is required.")
    .max(64, "Invalid datasetId."),
  sessionId: z.string().trim().min(1).max(64).optional(),
  userId: z.string().trim().min(1).max(64).optional(),
});

function serializeSqlRows(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  return rows.map((row) => {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === "bigint") {
        normalized[key] = Number.isSafeInteger(Number(value))
          ? Number(value)
          : value.toString();
      } else if (value instanceof Date) {
        normalized[key] = value.toISOString();
      } else {
        normalized[key] = value;
      }
    }
    return normalized;
  });
}

async function buildDatasetContext(
  datasetId: string
): Promise<DatasetPromptContext | null> {
  const dataset = await prisma.dataset.findUnique({
    where: { id: datasetId },
    select: {
      id: true,
      name: true,
      description: true,
      sourceFileName: true,
      rowCount: true,
    },
  });

  if (!dataset) {
    return null;
  }

  const [sampleRecords, regionGroups, categoryGroups, segmentGroups, dateAgg] =
    await Promise.all([
      prisma.salesRecord.findMany({
        where: { datasetId: dataset.id },
        orderBy: { orderDate: "desc" },
        take: 5,
        select: {
          orderCode: true,
          orderDate: true,
          customerName: true,
          customerSegment: true,
          region: true,
          province: true,
          productName: true,
          category: true,
          quantity: true,
          unitPrice: true,
          discountAmount: true,
          totalAmount: true,
          orderStatus: true,
          paymentMethod: true,
          salesRep: true,
        },
      }),
      prisma.salesRecord.findMany({
        where: { datasetId: dataset.id },
        distinct: ["region"],
        select: { region: true },
      }),
      prisma.salesRecord.findMany({
        where: { datasetId: dataset.id },
        distinct: ["category"],
        select: { category: true },
      }),
      prisma.salesRecord.findMany({
        where: { datasetId: dataset.id },
        distinct: ["customerSegment"],
        select: { customerSegment: true },
      }),
      prisma.salesRecord.aggregate({
        where: { datasetId: dataset.id },
        _min: { orderDate: true },
        _max: { orderDate: true },
      }),
    ]);

  return {
    datasetId: dataset.id,
    datasetName: dataset.name,
    description: dataset.description,
    sourceFileName: dataset.sourceFileName,
    rowCount: dataset.rowCount,
    distinctRegions: regionGroups.map((r) => r.region),
    distinctCategories: categoryGroups.map((c) => c.category),
    distinctSegments: segmentGroups.map((s) => s.customerSegment),
    dateRange: {
      min: dateAgg._min.orderDate?.toISOString().slice(0, 10) ?? null,
      max: dateAgg._max.orderDate?.toISOString().slice(0, 10) ?? null,
    },
    sampleRows: sampleRecords.map((row) => ({
      order_code: row.orderCode,
      order_date: row.orderDate.toISOString().slice(0, 10),
      customer_name: row.customerName,
      customer_segment: row.customerSegment,
      region: row.region,
      province: row.province,
      product_name: row.productName,
      category: row.category,
      quantity: row.quantity,
      unit_price: row.unitPrice.toString(),
      discount_amount: row.discountAmount.toString(),
      total_amount: row.totalAmount.toString(),
      order_status: row.orderStatus,
      payment_method: row.paymentMethod,
      sales_rep: row.salesRep,
    })),
  };
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      { status: 400 }
    );
  }

  const parsedInput = chatRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: parsedInput.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; "),
        },
      },
      { status: 400 }
    );
  }

  const { question, datasetId, sessionId, userId } = parsedInput.data;

  // 1. Resolve acting user
  const actor = await resolveApiUser(userId);
  if (!actor) {
    return NextResponse.json(
      {
        error: {
          code: "USER_NOT_FOUND",
          message: "No active user found. Seed the database or provide a valid userId.",
        },
      },
      { status: 401 }
    );
  }

  // 2. Load selected dataset context + sample rows
  const datasetContext = await buildDatasetContext(datasetId);
  if (!datasetContext) {
    return NextResponse.json(
      {
        error: {
          code: "DATASET_NOT_FOUND",
          message: `Dataset '${datasetId}' was not found.`,
        },
      },
      { status: 404 }
    );
  }

  // 3. Resolve or create ChatSession
  let activeSessionId: string;
  let recentHistoryText = "";

  if (sessionId) {
    const existingSession = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 4,
          select: {
            role: true,
            content: true,
            generatedSql: true,
          },
        },
      },
    });

    if (!existingSession) {
      return NextResponse.json(
        {
          error: {
            code: "SESSION_NOT_FOUND",
            message: `ChatSession '${sessionId}' was not found.`,
          },
        },
        { status: 404 }
      );
    }

    if (userId && existingSession.userId !== actor.id) {
      return NextResponse.json(
        {
          error: {
            code: "FORBIDDEN",
            message: "You do not have access to this chat session.",
          },
        },
        { status: 403 }
      );
    }

    activeSessionId = existingSession.id;

    if (existingSession.messages.length > 0) {
      const ordered = [...existingSession.messages].reverse();
      recentHistoryText = [
        "Recent conversation context:",
        ...ordered.map((msg) =>
          msg.generatedSql
            ? `${msg.role}: ${msg.content} (SQL: ${msg.generatedSql})`
            : `${msg.role}: ${msg.content}`
        ),
        "",
      ].join("\n");
    }
  } else {
    const createdSession = await prisma.chatSession.create({
      data: {
        userId: actor.id,
        title: question.slice(0, 80),
        mode: CopilotMode.DATA_SQL,
      },
      select: { id: true },
    });
    activeSessionId = createdSession.id;
  }

  // 4. Call Gemini (default: gemini-3.5-flash-lite) with Structured Outputs (JSON Schema)
  const activeModel = getDefaultGeminiModel();
  const systemInstruction = buildDatasetTextToSqlSystemPrompt(datasetContext);
  const prompt = `${recentHistoryText}Current user question: ${question}`;

  const aiStart = performance.now();
  let aiResult: Awaited<ReturnType<typeof generateGeminiStructured<z.infer<typeof textToSqlOutputSchema>>>>;

  try {
    aiResult = await generateGeminiStructured({
      model: activeModel,
      systemInstruction,
      contents: prompt,
      responseJsonSchema: textToSqlResponseJsonSchema,
      schema: textToSqlOutputSchema,
      temperature: 0.1,
      maxOutputTokens: 2048,
    });
  } catch (error) {
    const latencyMs = Math.round(performance.now() - aiStart);
    const errorMessage =
      error instanceof Error ? error.message : "Gemini Text-to-SQL generation failed.";

    await prisma.aiUsageLog.create({
      data: {
        userId: actor.id,
        sessionId: activeSessionId,
        feature: "text_to_sql",
        provider: "google-gemini",
        model: activeModel,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        cost: new Prisma.Decimal("0.000000"),
        latency: latencyMs,
        status: AiLogStatus.ERROR,
        errorMessage,
      },
    });

    return NextResponse.json(
      {
        error: {
          code: "AI_GENERATION_FAILED",
          message: errorMessage,
        },
        sessionId: activeSessionId,
      },
      { status: 502 }
    );
  }

  const candidateSql = extractSqlFromModelOutput(aiResult.data.sql);

  // 5. Validate SQL with sql-guard (enforcing dataset isolation) & execute via ai_readonly pool
  let queryResult: Awaited<ReturnType<typeof executeReadOnlyQuery>>;
  try {
    queryResult = await executeReadOnlyQuery(candidateSql, {
      datasetId: datasetContext.datasetId,
      allowedTables: ["datasets", "sales_records"],
    });
  } catch (error) {
    const isBlocked = error instanceof SqlGuardError;
    const errorCode = isBlocked ? error.code : "SQL_EXECUTION_ERROR";
    const errorMessage =
      error instanceof Error ? error.message : "Failed to execute generated SQL query.";

    await prisma.aiUsageLog.create({
      data: {
        userId: actor.id,
        sessionId: activeSessionId,
        feature: "text_to_sql",
        provider: "google-gemini",
        model: aiResult.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        cost: new Prisma.Decimal(aiResult.costUsd.toFixed(6)),
        latency: aiResult.latencyMs,
        status: isBlocked ? AiLogStatus.BLOCKED : AiLogStatus.ERROR,
        errorMessage,
      },
    });

    return NextResponse.json(
      {
        error: {
          code: errorCode,
          message: errorMessage,
        },
        sessionId: activeSessionId,
        generatedSql: candidateSql,
        usage: {
          model: aiResult.model,
          promptTokens: aiResult.promptTokens,
          completionTokens: aiResult.completionTokens,
          totalTokens: aiResult.totalTokens,
          costUsd: aiResult.costUsd,
          latencyMs: aiResult.latencyMs,
        },
      },
      { status: 422 }
    );
  }

  const serializedRows = serializeSqlRows(queryResult.rows);

  // 6. Persist ChatMessages and AiUsageLog atomically
  const [, assistantMessage, usageLog] = await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        sessionId: activeSessionId,
        role: MessageRole.USER,
        content: question,
      },
    }),
    prisma.chatMessage.create({
      data: {
        sessionId: activeSessionId,
        role: MessageRole.ASSISTANT,
        content: aiResult.data.summary,
        generatedSql: queryResult.sanitizedSql,
        queryResultMeta: {
          datasetId: datasetContext.datasetId,
          rowCount: queryResult.rowCount,
          columns: queryResult.columns,
          executionTimeMs: queryResult.executionTimeMs,
          chartType: aiResult.data.chartType,
          xAxis: aiResult.data.xAxis,
          yAxis: aiResult.data.yAxis,
        },
      },
      select: { id: true, createdAt: true },
    }),
    prisma.aiUsageLog.create({
      data: {
        userId: actor.id,
        sessionId: activeSessionId,
        feature: "text_to_sql",
        provider: "google-gemini",
        model: aiResult.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        cost: new Prisma.Decimal(aiResult.costUsd.toFixed(6)),
        latency: aiResult.latencyMs,
        status: AiLogStatus.SUCCESS,
      },
      select: { id: true },
    }),
    prisma.chatSession.update({
      where: { id: activeSessionId },
      data: { updatedAt: new Date() },
    }),
  ]);

  return NextResponse.json(
    {
      sessionId: activeSessionId,
      messageId: assistantMessage.id,
      datasetId: datasetContext.datasetId,
      sql: queryResult.sanitizedSql,
      modelSql: candidateSql,
      summary: aiResult.data.summary,
      chart: {
        chartType: aiResult.data.chartType,
        xAxis: aiResult.data.xAxis,
        yAxis: aiResult.data.yAxis,
      },
      data: {
        columns: queryResult.columns,
        rows: serializedRows,
        rowCount: queryResult.rowCount,
        appliedLimit: queryResult.appliedLimit,
        executionTimeMs: queryResult.executionTimeMs,
      },
      usage: {
        logId: usageLog.id,
        model: aiResult.model,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        costUsd: aiResult.costUsd,
        latencyMs: aiResult.latencyMs,
      },
    },
    { status: 200 }
  );
}
