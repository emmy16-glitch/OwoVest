import test from "node:test";
import assert from "node:assert/strict";
import { decideCycle } from "./keeper-policy.mjs";

const base = {
  nowSeconds: 1_000n,
  nextRun: 1_000n,
  endTime: 0n,
  paused: false,
  cancelled: false,
  prefundedBalance: 5n,
  amountPerCycle: 5n,
};

test("waits until the scheduled timestamp", () => {
  const result = decideCycle({ ...base, nowSeconds: 999n });
  assert.equal(result.action, "wait");
  assert.equal(result.secondsUntilDue, 1n);
});

test("executes a funded cycle when due", () => {
  const result = decideCycle(base);
  assert.equal(result.action, "execute");
  assert.equal(result.outcome, "funded");
});

test("executes an underfunded due cycle so the contract records it as missed", () => {
  const result = decideCycle({ ...base, prefundedBalance: 4n });
  assert.equal(result.action, "execute");
  assert.equal(result.outcome, "missed");
});

test("does not execute a paused schedule", () => {
  assert.deepEqual(decideCycle({ ...base, paused: true }), {
    action: "skip",
    reason: "paused",
  });
});

test("does not execute a cancelled schedule", () => {
  assert.deepEqual(decideCycle({ ...base, cancelled: true }), {
    action: "skip",
    reason: "cancelled",
  });
});

test("allows a cycle at the exact end timestamp", () => {
  const result = decideCycle({ ...base, endTime: 1_000n });
  assert.equal(result.action, "execute");
});

test("stops after the schedule end timestamp", () => {
  const result = decideCycle({ ...base, nowSeconds: 1_001n, endTime: 1_000n });
  assert.deepEqual(result, { action: "skip", reason: "schedule-ended" });
});

test("supports schedules without an end timestamp", () => {
  const result = decideCycle({ ...base, endTime: 0n });
  assert.equal(result.action, "execute");
});

test("skips a funded cycle while the destination vault is paused", () => {
  assert.deepEqual(decideCycle({ ...base, destinationPaused: true }), {
    action: "skip",
    reason: "destination-paused",
  });
});

test("still records an underfunded missed cycle when the destination is paused", () => {
  const result = decideCycle({
    ...base,
    prefundedBalance: 4n,
    destinationPaused: true,
  });
  assert.equal(result.action, "execute");
  assert.equal(result.outcome, "missed");
});
