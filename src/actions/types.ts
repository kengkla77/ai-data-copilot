/**
 * Standardized Server Action response envelope.
 */
export type ActionResult<TData = void> =
  | {
      ok: true;
      data: TData;
    }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
      };
    };

export function actionOk<TData>(data: TData): ActionResult<TData> {
  return { ok: true, data };
}

export function actionError(
  code: string,
  message: string
): ActionResult<never> {
  return {
    ok: false,
    error: { code, message },
  };
}
