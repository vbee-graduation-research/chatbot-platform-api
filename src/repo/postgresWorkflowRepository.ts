import { getDatabase } from '../config/database.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CreateWorkflowInput, WorkflowRepository } from '../types/workflow.js';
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

function toSnapshot(input: CreateWorkflowInput): Prisma.InputJsonObject {
  // HTTP input has already been parsed as JSON and validated by the route.
  return { title: input.title, graph: input.graph as Prisma.InputJsonObject };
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

export const createWorkflow: WorkflowRepository['createWorkflow'] = async (input) => {
  const now = new Date();
  const workflow = await getDatabase().workflow.create({
    data: {
      title: input.title,
      createdAt: now,
      updatedAt: now,
      versions: { create: { revision: 1, config: toSnapshot(input), createdAt: now } },
    },
    include: { versions: true },
  });
  return toWorkflow({ ...workflow.versions[0], workflow });
};

export const updateWorkflow: WorkflowRepository['updateWorkflow'] = async (workflowId, input) => {
  const nextRevision = input.revision + 1;
  const now = new Date();

  return getDatabase().$transaction(async (tx) => {
    const updated = await tx.workflow.updateMany({
      where: { id: workflowId, currentRevision: input.revision },
      data: { title: input.title, currentRevision: nextRevision, updatedAt: now },
    });

    if (updated.count === 0) {
      const current = await tx.workflow.findUnique({
        where: { id: workflowId },
        select: { currentRevision: true },
      });
      if (!current) return null;
      throw Object.assign(new Error('Workflow revision conflict'), {
        statusCode: 409,
        currentRevision: current.currentRevision,
      });
    }

    const version = await tx.workflowVersion.create({
      data: {
        workflowId,
        revision: nextRevision,
        config: toSnapshot(input),
        createdAt: now,
      },
      include: { workflow: { select: { createdAt: true } } },
    });
    return toWorkflow(version);
  });
};
