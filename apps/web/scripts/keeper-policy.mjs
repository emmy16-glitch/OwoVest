export function decideCycle({
  nowSeconds,
  nextRun,
  endTime,
  paused,
  cancelled,
  prefundedBalance,
  amountPerCycle,
}) {
  if (cancelled) return { action: "skip", reason: "cancelled" };
  if (paused) return { action: "skip", reason: "paused" };
  if (endTime > 0n && nowSeconds > endTime) {
    return { action: "skip", reason: "schedule-ended" };
  }
  if (nowSeconds < nextRun) {
    return { action: "wait", reason: "not-due", secondsUntilDue: nextRun - nowSeconds };
  }

  return {
    action: "execute",
    outcome: prefundedBalance >= amountPerCycle ? "funded" : "missed",
    reason: prefundedBalance >= amountPerCycle ? "cycle-due" : "underfunded-cycle-due",
  };
}
