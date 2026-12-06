import "server-only";
import crypto from "node:crypto";
import {
  AiLogStatus,
  CopilotMode,
  InvoiceStatus,
  Prisma,
  type PrismaClient,
} from "@prisma/client";
import { getDemoStore } from "./demo-store";

type AnyRecord = Record<string, unknown>;

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function matchesWhere<T extends AnyRecord>(
  item: T,
  where?: AnyRecord
): boolean {
  if (!where) return true;

  for (const [key, condition] of Object.entries(where)) {
    if (condition === undefined) continue;
    const value = item[key];

    if (
      condition !== null &&
      typeof condition === "object" &&
      !(condition instanceof Date)
    ) {
      const condObj = condition as AnyRecord;
      if (Array.isArray(condObj.in)) {
        if (!condObj.in.includes(value)) return false;
        continue;
      }
      if ("equals" in condObj) {
        if (value !== condObj.equals) return false;
        continue;
      }
    }

    if (value !== condition) {
      return false;
    }
  }

  return true;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime();
  }
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  if (a instanceof Prisma.Decimal && b instanceof Prisma.Decimal) {
    return Number(a) - Number(b);
  }
  return String(a).localeCompare(String(b));
}

function applyOrderBy<T extends AnyRecord>(
  items: T[],
  orderBy?: AnyRecord | AnyRecord[]
): T[] {
  if (!orderBy) return [...items];
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];

  return [...items].sort((left, right) => {
    for (const clause of clauses) {
      const [field, direction] = Object.entries(clause)[0] ?? [];
      if (!field) continue;
      const diff = compareValues(left[field], right[field]);
      if (diff !== 0) {
        return direction === "desc" ? -diff : diff;
      }
    }
    return 0;
  });
}

function applySelect<T extends AnyRecord>(
  item: T,
  select?: Record<string, boolean>
): AnyRecord {
  if (!select) return { ...item };
  const result: AnyRecord = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) {
      result[key] = item[key];
    }
  }
  return result;
}

function applyDistinct<T extends AnyRecord>(
  items: T[],
  distinct?: string[]
): T[] {
  if (!distinct || distinct.length === 0) return items;
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    const key = distinct.map((field) => String(item[field] ?? "")).join("||");
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

function toDecimal(value: unknown, fallback = "0.00"): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) return value;
  if (typeof value === "number" || typeof value === "string") {
    return new Prisma.Decimal(value);
  }
  return new Prisma.Decimal(fallback);
}

function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    return new Date(value);
  }
  return new Date();
}

/**
 * Creates a lightweight in-memory PrismaClient-compatible adapter backed by
 * `getDemoStore()` for Zero-Config Vercel Demo Mode.
 */
export function createDemoPrismaClient(): PrismaClient {
  const client = {
    user: {
      async findFirst(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const filtered = store.users.filter((u) =>
          matchesWhere(u as unknown as AnyRecord, args?.where)
        );
        const sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        const first = sorted[0];
        return first ? applySelect(first, args?.select) : null;
      },

      async findUnique(args: {
        where: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const found = store.users.find((u) =>
          matchesWhere(u as unknown as AnyRecord, args.where)
        );
        return found
          ? applySelect(found as unknown as AnyRecord, args.select)
          : null;
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.users.filter((u) =>
          matchesWhere(u as unknown as AnyRecord, args?.where)
        ).length;
      },
    },

    dataset: {
      async findMany(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const filtered = store.datasets.filter((d) =>
          matchesWhere(d as unknown as AnyRecord, args?.where)
        );
        const sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        return sorted.map((d) => applySelect(d, args?.select));
      },

      async findUnique(args: {
        where: AnyRecord;
        select?: Record<string, boolean>;
        include?: { salesRecords?: { take?: number; orderBy?: AnyRecord } };
      }) {
        const store = getDemoStore();
        const found = store.datasets.find((d) =>
          matchesWhere(d as unknown as AnyRecord, args.where)
        );
        if (!found) return null;

        if (args.include?.salesRecords) {
          const srArgs = args.include.salesRecords;
          let records = store.salesRecords.filter(
            (r) => r.datasetId === found.id
          );
          records = applyOrderBy(
            records as unknown as AnyRecord[],
            srArgs.orderBy
          ) as unknown as typeof records;
          if (srArgs.take !== undefined) {
            records = records.slice(0, srArgs.take);
          }
          return { ...found, salesRecords: records };
        }

        return applySelect(found as unknown as AnyRecord, args.select);
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.datasets.filter((d) =>
          matchesWhere(d as unknown as AnyRecord, args?.where)
        ).length;
      },
    },

    salesRecord: {
      async findMany(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        take?: number;
        distinct?: string[];
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const filtered = store.salesRecords.filter((r) =>
          matchesWhere(r as unknown as AnyRecord, args?.where)
        );
        let sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        sorted = applyDistinct(sorted, args?.distinct);
        if (args?.take !== undefined) {
          sorted = sorted.slice(0, args.take);
        }
        return sorted.map((r) => applySelect(r, args?.select));
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.salesRecords.filter((r) =>
          matchesWhere(r as unknown as AnyRecord, args?.where)
        ).length;
      },

      async aggregate(args?: {
        where?: AnyRecord;
        _sum?: Record<string, boolean>;
        _min?: Record<string, boolean>;
        _max?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const rows = store.salesRecords.filter((r) =>
          matchesWhere(r as unknown as AnyRecord, args?.where)
        );

        const result: AnyRecord = {};

        if (args?._sum?.totalAmount) {
          const total = rows.reduce((acc, r) => acc + Number(r.totalAmount), 0);
          result._sum = {
            totalAmount: rows.length > 0 ? new Prisma.Decimal(total.toFixed(2)) : null,
          };
        }

        if (args?._min?.orderDate) {
          const dates = rows.map((r) => r.orderDate.getTime());
          result._min = {
            orderDate: dates.length > 0 ? new Date(Math.min(...dates)) : null,
          };
        }

        if (args?._max?.orderDate) {
          const dates = rows.map((r) => r.orderDate.getTime());
          result._max = {
            orderDate: dates.length > 0 ? new Date(Math.max(...dates)) : null,
          };
        }

        return result;
      },
    },

    invoiceDocument: {
      async findMany(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const filtered = store.invoiceDocuments.filter((inv) =>
          matchesWhere(inv as unknown as AnyRecord, args?.where)
        );
        const sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        return sorted.map((inv) => applySelect(inv, args?.select));
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.invoiceDocuments.filter((inv) =>
          matchesWhere(inv as unknown as AnyRecord, args?.where)
        ).length;
      },

      async aggregate(args?: {
        where?: AnyRecord;
        _count?: Record<string, boolean>;
        _sum?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const rows = store.invoiceDocuments.filter((inv) =>
          matchesWhere(inv as unknown as AnyRecord, args?.where)
        );

        const result: AnyRecord = {};
        if (args?._count?.id) {
          result._count = { id: rows.length };
        }
        if (args?._sum?.totalAmount) {
          const total = rows.reduce((acc, r) => acc + Number(r.totalAmount), 0);
          result._sum = {
            totalAmount: rows.length > 0 ? new Prisma.Decimal(total.toFixed(2)) : null,
          };
        }
        return result;
      },

      async create(args: {
        data: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const invoiceNumber = String(args.data.invoiceNumber);
        const exists = store.invoiceDocuments.some(
          (inv) => inv.invoiceNumber === invoiceNumber
        );
        if (exists) {
          throw new Prisma.PrismaClientKnownRequestError(
            `Unique constraint failed on invoiceNumber: ${invoiceNumber}`,
            { code: "P2002", clientVersion: "6.19.3" }
          );
        }

        const now = new Date();
        const created = {
          id: generateId("inv"),
          invoiceNumber,
          vendorName: String(args.data.vendorName),
          vendorTaxId: (args.data.vendorTaxId as string | null) ?? null,
          customerName: String(args.data.customerName),
          issueDate: toDate(args.data.issueDate),
          dueDate: toDate(args.data.dueDate),
          subtotal: toDecimal(args.data.subtotal),
          vatAmount: toDecimal(args.data.vatAmount),
          totalAmount: toDecimal(args.data.totalAmount),
          currency: String(args.data.currency ?? "THB"),
          status: (args.data.status as InvoiceStatus) ?? InvoiceStatus.ISSUED,
          fileUrl: (args.data.fileUrl as string | null) ?? null,
          rawText: (args.data.rawText as string | null) ?? null,
          extractedJson: (args.data.extractedJson as Prisma.JsonValue) ?? null,
          confidenceScore: (args.data.confidenceScore as number | null) ?? null,
          uploadedById: String(args.data.uploadedById),
          createdAt: now,
          updatedAt: now,
        };

        store.invoiceDocuments.unshift(created);
        return applySelect(created as unknown as AnyRecord, args.select);
      },
    },

    chatSession: {
      async findMany(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        take?: number;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const filtered = store.chatSessions.filter((s) =>
          matchesWhere(s as unknown as AnyRecord, args?.where)
        );
        let sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        if (args?.take !== undefined) {
          sorted = sorted.slice(0, args.take);
        }
        return sorted.map((s) => applySelect(s, args?.select));
      },

      async findUnique(args: {
        where: AnyRecord;
        include?: {
          messages?: {
            orderBy?: AnyRecord;
            take?: number;
            select?: Record<string, boolean>;
          };
        };
      }) {
        const store = getDemoStore();
        const found = store.chatSessions.find((s) =>
          matchesWhere(s as unknown as AnyRecord, args.where)
        );
        if (!found) return null;

        if (args.include?.messages) {
          const msgArgs = args.include.messages;
          let messages = store.chatMessages.filter(
            (m) => m.sessionId === found.id
          );
          let sorted = applyOrderBy(
            messages as unknown as AnyRecord[],
            msgArgs.orderBy
          );
          if (msgArgs.take !== undefined) {
            sorted = sorted.slice(0, msgArgs.take);
          }
          messages = sorted.map((m) =>
            applySelect(m, msgArgs.select)
          ) as unknown as typeof messages;
          return { ...found, messages };
        }

        return { ...found };
      },

      async create(args: {
        data: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const now = new Date();
        const created = {
          id: generateId("sess"),
          userId: String(args.data.userId),
          title: String(args.data.title),
          mode: (args.data.mode as CopilotMode) ?? CopilotMode.DATA_SQL,
          createdAt: now,
          updatedAt: now,
        };
        store.chatSessions.unshift(created);
        return applySelect(created as unknown as AnyRecord, args.select);
      },

      async update(args: { where: AnyRecord; data: AnyRecord }) {
        const store = getDemoStore();
        const found = store.chatSessions.find((s) =>
          matchesWhere(s as unknown as AnyRecord, args.where)
        );
        if (!found) return null;
        if (args.data.updatedAt) {
          found.updatedAt = toDate(args.data.updatedAt);
        }
        if (args.data.title) {
          found.title = String(args.data.title);
        }
        return { ...found };
      },

      async count() {
        return getDemoStore().chatSessions.length;
      },
    },

    chatMessage: {
      async create(args: {
        data: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const created = {
          id: generateId("msg"),
          sessionId: String(args.data.sessionId),
          role: args.data.role as (typeof store.chatMessages)[number]["role"],
          content: String(args.data.content),
          generatedSql: (args.data.generatedSql as string | null) ?? null,
          queryResultMeta:
            (args.data.queryResultMeta as Prisma.JsonValue) ?? null,
          citations: (args.data.citations as Prisma.JsonValue) ?? null,
          createdAt: new Date(),
        };
        store.chatMessages.push(created);
        return applySelect(created as unknown as AnyRecord, args.select);
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.chatMessages.filter((m) =>
          matchesWhere(m as unknown as AnyRecord, args?.where)
        ).length;
      },
    },

    aiUsageLog: {
      async findMany(args?: {
        where?: AnyRecord;
        orderBy?: AnyRecord;
        take?: number;
        include?: { user?: { select?: Record<string, boolean> } };
      }) {
        const store = getDemoStore();
        const filtered = store.aiUsageLogs.filter((log) =>
          matchesWhere(log as unknown as AnyRecord, args?.where)
        );
        let sorted = applyOrderBy(
          filtered as unknown as AnyRecord[],
          args?.orderBy
        );
        if (args?.take !== undefined) {
          sorted = sorted.slice(0, args.take);
        }

        if (args?.include?.user) {
          const userSelect = args.include.user.select;
          return sorted.map((log) => {
            const owner =
              store.users.find((u) => u.id === log.userId) ?? store.users[0];
            return {
              ...log,
              user: owner
                ? applySelect(owner as unknown as AnyRecord, userSelect)
                : { name: "Demo User", email: "demo@copilot.demo", role: "DEMO_USER" },
            };
          });
        }

        return sorted;
      },

      async create(args: {
        data: AnyRecord;
        select?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const created = {
          id: generateId("log"),
          userId: String(args.data.userId),
          sessionId: (args.data.sessionId as string | null) ?? null,
          feature: String(args.data.feature),
          provider: String(args.data.provider ?? "google-gemini"),
          model: String(args.data.model),
          promptTokens: Number(args.data.promptTokens ?? 0),
          completionTokens: Number(args.data.completionTokens ?? 0),
          totalTokens: Number(args.data.totalTokens ?? 0),
          cost: toDecimal(args.data.cost, "0.000000"),
          latency: Number(args.data.latency ?? 0),
          status: (args.data.status as AiLogStatus) ?? AiLogStatus.SUCCESS,
          errorMessage: (args.data.errorMessage as string | null) ?? null,
          createdAt: new Date(),
        };
        store.aiUsageLogs.unshift(created);
        return applySelect(created as unknown as AnyRecord, args.select);
      },

      async count(args?: { where?: AnyRecord }) {
        const store = getDemoStore();
        return store.aiUsageLogs.filter((log) =>
          matchesWhere(log as unknown as AnyRecord, args?.where)
        ).length;
      },

      async aggregate(args?: {
        where?: AnyRecord;
        _count?: Record<string, boolean>;
        _sum?: Record<string, boolean>;
        _avg?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const rows = store.aiUsageLogs.filter((log) =>
          matchesWhere(log as unknown as AnyRecord, args?.where)
        );
        const count = rows.length;
        const sumPrompt = rows.reduce((acc, r) => acc + r.promptTokens, 0);
        const sumCompletion = rows.reduce(
          (acc, r) => acc + r.completionTokens,
          0
        );
        const sumTotal = rows.reduce((acc, r) => acc + r.totalTokens, 0);
        const sumCost = rows.reduce((acc, r) => acc + Number(r.cost), 0);
        const avgLatency =
          count > 0
            ? rows.reduce((acc, r) => acc + r.latency, 0) / count
            : null;

        const result: AnyRecord = {};
        if (args?._count?.id) {
          result._count = { id: count };
        }
        if (args?._sum) {
          result._sum = {
            promptTokens: count > 0 ? sumPrompt : null,
            completionTokens: count > 0 ? sumCompletion : null,
            totalTokens: count > 0 ? sumTotal : null,
            cost: count > 0 ? new Prisma.Decimal(sumCost.toFixed(6)) : null,
          };
        }
        if (args?._avg) {
          result._avg = { latency: avgLatency };
        }
        return result;
      },

      async groupBy(args: {
        by: string[];
        orderBy?: AnyRecord;
        _count?: Record<string, boolean>;
        _sum?: Record<string, boolean>;
        _avg?: Record<string, boolean>;
      }) {
        const store = getDemoStore();
        const groupKey = args.by[0];
        const buckets = new Map<string, typeof store.aiUsageLogs>();

        for (const row of store.aiUsageLogs) {
          const val = String((row as unknown as AnyRecord)[groupKey] ?? "");
          const list = buckets.get(val) ?? [];
          list.push(row);
          buckets.set(val, list);
        }

        const grouped = Array.from(buckets.entries()).map(([val, rows]) => {
          const entry: AnyRecord = { [groupKey]: val };
          if (args._count?.id) {
            entry._count = { id: rows.length };
          }
          if (args._sum) {
            entry._sum = {
              promptTokens: rows.reduce((a, r) => a + r.promptTokens, 0),
              completionTokens: rows.reduce(
                (a, r) => a + r.completionTokens,
                0
              ),
              cost: new Prisma.Decimal(
                rows.reduce((a, r) => a + Number(r.cost), 0).toFixed(6)
              ),
            };
          }
          if (args._avg) {
            entry._avg = {
              latency:
                rows.length > 0
                  ? rows.reduce((a, r) => a + r.latency, 0) / rows.length
                  : null,
            };
          }
          return entry;
        });

        return applyOrderBy(grouped, args.orderBy);
      },
    },

    async $transaction<T extends readonly Promise<unknown>[]>(
      operations: T
    ): Promise<unknown[]> {
      return Promise.all(operations);
    },

    async $queryRaw() {
      return [{ "1": 1 }];
    },

    async $disconnect() {
      return undefined;
    },
  };

  return client as unknown as PrismaClient;
}
