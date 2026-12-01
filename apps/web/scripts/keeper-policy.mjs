export function decideCycle({
  nowSeconds,
  nextRun,
  endTime,
  paused,
  cancelled,
  prefundedBalance,
  amountPerCycle,
  destinationPaused = false,
}) {
  if (cancelled) return { action: "skip", reason: "cancelled" };
  if (paused) return { action: "skip", reason: "paused" };
  if (endTime > 0n && nowSeconds > endTime) {
    return { action: "skip", reason: "schedule-ended" };
  }
  if (nowSeconds < nextRun) {
    return { action: "wait", reason: "not-due", secondsUntilDue: nextRun - nowSeconds };
  }

  const outcome = prefundedBalance >= amountPerCycle ? "funded" : "missed";
  if (outcome === "funded" && destinationPaused) {
    return { action: "skip", reason: "destination-paused" };
  }

  return {
    action: "execute",
    outcome,
    reason: outcome === "funded" ? "cycle-due" : "underfunded-cycle-due",
  };
}
