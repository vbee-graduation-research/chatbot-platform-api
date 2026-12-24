import { isRecord, type Workflow } from './service/workflowService.js';

type ExecuteInput = {
  run_id: string;
  config: Pick<Workflow, 'title' | 'graph'>;
  message: string;
};

type RuntimeError =
  'INVALID_WORKFLOW' | 'INVALID_RUNTIME_RESPONSE' | 'RUNTIME_UNAVAILABLE' | 'RUNTIME_TIMEOUT';

type ExecuteResult =
  | {
      ok: true;
      data: {
        status: string;
        output: unknown;
        error: unknown;
        trace: unknown[];
      };
    }
  | { ok: false; error: RuntimeError };

export async function executeWorkflow(input: ExecuteInput): Promise<ExecuteResult> {
  const baseUrl = process.env.RUNTIME_BASE_URL;
  const token = process.env.RUNTIME_INTERNAL_TOKEN;
  const timeoutMs = Number(process.env.RUNTIME_TIMEOUT_MS ?? '100000');

  if (
    !baseUrl ||
    !token ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new Error('Cấu hình Runtime không hợp lệ.');
  }

  const url = new URL('/internal/v1/execute', baseUrl);
  const signal = AbortSignal.timeout(timeoutMs);

  let response: Response;

  try {
    response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
      signal,
    });
  } catch {
    return { ok: false, error: signal.aborted ? 'RUNTIME_TIMEOUT' : 'RUNTIME_UNAVAILABLE' };
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);

    switch (response.status) {
      case 422:
        return { ok: false, error: 'INVALID_WORKFLOW' };
      case 503:
        return { ok: false, error: 'RUNTIME_UNAVAILABLE' };
      case 504:
        return { ok: false, error: 'RUNTIME_TIMEOUT' };
      default:
        return { ok: false, error: 'INVALID_RUNTIME_RESPONSE' };
    }
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch {
    return {
      ok: false,
      error: signal.aborted ? 'RUNTIME_TIMEOUT' : 'INVALID_RUNTIME_RESPONSE',
    };
  }

  if (
    !isRecord(body) ||
    body.run_id !== input.run_id ||
    typeof body.status !== 'string' ||
    !Array.isArray(body.trace)
  ) {
    return { ok: false, error: 'INVALID_RUNTIME_RESPONSE' };
  }

  return {
    ok: true,
    data: {
      status: body.status,
      output: body.output ?? null,
      error: body.error ?? null,
      trace: body.trace,
    },
  };
}
