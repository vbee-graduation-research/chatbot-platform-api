import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));

const projectRoot = resolve(currentDir, '..', '..');

const WORKFLOWS_DIR = resolve(projectRoot, 'storage', 'workflows');

export interface Workflow {
  id: string;
  title: string;
  revision: number;
  graph: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkflowInput {
  title: string;
  graph: Record<string, unknown>;
}

export interface UpdateWorkflowInput extends CreateWorkflowInput {
  revision: number;
}

function getWorkflowDir(workflowId: string): string {
  return resolve(WORKFLOWS_DIR, workflowId);
}

function getVersionPath(workflowId: string, revision: number): string {
  return resolve(getWorkflowDir(workflowId), `v${revision}.json`);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function writeVersion(workflow: Workflow): Promise<void> {
  const filePath = getVersionPath(workflow.id, workflow.revision);
  const tempPath = `${filePath}.tmp`;

  await mkdir(dirname(filePath), { recursive: true });

  await writeFile(tempPath, JSON.stringify(workflow, null, 2), 'utf-8');

  await rename(tempPath, filePath);
}

export async function createWorkflow(input: CreateWorkflowInput): Promise<Workflow> {
  const now = new Date().toISOString();

  const workflow: Workflow = {
    id: randomUUID(),
    title: input.title,
    revision: 1,
    graph: input.graph,
    createdAt: now,
    updatedAt: now,
  };

  await writeVersion(workflow);

  return workflow;
}

export async function getLatestRevision(workflowId: string): Promise<number | null> {
  const workflowDir = getWorkflowDir(workflowId);

  let files: string[];

  try {
    files = await readdir(workflowDir);
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }

  const revisions = files
    .map((file) => {
      const match = /^v(\d+)\.json$/.exec(file);
      return match ? Number(match[1]) : null;
    })
    .filter((revision): revision is number => revision !== null);

  if (revisions.length === 0) {
    return null;
  }

  return Math.max(...revisions);
}

export async function getWorkflow(
  workflowId: string,
  requestedRevision?: number,
): Promise<Workflow | null> {
  const workflowIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!workflowIdPattern.test(workflowId)) {
    return null;
  }

  const revision = requestedRevision ?? (await getLatestRevision(workflowId));

  if (revision === null) {
    return null;
  }

  try {
    const content = await readFile(getVersionPath(workflowId, revision), 'utf-8');
    return JSON.parse(content) as Workflow;
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

export async function updateWorkflow(
  workflowId: string,
  input: UpdateWorkflowInput,
): Promise<Workflow | null> {
  const currentRevision = await getLatestRevision(workflowId);

  if (currentRevision === null) {
    return null;
  }

  // kiểm tra revision để tránh ghi đè phiên bản mới hơn.
  if (input.revision !== currentRevision) {
    const error = new Error('Workflow revision conflict');
    Object.assign(error, {
      statusCode: 409,
      currentRevision,
    });
    throw error;
  }

  const currentWorkflow = await getWorkflow(workflowId);

  if (!currentWorkflow) {
    return null;
  }

  const nextRevision = currentRevision + 1;

  const updatedWorkflow: Workflow = {
    id: workflowId,
    title: input.title,
    revision: nextRevision,
    graph: input.graph,
    createdAt: currentWorkflow.createdAt,
    updatedAt: new Date().toISOString(),
  };

  await writeVersion(updatedWorkflow);

  return updatedWorkflow;
}
