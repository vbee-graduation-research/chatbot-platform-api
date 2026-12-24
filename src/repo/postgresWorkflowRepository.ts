import { getDatabase } from '../config/database.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { WorkflowRepository } from '../types/workflow.js';
import { isRecord } from '../utils/isRecord.js';

type StoredVersion = {
  workflowId: string;
  revision: number;
  config: Prisma.JsonValue;
  createdAt: Date;
  workflow: { createdAt: Date };
};

function toWorkflow(version: StoredVersion) {
  const { config } = version;
  if (!isRecord(config) || typeof config.title !== 'string' || !isRecord(config.graph)) {
    throw new Error('Invalid workflow snapshot in database.');
  }
  return {
    id: version.workflowId,
    title: config.title,
    revision: version.revision,
    graph: config.graph,
    createdAt: version.workflow.createdAt.toISOString(),
    updatedAt: version.createdAt.toISOString(),
  };
}

function unavailable(): never {
  throw Object.assign(new Error('PostgreSQL workflow storage is not implemented yet.'), {
    code: 'WORKFLOW_STORAGE_NOT_IMPLEMENTED',
  });
}

export const getWorkflow: WorkflowRepository['getWorkflow'] = async (
  workflowId,
  requestedRevision,
) => {
  const version = await getDatabase().workflowVersion.findFirst({
    where: { workflowId, revision: requestedRevision },
    orderBy: { revision: 'desc' },
    include: { workflow: { select: { createdAt: true } } },
  });
  return version ? toWorkflow(version) : null;
};

export const getLatestRevision: WorkflowRepository['getLatestRevision'] = async (workflowId) => {
  const workflow = await getDatabase().workflow.findUnique({
    where: { id: workflowId },
    select: { currentRevision: true },
  });
  return workflow?.currentRevision ?? null;
};

// TODO(PG-CREATE): Insert workflow and v1 atomically; verify rollback and restart.
export const createWorkflow: WorkflowRepository['createWorkflow'] = async () => unavailable();

// TODO(PG-UPDATE): Compare revision and insert snapshot in one transaction; verify 409.
export const updateWorkflow: WorkflowRepository['updateWorkflow'] = async () => unavailable();
