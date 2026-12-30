import express, { type NextFunction, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';

import {
  createWorkflow,
  getWorkflow,
  isRecord,
  updateWorkflow,
} from './service/workflowService.js';
import { executeWorkflow } from './runtimeClient.js';
import { createRun, RunStatus } from './repo/runHistoryRepository.js';
import { runtimeErrorStatus } from './error/index.js';
import {
  getRunHistory,
  getWorkflowRunHistory,
  parseRunLimit,
} from './service/runHistoryService.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json());

// kiểm tra dữ liệu tạo và cập nhật workflow
function validateWorkflowBody(
  body: unknown,
): { title: string; graph: Record<string, unknown> } | null {
  if (!isRecord(body)) {
    return null;
  }

  if (typeof body.title !== 'string' || !body.title.trim()) {
    return null;
  }

  if (!isRecord(body.graph)) {
    return null;
  }

  return {
    title: body.title.trim(),
    graph: body.graph,
  };
}

// kiểm tra API
app.get('/status', (_req: Request, res: Response) => {
  res.json({
    status: 'Da set up xong',
  });
});

// A01 - tạo workflow
app.post('/api/v1/workflows', async (req: Request, res: Response) => {
  const input = validateWorkflowBody(req.body);

  if (!input) {
    return res.status(422).json({
      error: 'INVALID_WORKFLOW',
      message: 'title và graph là bắt buộc. graph phải là một object.',
    });
  }

  const workflow = await createWorkflow(input);

  return res.status(201).json({
    id: workflow.id,
    revision: workflow.revision,
  });
});

const positiveIntegerPattern = /^[1-9]\d*$/;
const MAX_REVISION = 2_147_483_647;

function parseRevisionQuery(raw: unknown): number | undefined | null {
  if (raw === undefined) {
    return undefined;
  }

  if (typeof raw !== 'string' || !positiveIntegerPattern.test(raw)) {
    return null;
  }

  const revision = Number(raw);
  if (!Number.isSafeInteger(revision) || revision > MAX_REVISION) {
    return null;
  }

  return revision;
}

// A03 - xuất cấu hình workflow JSON (bản mới nhất hoặc theo revision)
app.get('/api/v1/workflows/:wid/config', async (req: Request, res: Response) => {
  const revision = parseRevisionQuery(req.query.revision);

  if (revision === null) {
    return res.status(422).json({
      error: 'INVALID_REVISION',
      message: 'revision phải là số nguyên từ 1 đến 2147483647.',
    });
  }

  const workflow = await getWorkflow(String(req.params.wid), revision);

  if (!workflow) {
    return res.status(404).json({
      error: 'WORKFLOW_NOT_FOUND',
      message: 'Không tìm thấy workflow hoặc phiên bản được yêu cầu.',
    });
  }

  return res.status(200).json({
    title: workflow.title,
    graph: workflow.graph,
  });
});

// A01 - mở workflow mới nhất
app.get('/api/v1/workflows/:wid', async (req: Request, res: Response) => {
  const workflow = await getWorkflow(String(req.params.wid));

  if (!workflow) {
    return res.status(404).json({
      error: 'WORKFLOW_NOT_FOUND',
      message: 'Không tìm thấy workflow.',
    });
  }

  return res.status(200).json(workflow);
});

// A02 - lưu phiên bản workflow mới
app.put('/api/v1/workflows/:wid', async (req: Request, res: Response) => {
  const input = validateWorkflowBody(req.body);

  if (!input) {
    return res.status(422).json({
      error: 'INVALID_WORKFLOW',
      message: 'title và graph là bắt buộc. graph phải là một object.',
    });
  }

  if (
    !isRecord(req.body) ||
    !Number.isInteger(req.body.revision) ||
    (req.body.revision as number) < 1
  ) {
    return res.status(422).json({
      error: 'INVALID_REVISION',
      message: 'revision phải là số nguyên lớn hơn hoặc bằng 1.',
    });
  }

  try {
    const workflow = await updateWorkflow(String(req.params.wid), {
      ...input,
      revision: req.body.revision as number,
    });

    if (!workflow) {
      return res.status(404).json({
        error: 'WORKFLOW_NOT_FOUND',
        message: 'Không tìm thấy workflow.',
      });
    }

    return res.status(200).json({
      id: workflow.id,
      revision: workflow.revision,
    });
  } catch (error) {
    if (isRecord(error) && error.statusCode === 409) {
      return res.status(409).json({
        error: 'REVISION_CONFLICT',
        message: 'Workflow đã có phiên bản mới hơn.',
        currentRevision: error.currentRevision,
      });
    }

    throw error;
  }
});

// A05 - Chạy workflow từ bản đã lưu
app.post('/api/v1/workflows/:wid/runs', async (req: Request, res: Response) => {
  const body: unknown = req.body;

  if (!isRecord(body) || typeof body.message !== 'string' || !body.message.trim()) {
    return res.status(422).json({
      error: 'INVALID_MESSAGE',
      message: 'message phải là chuỗi có nội dung.',
    });
  }

  const { message, revision } = body;

  if (
    revision !== undefined &&
    (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
  ) {
    return res.status(422).json({
      error: 'INVALID_REVISION',
      message: 'revision phải là số nguyên lớn hơn hoặc bằng 1.',
    });
  }

  const workflow = await getWorkflow(String(req.params.wid), revision);

  if (!workflow) {
    return res.status(404).json({
      error: 'WORKFLOW_NOT_FOUND',
      message: 'Không tìm thấy workflow hoặc phiên bản được yêu cầu.',
    });
  }

  const runId = randomUUID();
  const startedAt = new Date();

  const execution = await executeWorkflow({
    run_id: runId,
    config: { title: workflow.title, graph: workflow.graph },
    message,
  });

  const finishedAt = new Date();

  if (!execution.ok && execution.error === 'INVALID_WORKFLOW') {
    return res.status(422).json({
      error: execution.error,
    });
  }

  const status =
    execution.ok && execution.data.status === 'succeeded' ? RunStatus.succeeded : RunStatus.failed;

  const error = execution.ok
    ? execution.data.status === 'failed'
      ? (execution.data.error ?? { code: 'EXECUTION_FAILED' })
      : execution.data.error
    : { code: execution.error };

  const run = await createRun({
    runId,
    workflowId: workflow.id,
    revision: workflow.revision,
    status,
    message,
    output: execution.ok ? execution.data.output : null,
    error,
    trace: execution.ok ? execution.data.trace : [],
    startedAt,
    finishedAt,
  });

  if (!execution.ok) {
    return res.status(runtimeErrorStatus[execution.error]).json({
      run_id: run.run_id,
      error: execution.error,
    });
  }

  return res.status(201).json(run);
});

// API A06 - Lưu và tra cứu lịch sử chạy
app.get('/api/v1/workflows/:wid/runs', async (req: Request, res: Response) => {
  const workflowId = String(req.params.wid);
  const workflow = await getWorkflow(workflowId);

  if (!workflow) {
    return res.status(404).json({
      error: 'WORKFLOW_NOT_FOUND',
      message: 'Không tìm thấy workflow.',
    });
  }

  const limit = parseRunLimit(req.query.limit);

  if (limit === null) {
    return res.status(422).json({
      error: 'INVALID_LIMIT',
      message: 'limit phải là số nguyên từ 1 đến 100.',
    });
  }

  const runs = await getWorkflowRunHistory(workflowId, limit);
  return res.status(200).json({ runs });
});

app.get('/api/v1/runs/:rid', async (req: Request, res: Response) => {
  const run = await getRunHistory(String(req.params.rid));

  if (!run) {
    return res.status(404).json({
      error: 'RUN_NOT_FOUND',
      message: 'Không tìm thấy lượt chạy.',
    });
  }

  return res.status(200).json(run);
});

// xử lý lỗi JSON không hợp lệ và các lỗi ngoài dự kiến
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    error instanceof SyntaxError &&
    isRecord(error) &&
    'status' in error &&
    error.status === 400
  ) {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'JSON request không hợp lệ.',
    });
  }

  console.error(error);

  return res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Đã xảy ra lỗi từ server.',
  });
});

app.listen(PORT, () => {
  console.log(
    `Server được tạo bởi nhóm phát triển VBEE AI PLATFORM và chạy tại http://localhost:${PORT}`,
  );
});
