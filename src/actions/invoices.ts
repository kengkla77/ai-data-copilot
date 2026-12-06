"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { resolveApiUser } from "@/lib/auth/resolve-user";
import { prisma } from "@/lib/db";
import { actionError, actionOk, type ActionResult } from "./types";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  vendorName: string;
  customerName: string;
  category: string | null;
  issueDate: string;
  dueDate: string;
  subtotal: string;
  vatAmount: string;
  totalAmount: string;
  currency: string;
  status: string;
  items: InvoiceLineItem[];
}

const saveInvoiceInputSchema = z.object({
  vendorName: z.string().trim().min(1, "Vendor name is required.").max(190),
  invoiceNumber: z.string().trim().max(100).optional(),
  customerName: z.string().trim().max(190).optional(),
  invoiceDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invoice date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  totalAmount: z.number().finite().min(0, "Total amount must be non-negative."),
  taxAmount: z.number().finite().min(0, "Tax amount must be non-negative."),
  category: z.string().trim().min(1, "Category is required.").max(100),
  status: z.nativeEnum(InvoiceStatus).optional().default(InvoiceStatus.ISSUED),
  sourceFileName: z.string().trim().max(180).optional(),
  items: z.array(
    z.object({
      description: z.string().trim().min(1, "Item description is required."),
      quantity: z.number().finite().min(0),
      unitPrice: z.number().finite().min(0),
      total: z.number().finite().min(0),
    })
  ),
});

export type SaveParsedInvoiceInput = z.infer<typeof saveInvoiceInputSchema>;

function extractCategoryAndItems(extractedJson: Prisma.JsonValue | null): {
  category: string | null;
  items: InvoiceLineItem[];
} {
  if (!extractedJson || typeof extractedJson !== "object" || Array.isArray(extractedJson)) {
    return { category: null, items: [] };
  }

  const obj = extractedJson as Record<string, unknown>;
  const category =
    typeof obj.category === "string" && obj.category.trim()
      ? obj.category.trim()
      : null;

  const rawItems = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.lineItems)
      ? obj.lineItems
      : [];

  const items: InvoiceLineItem[] = rawItems
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object" && !Array.isArray(entry))
    )
    .map((entry) => {
      const qty = Number(entry.quantity ?? entry.qty ?? 1) || 1;
      const unitPrice = Number(entry.unitPrice ?? 0) || 0;
      const total =
        entry.total !== undefined ? Number(entry.total) || 0 : qty * unitPrice;
      return {
        description: String(entry.description ?? "Item"),
        quantity: qty,
        unitPrice,
        total,
      };
    });

  return { category, items };
}

/**
 * Lists saved invoice documents for the Document Parser page.
 */
export async function listInvoicesAction(): Promise<
  ActionResult<InvoiceSummary[]>
> {
  try {
    const invoices = await prisma.invoiceDocument.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceNumber: true,
        vendorName: true,
        customerName: true,
        issueDate: true,
        dueDate: true,
        subtotal: true,
        vatAmount: true,
        totalAmount: true,
        currency: true,
        status: true,
        extractedJson: true,
      },
    });

    return actionOk(
      invoices.map((inv) => {
        const { category, items } = extractCategoryAndItems(inv.extractedJson);
        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          vendorName: inv.vendorName,
          customerName: inv.customerName,
          category,
          issueDate: inv.issueDate.toISOString().slice(0, 10),
          dueDate: inv.dueDate.toISOString().slice(0, 10),
          subtotal: inv.subtotal.toString(),
          vatAmount: inv.vatAmount.toString(),
          totalAmount: inv.totalAmount.toString(),
          currency: inv.currency,
          status: inv.status,
          items,
        };
      })
    );
  } catch (error) {
    console.error("listInvoicesAction failed:", error);
    return actionError("DATABASE_ERROR", "Unable to load invoices.");
  }
}

/**
 * Persists a user-reviewed receipt/invoice extracted by `/api/parse-doc`
 * into Prisma `InvoiceDocument`.
 */
export async function saveParsedInvoiceAction(
  input: SaveParsedInvoiceInput
): Promise<ActionResult<InvoiceSummary>> {
  const parsed = saveInvoiceInputSchema.safeParse(input);
  if (!parsed.success) {
    return actionError(
      "VALIDATION_ERROR",
      parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")
    );
  }

  const actor = await resolveApiUser();
  if (!actor) {
    return actionError("UNAUTHORIZED", "Please sign in before saving invoices.");
  }

  const data = parsed.data;
  const issueDate = data.invoiceDate
    ? new Date(`${data.invoiceDate}T00:00:00.000Z`)
    : new Date();
  const dueDate = new Date(issueDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  const subtotalNumber = Math.max(0, data.totalAmount - data.taxAmount);
  const dateStamp = issueDate.toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const invoiceNumber =
    data.invoiceNumber && data.invoiceNumber.length > 0
      ? data.invoiceNumber
      : `INV-SCAN-${dateStamp}-${randomSuffix}`;

  try {
    const created = await prisma.invoiceDocument.create({
      data: {
        invoiceNumber,
        vendorName: data.vendorName,
        customerName:
          data.customerName && data.customerName.length > 0
            ? data.customerName
            : actor.name,
        issueDate,
        dueDate,
        subtotal: new Prisma.Decimal(subtotalNumber.toFixed(2)),
        vatAmount: new Prisma.Decimal(data.taxAmount.toFixed(2)),
        totalAmount: new Prisma.Decimal(data.totalAmount.toFixed(2)),
        currency: "THB",
        status: data.status,
        fileUrl: data.sourceFileName
          ? `/uploads/invoices/${data.sourceFileName}`
          : null,
        extractedJson: {
          vendorName: data.vendorName,
          invoiceDate: issueDate.toISOString().slice(0, 10),
          totalAmount: data.totalAmount,
          taxAmount: data.taxAmount,
          category: data.category,
          items: data.items,
        },
        confidenceScore: 0.96,
        uploadedById: actor.id,
      },
      select: {
        id: true,
        invoiceNumber: true,
        vendorName: true,
        customerName: true,
        issueDate: true,
        dueDate: true,
        subtotal: true,
        vatAmount: true,
        totalAmount: true,
        currency: true,
        status: true,
      },
    });

    revalidatePath("/documents");
    revalidatePath("/");

    return actionOk({
      id: created.id,
      invoiceNumber: created.invoiceNumber,
      vendorName: created.vendorName,
      customerName: created.customerName,
      category: data.category,
      issueDate: created.issueDate.toISOString().slice(0, 10),
      dueDate: created.dueDate.toISOString().slice(0, 10),
      subtotal: created.subtotal.toString(),
      vatAmount: created.vatAmount.toString(),
      totalAmount: created.totalAmount.toString(),
      currency: created.currency,
      status: created.status,
      items: data.items,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return actionError(
        "DUPLICATE_INVOICE_NUMBER",
        `Invoice number '${invoiceNumber}' already exists. Please enter a unique invoice number.`
      );
    }

    console.error("saveParsedInvoiceAction failed:", error);
    return actionError(
      "DATABASE_ERROR",
      "Unable to save parsed invoice to database."
    );
  }
}
