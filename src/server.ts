import express, { type NextFunction, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';

import {
  createWorkflow,
  getWorkflow,
  isRecord,
  updateWorkflow,
} from './service/workflowService.js';
import { executeWorkflow } from './runtimeClient.js';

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
    !Number.isSafeInteger(req.body.revision) ||
    (req.body.revision as number) < 1 ||
    (req.body.revision as number) >= 2_147_483_647
  ) {
    return res.status(422).json({
      error: 'INVALID_REVISION',
      message: 'revision phải là số nguyên từ 1 đến 2147483646.',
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

const runtimeErrorStatus = {
  INVALID_WORKFLOW: 422,
  INVALID_RUNTIME_RESPONSE: 502,
  RUNTIME_UNAVAILABLE: 503,
  RUNTIME_TIMEOUT: 504,
} as const;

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
    (typeof revision !== 'number' ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      revision > 2_147_483_647)
  ) {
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

  const runId = randomUUID();
  const execution = await executeWorkflow({
    run_id: runId,
    config: { title: workflow.title, graph: workflow.graph },
    message,
  });

  if (!execution.ok) {
    const statusCode = runtimeErrorStatus[execution.error];

    if (statusCode === 422) {
      return res.status(422).json({ error: execution.error });
    }

    return res.status(statusCode).json({ run_id: runId, error: execution.error });
  }

  return res.status(201).json({
    run_id: runId,
    revision: workflow.revision,
    ...execution.data,
  });
});

// xử lý lỗi JSON không hợp lệ và các lỗi ngoài dự kiến
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // TODO(PG-UPDATE): Remove this stub response once all PostgreSQL operations are implemented.
  if (isRecord(error) && error.code === 'WORKFLOW_STORAGE_NOT_IMPLEMENTED') {
    return res.status(501).json({ error: 'WORKFLOW_STORAGE_NOT_IMPLEMENTED' });
  }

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
