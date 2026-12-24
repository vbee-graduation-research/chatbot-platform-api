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

export interface WorkflowRepository {
  createWorkflow(input: CreateWorkflowInput): Promise<Workflow>;
  getWorkflow(workflowId: string, requestedRevision?: number): Promise<Workflow | null>;
  getLatestRevision(workflowId: string): Promise<number | null>;
  updateWorkflow(workflowId: string, input: UpdateWorkflowInput): Promise<Workflow | null>;
}
