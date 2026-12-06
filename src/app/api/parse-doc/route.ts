import { NextRequest, NextResponse } from "next/server";
import { AiLogStatus, Prisma } from "@prisma/client";
import {
  buildInvoiceExtractionSystemPrompt,
  generateGeminiStructured,
  getDefaultGeminiModel,
  parsedInvoiceOutputSchema,
  parsedInvoiceResponseJsonSchema,
} from "@/lib/ai";
import { resolveApiUser } from "@/lib/auth/resolve-user";
import { prisma } from "@/lib/db";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

function normalizeMimeType(mimeType: string): string {
  const lowered = mimeType.toLowerCase().trim();
  return lowered === "image/jpg" ? "image/jpeg" : lowered;
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_FORM_DATA",
          message: "Request must be multipart/form-data with an uploaded file.",
        },
      },
      { status: 400 }
    );
  }

  const uploadedEntry =
    formData.get("file") ?? formData.get("document") ?? formData.get("image");

  if (!(uploadedEntry instanceof File) || uploadedEntry.size === 0) {
    return NextResponse.json(
      {
        error: {
          code: "FILE_REQUIRED",
          message:
            "Please upload a non-empty receipt or invoice file in the 'file' form field.",
        },
      },
      { status: 400 }
    );
  }

  if (uploadedEntry.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        error: {
          code: "FILE_TOO_LARGE",
          message: `File exceeds the maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`,
        },
      },
      { status: 413 }
    );
  }

  const mimeType = normalizeMimeType(uploadedEntry.type);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      {
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: `Unsupported file type '${uploadedEntry.type || "unknown"}'. Allowed types: JPEG, PNG, WEBP, HEIC, HEIF, or PDF.`,
        },
      },
      { status: 415 }
    );
  }

  const rawUserId = formData.get("userId");
  const explicitUserId =
    typeof rawUserId === "string" && rawUserId.trim()
      ? rawUserId.trim()
      : undefined;

  const rawHint = formData.get("hint");
  const hint =
    typeof rawHint === "string" && rawHint.trim()
      ? rawHint.trim().slice(0, 500)
      : undefined;

  const actor = await resolveApiUser(explicitUserId);
  if (!actor) {
    return NextResponse.json(
      {
        error: {
          code: "USER_NOT_FOUND",
          message:
            "No active user found. Seed the database or provide a valid userId.",
        },
      },
      { status: 401 }
    );
  }

  // Convert uploaded File to base64 inlineData for Gemini Multimodal input
  const arrayBuffer = await uploadedEntry.arrayBuffer();
  const base64Data = Buffer.from(arrayBuffer).toString("base64");

  const userInstruction = hint
    ? `Extract all invoice/receipt details and line items into the required JSON schema. Additional context: ${hint}`
    : "Extract all invoice/receipt details and line items from this document into the required JSON schema.";

  const activeModel = getDefaultGeminiModel();
  const aiStart = performance.now();

  try {
    const aiResult = await generateGeminiStructured({
      model: activeModel,
      systemInstruction: buildInvoiceExtractionSystemPrompt(),
      contents: [
        {
          role: "user",
          parts: [
            { text: userInstruction },
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      responseJsonSchema: parsedInvoiceResponseJsonSchema,
      schema: parsedInvoiceOutputSchema,
      temperature: 0.0,
      maxOutputTokens: 4096,
    });

    const usageLog = await prisma.aiUsageLog.create({
      data: {
        userId: actor.id,
        sessionId: null,
        feature: "invoice_extraction",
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
    });

    // Return extracted JSON for user review before saving to InvoiceDocument
    return NextResponse.json(
      {
        status: "pending_review",
        file: {
          name: uploadedEntry.name,
          mimeType,
          sizeBytes: uploadedEntry.size,
        },
        extracted: aiResult.data,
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
  } catch (error) {
    const latencyMs = Math.round(performance.now() - aiStart);
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Failed to parse invoice/receipt document.";

    await prisma.aiUsageLog.create({
      data: {
        userId: actor.id,
        sessionId: null,
        feature: "invoice_extraction",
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
          code: "DOCUMENT_PARSE_FAILED",
          message: errorMessage,
        },
      },
      { status: 502 }
    );
  }
}
