import { findRun, findWorkflowRuns, type RunHistory } from '../repo/runHistoryRepository.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidRunId(runId: string): boolean {
  return uuidPattern.test(runId);
}

export function parseRunLimit(raw: unknown): number | null {
  if (raw === undefined) return 20;

  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) {
    return null;
  }

  const limit = Number(raw);

  if (!Number.isSafeInteger(limit) || limit > 100) {
    return null;
  }

  return limit;
}

export async function getRunHistory(runId: string): Promise<RunHistory | null> {
  if (!isValidRunId(runId)) return null;
  return findRun(runId);
}

export async function getWorkflowRunHistory(
  workflowId: string,
  limit: number,
): Promise<RunHistory[]> {
  if (!uuidPattern.test(workflowId)) return [];
  return findWorkflowRuns(workflowId, limit);
}
