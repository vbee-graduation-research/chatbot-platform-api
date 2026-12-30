import { RunStatus, type Prisma } from '../generated/prisma/client.js';

import { getDatabase } from '../config/database.js';

export type RunHistory = {
  run_id: string;
  workflow_id: string;
  revision: number;
  status: RunStatus;
  input: Prisma.JsonValue;
  output: Prisma.JsonValue | null;
  error: Prisma.JsonValue | null;
  trace: Prisma.JsonValue;
  started_at: string;
  finished_at: string | null;
};

type StoredRun = {
  id: string;
  workflowId: string;
  revision: number;
  status: RunStatus;
  input: Prisma.JsonValue;
  output: Prisma.JsonValue | null;
  error: Prisma.JsonValue | null;
  trace: Prisma.JsonValue;
  startedAt: Date;
  finishedAt: Date | null;
};

function toRunHistory(run: StoredRun): RunHistory {
  return {
    run_id: run.id,
    workflow_id: run.workflowId,
    revision: run.revision,
    status: run.status,
    input: run.input,
    output: run.output,
    error: run.error,
    trace: run.trace,
    started_at: run.startedAt.toISOString(),
    finished_at: run.finishedAt?.toISOString() ?? null,
  };
}

function toJson(value: unknown): Prisma.InputJsonValue {
  if (value === null) {
    throw new Error('A top-level JSON value cannot be null.');
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => (item === null ? null : toJson(item))) as Prisma.InputJsonArray;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [
      key,
      item === null ? null : toJson(item),
    ]);

    return Object.fromEntries(entries) as Prisma.InputJsonObject;
  }

  throw new Error('Run history contains a value that cannot be stored as JSON.');
}

export async function createRun(input: {
  runId: string;
  workflowId: string;
  revision: number;
  status: RunStatus;
  message: string;
  output: unknown;
  error: unknown;
  trace: unknown[];
  startedAt: Date;
  finishedAt: Date;
}): Promise<RunHistory> {
  const run = await getDatabase().workflowRun.create({
    data: {
      id: input.runId,
      workflowId: input.workflowId,
      revision: input.revision,
      status: input.status,
      input: toJson({ message: input.message }),
      output: input.output === null ? undefined : toJson(input.output),
      error: input.error === null ? undefined : toJson(input.error),
      trace: toJson(input.trace),
      startedAt: input.startedAt,
      finishedAt: input.finishedAt,
    },
  });

  return toRunHistory(run);
}

export async function findRun(runId: string): Promise<RunHistory | null> {
  const run = await getDatabase().workflowRun.findUnique({
    where: { id: runId },
  });

  return run ? toRunHistory(run) : null;
}

export async function findWorkflowRuns(workflowId: string, limit: number): Promise<RunHistory[]> {
  const runs = await getDatabase().workflowRun.findMany({
    where: { workflowId },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });

  return runs.map(toRunHistory);
}

export { RunStatus };
