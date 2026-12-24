import type { WorkflowRepository } from '../types/workflow.js';

function unavailable(): never {
  throw Object.assign(new Error('PostgreSQL workflow storage is not implemented yet.'), {
    code: 'WORKFLOW_STORAGE_NOT_IMPLEMENTED',
  });
}

// TODO(PG-READ): Read latest/selected snapshots; verify JSON round-trip and 404.
export const getWorkflow: WorkflowRepository['getWorkflow'] = async () => unavailable();
export const getLatestRevision: WorkflowRepository['getLatestRevision'] = async () => unavailable();

// TODO(PG-CREATE): Insert workflow and v1 atomically; verify rollback and restart.
export const createWorkflow: WorkflowRepository['createWorkflow'] = async () => unavailable();

// TODO(PG-UPDATE): Compare revision and insert snapshot in one transaction; verify 409.
export const updateWorkflow: WorkflowRepository['updateWorkflow'] = async () => unavailable();
