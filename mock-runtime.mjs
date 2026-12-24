import express from 'express';
import console from 'node:console';

const app = express();
app.use(express.json());

app.post('/internal/v1/execute', (req, res) => {
  if (req.get('Authorization') !== 'Bearer local-a05') {
    return res.sendStatus(401);
  }

  const { run_id, config } = req.body;
  const graph = config?.graph;
  console.log('execute', run_id, graph?.template);

  if (
    !Array.isArray(graph?.edges) ||
    graph.edges.length !== 2 ||
    typeof graph.template !== 'string'
  ) {
    return res.status(422).json({ error: 'INVALID_GRAPH' });
  }

  return res.json({
    run_id,
    status: 'succeeded',
    output: graph.template.replace('{{llm.answer}}', 'mock answer'),
    error: null,
    trace: [],
  });
});

app.listen(3001, '127.0.0.1');
