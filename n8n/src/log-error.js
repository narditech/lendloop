const execution = $json.execution || {};
const failure = execution.error || {};
console.error(
  JSON.stringify({
    msg: "lendloop.workflow_failed",
    workflow: $json.workflow && $json.workflow.name,
    executionId: execution.id,
    lastNode: execution.lastNodeExecuted,
    message: failure.message,
  }),
);
return [{ json: { logged: true } }];
