const payload = $json.payload;
const data = $getWorkflowStaticData("global");
data.seen = data.seen || {};
const key = `${payload.loanId}:requested`;
if (data.seen[key]) {
  console.log(JSON.stringify({ msg: "lendloop.loan_requested.duplicate", loanId: payload.loanId }));
  return [{ json: { ok: true, duplicate: true } }];
}
data.seen[key] = Date.now();
console.log(
  JSON.stringify({
    msg: "lendloop.loan_requested",
    loanId: payload.loanId,
    toolName: payload.toolName,
    ownerFirstName: payload.ownerFirstName,
    borrowerFirstName: payload.borrowerFirstName,
    startDate: payload.startDate,
    endDate: payload.endDate,
  }),
);
return [{ json: { ok: true, duplicate: false, loanId: payload.loanId } }];
