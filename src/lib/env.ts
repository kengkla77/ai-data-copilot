import { z } from "zod";
import { isDemoMode } from "@/lib/db/mode";

const mysqlUrlSchema = z
  .string()
  .min(1, "Database URL is required when not running in Demo Mode")
  .refine(
    (url) => url.startsWith("mysql://"),
    "Must be a valid mysql:// connection string"
  );

const serverEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DEMO_MODE: z.boolean().default(false),
    DATABASE_URL: z.string().optional().default(""),
    DATABASE_READONLY_URL: z.string().optional().default(""),
    GEMINI_API_KEY: z.string().optional().default(""),
    GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  })
  .superRefine((data, ctx) => {
    if (!data.DEMO_MODE) {
      const rw = mysqlUrlSchema.safeParse(data.DATABASE_URL);
      if (!rw.success) {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message:
            rw.error.issues[0]?.message ?? "Valid DATABASE_URL is required",
        });
      }

      const ro = mysqlUrlSchema.safeParse(data.DATABASE_READONLY_URL);
      if (!ro.success) {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_READONLY_URL"],
          message:
            ro.error.issues[0]?.message ??
            "Valid DATABASE_READONLY_URL is required",
        });
      }
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates server environment variables on demand.
 * In Demo Mode (`DEMO_MODE="true"` or omitted `DATABASE_URL`), MySQL URLs are
 * optional so Vercel deployments run out-of-the-box without an external DB.
 */
export function getServerEnv(): ServerEnv {
  const demoMode = isDemoMode();

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DEMO_MODE: demoMode,
    DATABASE_URL: process.env.DATABASE_URL ?? "",
    DATABASE_READONLY_URL:
      process.env.DATABASE_READONLY_URL ||
      process.env.READONLY_DATABASE_URL ||
      "",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL:
      process.env.GEMINI_MODEL ||
      process.env.GEMINI_DEFAULT_MODEL ||
      "gemini-3.5-flash-lite",
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${issues}`);
  }

  return parsed.data;
}
