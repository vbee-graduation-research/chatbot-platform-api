import { config } from 'dotenv';
import * as fileRepository from '../repo/fileWorkflowRepository.js';
import * as postgresRepository from '../repo/postgresWorkflowRepository.js';
import type { UpdateWorkflowInput, Workflow, WorkflowRepository } from '../types/workflow.js';

export type { CreateWorkflowInput, UpdateWorkflowInput, Workflow } from '../types/workflow.js';
export { isRecord } from '../utils/isRecord.js';

config({ quiet: true });

const storage = process.env.WORKFLOW_STORAGE ?? 'file';
if (storage !== 'file' && storage !== 'postgres') {
  throw new Error('WORKFLOW_STORAGE must be file or postgres.');
}
const repository: WorkflowRepository = storage === 'postgres' ? postgresRepository : fileRepository;
const workflowIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const createWorkflow = repository.createWorkflow;

export async function getLatestRevision(workflowId: string): Promise<number | null> {
  if (!workflowIdPattern.test(workflowId)) return null;
  return repository.getLatestRevision(workflowId);
}

export async function getWorkflow(
  workflowId: string,
  requestedRevision?: number,
): Promise<Workflow | null> {
  if (!workflowIdPattern.test(workflowId)) return null;
  return repository.getWorkflow(workflowId, requestedRevision);
}

export async function updateWorkflow(
  workflowId: string,
  input: UpdateWorkflowInput,
): Promise<Workflow | null> {
  if (!workflowIdPattern.test(workflowId)) return null;
  return repository.updateWorkflow(workflowId, input);
}
