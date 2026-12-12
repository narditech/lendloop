const data = $getWorkflowStaticData("global");
data.reminders = data.reminders || {};
const loans = $json.loans || [];
for (const loan of loans) {
  if (data.reminders[loan.idempotencyKey]) {
    console.log(JSON.stringify({ msg: "lendloop.reminder.duplicate", loanId: loan.loanId }));
    continue;
  }
  data.reminders[loan.idempotencyKey] = Date.now();
  console.log(
    JSON.stringify({
      msg: "lendloop.reminder",
      loanId: loan.loanId,
      toolName: loan.toolName,
      ownerFirstName: loan.ownerFirstName,
      borrowerFirstName: loan.borrowerFirstName,
      endDate: loan.endDate,
    }),
  );
}
return [{ json: { asOf: $json.asOf, loanIds: $json.loanIds || [], count: loans.length } }];
