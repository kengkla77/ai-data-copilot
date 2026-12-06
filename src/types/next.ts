/**
 * Shared Next.js 16 route prop helpers.
 *
 * In Next.js 16 (App Router), dynamic route `params` and `searchParams` are
 * asynchronous Promises and must be awaited before reading values.
 */

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export interface AsyncPageProps<
  TParams extends Record<string, string | string[]> = Record<string, never>,
  TSearchParams extends SearchParamsRecord = SearchParamsRecord,
> {
  params: Promise<TParams>;
  searchParams: Promise<TSearchParams>;
}

export interface AsyncLayoutProps<
  TParams extends Record<string, string | string[]> = Record<string, never>,
> {
  children: React.ReactNode;
  params: Promise<TParams>;
}

export interface AsyncRouteContext<
  TParams extends Record<string, string | string[]>,
> {
  params: Promise<TParams>;
}

/**
 * Helper to normalize a single searchParam value into a string or undefined.
 */
export function getSingleSearchParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
