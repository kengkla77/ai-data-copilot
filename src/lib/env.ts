import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (url) => url.startsWith("mysql://"),
      "DATABASE_URL must be a valid mysql:// connection string"
    ),
  DATABASE_READONLY_URL: z
    .string()
    .min(1, "DATABASE_READONLY_URL is required")
    .refine(
      (url) => url.startsWith("mysql://"),
      "DATABASE_READONLY_URL must be a valid mysql:// connection string"
    ),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Lazily validates and caches server environment variables so Next.js build-time
 * static analysis does not fail when runtime-only secrets are injected later.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_READONLY_URL:
      process.env.DATABASE_READONLY_URL || process.env.READONLY_DATABASE_URL,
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

  cachedEnv = parsed.data;
  return cachedEnv;
}
