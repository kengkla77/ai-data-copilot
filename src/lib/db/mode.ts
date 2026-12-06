/**
 * Runtime detection for Zero-Config Vercel Demo Mode.
 *
 * Activated automatically when `DEMO_MODE="true"` OR when `DATABASE_URL` is
 * omitted (e.g., zero-config Vercel deployments without external MySQL).
 */
export function isDemoMode(): boolean {
  return (
    process.env.DEMO_MODE === "true" || !process.env.DATABASE_URL?.trim()
  );
}
