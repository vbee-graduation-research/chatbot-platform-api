export type RuntimeError =
  'INVALID_WORKFLOW' | 'INVALID_RUNTIME_RESPONSE' | 'RUNTIME_UNAVAILABLE' | 'RUNTIME_TIMEOUT';

export const runtimeErrorStatus: Record<RuntimeError, number> = {
  INVALID_WORKFLOW: 422,
  INVALID_RUNTIME_RESPONSE: 502,
  RUNTIME_UNAVAILABLE: 503,
  RUNTIME_TIMEOUT: 504,
};

export type RuntimeExecutionResult<T> = { ok: true; data: T } | { ok: false; error: RuntimeError };
