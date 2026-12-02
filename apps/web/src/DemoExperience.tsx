import { useState } from "react";
import { Icon, type IconName } from "./components/Icon";

type DemoProduct = "flex" | "lock" | "goal" | "save";
type DemoStage = "configure" | "review" | "success";
type DemoActivity = { id: number; title: string; detail: string; amount?: number; at: number };
type DemoReceipt = { id: string; title: string; amount: number; detail: string };

const DAY = 24 * 60 * 60 * 1000;
const STARTING_BALANCE = 250;
const DEMO_ADDRESS = "0x71A4...D42E";

const productDetails: Record<DemoProduct, { name: string; label: string; description: string; icon: IconName }> = {
  flex: { name: "OwoFlex", label: "Flexible savings", description: "Save now and withdraw whenever you need.", icon: "wallet" },
  lock: { name: "OwoLock", label: "Fixed-term savings", description: "Choose a period and keep your money locked until maturity.", icon: "lock" },
  goal: { name: "OwoGoals", label: "Target savings", description: "Build towards a target. Unlock when you reach it or the deadline arrives.", icon: "target" },
  save: { name: "OwoSave", label: "Recurring savings", description: "Prefund a schedule that moves a fixed amount into your OwoFlex vault.", icon: "repeat" },
};

function formatQor(value: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}

function formatDate(value: number | null) {
  if (!value) return "Not created";
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function DemoExperience() {
  const [connected, setConnected] = useState(false);
  const [walletBalance, setWalletBalance] = useState(STARTING_BALANCE);
  const [demoNow, setDemoNow] = useState(() => Date.now());
  const [stage, setStage] = useState<DemoStage>("configure");
  const [selectedProduct, setSelectedProduct] = useState<DemoProduct>("flex");

  const [amount, setAmount] = useState("25");
  const [lockDays, setLockDays] = useState("30");
  const [goalTargetInput, setGoalTargetInput] = useState("100");
  const [goalDays, setGoalDays] = useState("60");
  const [prefundAmount, setPrefundAmount] = useState("60");
  const [cycleAmount, setCycleAmount] = useState("10");
  const [cycleDays, setCycleDays] = useState("7");
  const [withdrawAmount, setWithdrawAmount] = useState("10");

  const [flexBalance, setFlexBalance] = useState(0);
  const [lockBalance, setLockBalance] = useState(0);
  const [lockMaturityAt, setLockMaturityAt] = useState<number | null>(null);
  const [goalBalance, setGoalBalance] = useState(0);
  const [goalTarget, setGoalTarget] = useState(0);
  const [goalDeadlineAt, setGoalDeadlineAt] = useState<number | null>(null);
  const [goalCreated, setGoalCreated] = useState(false);
  const [goalReached, setGoalReached] = useState(false);

  const [scheduleCreated, setScheduleCreated] = useState(false);
  const [scheduleBalance, setScheduleBalance] = useState(0);
  const [scheduleCycleAmount, setScheduleCycleAmount] = useState(0);
  const [scheduleIntervalDays, setScheduleIntervalDays] = useState(0);
  const [scheduleNextRun, setScheduleNextRun] = useState<number | null>(null);
  const [schedulePaused, setSchedulePaused] = useState(false);
  const [scheduleCancelled, setScheduleCancelled] = useState(false);
  const [executedCycles, setExecutedCycles] = useState(0);
  const [missedCycles, setMissedCycles] = useState(0);

  const [activity, setActivity] = useState<DemoActivity[]>([]);
  const [receipt, setReceipt] = useState<DemoReceipt | null>(null);
  const [error, setError] = useState("");

  const selectedAmount = selectedProduct === "save" ? Number(prefundAmount) : Number(amount);
  const amountIsValid = Number.isFinite(selectedAmount) && selectedAmount > 0;
  const lockDaysNumber = Number(lockDays);
  const goalDaysNumber = Number(goalDays);
  const cycleDaysNumber = Number(cycleDays);
  const cycleAmountNumber = Number(cycleAmount);
  const goalTargetNumber = Number(goalTargetInput);

  const lockValid = selectedProduct !== "lock" ||
    (Number.isInteger(lockDaysNumber) && lockDaysNumber > 0 && lockDaysNumber <= 3650);
  const goalValid = selectedProduct !== "goal" ||
    (Number.isInteger(goalDaysNumber) && goalDaysNumber > 0 && goalDaysNumber <= 3650 &&
      Number.isFinite(goalTargetNumber) && goalTargetNumber > 0);
  const saveValid = selectedProduct !== "save" || (
    Number.isInteger(cycleDaysNumber) && cycleDaysNumber > 0 && cycleDaysNumber <= 3650 &&
    Number.isFinite(cycleAmountNumber) && cycleAmountNumber > 0 &&
    selectedAmount >= cycleAmountNumber
  );
  const canReview = connected && amountIsValid && selectedAmount <= walletBalance && lockValid && goalValid && saveValid;
  const lockUnlocked = lockMaturityAt !== null && demoNow >= lockMaturityAt;
  const goalUnlocked = goalCreated && (goalReached || (goalDeadlineAt !== null && demoNow >= goalDeadlineAt));
  const scheduleDue = scheduleCreated && !scheduleCancelled && !schedulePaused &&
    scheduleNextRun !== null && demoNow >= scheduleNextRun;
  const goalProgress = goalTarget > 0 ? Math.min(100, (goalBalance / goalTarget) * 100) : 0;

  const recordActivity = (title: string, detail: string, value?: number, at = demoNow) => {
    setActivity((current) => [{ id: current.length + 1, title, detail, amount: value, at }, ...current]);
  };

  const connectDemoWallet = () => {
    setConnected(true);
    recordActivity("Demo wallet connected", "A simulated wallet is ready. No wallet extension was opened.");
  };

  const selectProduct = (product: DemoProduct) => {
    setSelectedProduct(product);
    setStage("configure");
    setError("");
    setReceipt(null);
  };

  const reviewSave = () => {
    setError("");
    if (!amountIsValid) return setError("Enter an amount greater than zero.");
    if (selectedAmount > walletBalance) return setError("The demo wallet does not have enough QOR for this amount.");
    if (!lockValid) return setError("Choose a lock period between 1 and 3,650 days.");
    if (!goalValid) return setError("Enter a valid goal target and a deadline between 1 and 3,650 days.");
    if (!saveValid) return setError("The prefund must cover at least one cycle. Check the cycle amount and interval.");
    setStage("review");
  };

  const confirmDemoSave = () => {
    if (!canReview) {
      setStage("configure");
      setError("Please check the amount and savings settings before confirming.");
      return;
    }

    const value = selectedAmount;
    const product = productDetails[selectedProduct];
    let detail = "";

    if (selectedProduct === "flex") {
      setFlexBalance((current) => current + value);
      detail = "Added to your flexible vault. You can withdraw it at any time.";
    } else if (selectedProduct === "lock") {
      const maturity = lockMaturityAt ?? demoNow + lockDaysNumber * DAY;
      setLockBalance((current) => current + value);
      if (lockMaturityAt === null) setLockMaturityAt(maturity);
      detail = `Locked until ${formatDate(maturity)}. Early withdrawal is unavailable.`;
    } else if (selectedProduct === "goal") {
      const target = goalCreated ? goalTarget : goalTargetNumber;
      const deadline = goalCreated && goalDeadlineAt !== null ? goalDeadlineAt : demoNow + goalDaysNumber * DAY;
      const nextBalance = goalBalance + value;
      setGoalBalance(nextBalance);
      setGoalTarget(target);
      setGoalDeadlineAt(deadline);
      setGoalCreated(true);
      if (nextBalance >= target) setGoalReached(true);
      detail = `Added to your goal. ${formatQor(nextBalance)} of ${formatQor(target)} QOR saved.`;
    } else {
      if (!scheduleCreated || scheduleCancelled) {
        setScheduleCycleAmount(cycleAmountNumber);
        setScheduleIntervalDays(cycleDaysNumber);
        setScheduleNextRun(demoNow + cycleDaysNumber * DAY);
        setSchedulePaused(false);
        setScheduleCancelled(false);
        setScheduleCreated(true);
        setExecutedCycles(0);
        setMissedCycles(0);
        detail = `Recurring schedule created: ${formatQor(cycleAmountNumber)} QOR every ${cycleDaysNumber} days.`;
      } else {
        detail = "Added more funds to your existing recurring schedule.";
      }
      setScheduleBalance((current) => current + value);
    }

    setWalletBalance((current) => Number((current - value).toFixed(2)));
    const nextId = activity.length + 1;
    const newReceipt = {
      id: `DEMO-${String(nextId).padStart(4, "0")}`,
      title: `${product.name} save simulated`,
      amount: value,
      detail,
    };
    setReceipt(newReceipt);
    recordActivity(newReceipt.title, detail, value);
    setStage("success");
  };

  const withdraw = (product: "flex" | "lock" | "goal") => {
    const value = Number(withdrawAmount);
    if (!Number.isFinite(value) || value <= 0) return setError("Enter a withdrawal amount greater than zero.");

    const balance = product === "flex" ? flexBalance : product === "lock" ? lockBalance : goalBalance;
    if (value > balance) return setError("The withdrawal amount is greater than this demo vault balance.");
    if (product === "lock" && !lockUnlocked) return setError("This demo lock has not reached maturity yet.");
    if (product === "goal" && !goalUnlocked) return setError("This demo goal is still locked. Reach the target or advance to its deadline.");

    if (product === "flex") setFlexBalance((current) => Number((current - value).toFixed(2)));
    if (product === "lock") setLockBalance((current) => Number((current - value).toFixed(2)));
    if (product === "goal") setGoalBalance((current) => Number((current - value).toFixed(2)));
    setWalletBalance((current) => Number((current + value).toFixed(2)));
    const title = `${productDetails[product].name} withdrawal simulated`;
    recordActivity(title, `${formatQor(value)} QOR returned to the demo wallet.`, value);
    setReceipt({
      id: `DEMO-${String(activity.length + 1).padStart(4, "0")}`,
      title,
      amount: value,
      detail: "The simulated withdrawal is complete. No blockchain transaction was sent.",
    });
    setStage("success");
    setError("");
  };

  const advanceTime = (days: number, reason: string, targetTime?: number) => {
    const nextTime = targetTime ?? demoNow + days * DAY;
    setDemoNow(nextTime);
    recordActivity("Demo time advanced", reason, undefined, nextTime);
    setError("");
  };

  const runNextCycle = () => {
    if (!scheduleDue || scheduleNextRun === null) return;
    const nextRun = scheduleNextRun + scheduleIntervalDays * DAY;
    if (scheduleBalance >= scheduleCycleAmount) {
      setScheduleBalance((current) => Number((current - scheduleCycleAmount).toFixed(2)));
      setFlexBalance((current) => Number((current + scheduleCycleAmount).toFixed(2)));
      setExecutedCycles((current) => current + 1);
      recordActivity("OwoSave cycle executed", `${formatQor(scheduleCycleAmount)} QOR moved into your OwoFlex demo vault.`, scheduleCycleAmount);
      setReceipt({
        id: `DEMO-${String(activity.length + 1).padStart(4, "0")}`,
        title: "Recurring transfer simulated",
        amount: scheduleCycleAmount,
        detail: "The scheduled amount was moved from demo prefunding into OwoFlex.",
      });
    } else {
      setMissedCycles((current) => current + 1);
      recordActivity("OwoSave cycle missed", "The schedule did not have enough demo funds for this cycle.", scheduleCycleAmount);
    }
    setScheduleNextRun(nextRun);
    setStage("success");
    setError("");
  };

  const toggleSchedule = () => {
    const nextPaused = !schedulePaused;
    setSchedulePaused(nextPaused);
    recordActivity(nextPaused ? "OwoSave schedule paused" : "OwoSave schedule resumed",
      nextPaused ? "Scheduled transfers are on hold." : "Scheduled transfers can run when due.");
  };

  const cancelSchedule = () => {
    if (!scheduleCreated || scheduleCancelled) return;
    const refund = scheduleBalance;
    setWalletBalance((current) => Number((current + refund).toFixed(2)));
    setScheduleBalance(0);
    setScheduleCancelled(true);
    setSchedulePaused(false);
    recordActivity("OwoSave schedule cancelled",
      `${formatQor(refund)} QOR of unused demo prefunding returned to the demo wallet.`, refund);
    setReceipt({
      id: `DEMO-${String(activity.length + 1).padStart(4, "0")}`,
      title: "Schedule cancelled in demo",
      amount: refund,
      detail: "Unused prefunding was returned to the simulated wallet.",
    });
    setStage("success");
  };

  const resetDemo = () => {
    setConnected(false);
    setWalletBalance(STARTING_BALANCE);
    setDemoNow(Date.now());
    setStage("configure");
    setSelectedProduct("flex");
    setAmount("25");
    setLockDays("30");
    setGoalTargetInput("100");
    setGoalDays("60");
    setPrefundAmount("60");
    setCycleAmount("10");
    setCycleDays("7");
    setWithdrawAmount("10");
    setFlexBalance(0);
    setLockBalance(0);
    setLockMaturityAt(null);
    setGoalBalance(0);
    setGoalTarget(0);
    setGoalDeadlineAt(null);
    setGoalCreated(false);
    setGoalReached(false);
    setScheduleCreated(false);
    setScheduleBalance(0);
    setScheduleCycleAmount(0);
    setScheduleIntervalDays(0);
    setScheduleNextRun(null);
    setSchedulePaused(false);
    setScheduleCancelled(false);
    setExecutedCycles(0);
    setMissedCycles(0);
    setActivity([]);
    setReceipt(null);
    setError("");
  };

  const selectedProductInfo = productDetails[selectedProduct];
  const currentDemoTime = new Date(demoNow).toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });

  return (
    <section className="demo-experience" aria-labelledby="demo-title">
      <div className="demo-page-heading">
        <div>
          <h1 id="demo-title">Try OwoVest</h1>
          <p>Explore the four savings products with sample QOR.</p>
        </div>
      </div>

      <div className="demo-safety-banner" role="note">
        <span className="demo-safety-icon"><Icon name="info" size={14} /></span>
        <div>
          <strong>Demo only</strong>
          <p>Uses fictional QOR. No wallet or blockchain transaction is involved.</p>
        </div>
      </div>

      <div className="demo-wallet-bar">
        <div className="demo-wallet-identity">
          <span className="demo-wallet-icon"><Icon name="wallet" size={22} /></span>
          <div><span className="eyebrow">SAMPLE WALLET</span><strong>{connected ? "Demo wallet connected" : "Not connected"}</strong><small>{connected ? DEMO_ADDRESS : "Start with 250 sample QOR"}</small></div>
        </div>
        <div className="demo-wallet-balance"><span>AVAILABLE</span><strong>{connected ? `${formatQor(walletBalance)} QOR` : "— QOR"}</strong></div>
        <button className="button button-primary demo-wallet-button" type="button" onClick={connected ? resetDemo : connectDemoWallet}>
          {connected ? "Reset demo" : "Start demo"}
        </button>
      </div>

      {connected && (
        <>
          <div className="demo-progress">
            <div className="demo-progress-heading">
              <span className="demo-clock">Demo time · {currentDemoTime}</span>
            </div>
            <div className="demo-steps" aria-label="Demo progress">
              <span className={stage === "configure" ? "demo-step active" : "demo-step done"}><i>{stage === "configure" ? "1" : <Icon name="check" size={11} />}</i> Choose</span>
              <span className={stage === "review" ? "demo-step active" : stage === "success" ? "demo-step done" : "demo-step"}><i>{stage === "success" ? <Icon name="check" size={11} /> : "2"}</i> Review</span>
              <span className={stage === "success" ? "demo-step active" : "demo-step"}><i>3</i> Complete</span>
            </div>
          </div>

          {error && <p className="status-error demo-global-error" role="alert">{error}</p>}
          <div className="demo-main-grid">
            <section className="panel demo-builder">
              {stage === "configure" && (
                <>
                  <div className="demo-section-heading"><h2>Choose a product</h2></div>
                  <div className="demo-product-options" role="group" aria-label="Savings product">
                    {(Object.keys(productDetails) as DemoProduct[]).map((key) => {
                      const product = productDetails[key];
                      return (
                        <button className={selectedProduct === key ? "demo-product-option selected" : "demo-product-option"}
                          type="button" key={key} aria-pressed={selectedProduct === key} onClick={() => selectProduct(key)}>
                          <span className={`demo-product-icon demo-icon-${key}`}><Icon name={product.icon} size={18} /></span>
                          <span><strong>{product.name}</strong><small>{product.label}</small></span>
                          <i><Icon name={selectedProduct === key ? "check" : "plus"} size={13} /></i>
                        </button>
                      );
                    })}
                  </div>

                  <div className="demo-selected-product">
                    <div className={`demo-product-icon demo-icon-${selectedProduct}`}><Icon name={selectedProductInfo.icon} size={20} /></div>
                    <div><strong>{selectedProductInfo.name}</strong><p>{selectedProductInfo.description}</p></div>
                  </div>

                  <div className="demo-input-grid">
                    {selectedProduct !== "save" ? (
                      <label className="field-label">
                        {selectedProduct === "goal" ? "Contribution amount (QOR)" : "Amount to save (QOR)"}
                        <input id="demo-amount" aria-label={selectedProduct === "goal" ? "Contribution amount" : "Amount to save"} type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={!amountIsValid || selectedAmount > walletBalance} aria-describedby={!amountIsValid || selectedAmount > walletBalance ? "demo-amount-error" : undefined} />
                      </label>
                    ) : (
                      <label className="field-label">Amount to set aside (QOR)
                        <input id="demo-amount" aria-label="Amount to set aside" type="number" min="0.01" step="0.01" inputMode="decimal" value={prefundAmount} onChange={(event) => setPrefundAmount(event.target.value)} aria-invalid={!amountIsValid || selectedAmount > walletBalance} aria-describedby={!amountIsValid || selectedAmount > walletBalance ? "demo-amount-error" : undefined} />
                      </label>
                    )}
                    {selectedProduct === "lock" && <label className="field-label">Lock duration (days)<input aria-label="Lock duration" type="number" min="1" max="3650" step="1" value={lockDays} onChange={(event) => setLockDays(event.target.value)} disabled={lockMaturityAt !== null} aria-invalid={!lockValid} aria-describedby={!lockValid ? "demo-lock-error" : undefined} /></label>}
                    {selectedProduct === "goal" && <>
                      <label className="field-label">Savings target (QOR)<input aria-label="Savings target" type="number" min="0.01" step="0.01" value={goalTargetInput} onChange={(event) => setGoalTargetInput(event.target.value)} disabled={goalCreated} aria-invalid={!goalValid} aria-describedby={!goalValid ? "demo-goal-error" : undefined} /></label>
                      <label className="field-label">Goal deadline (days)<input aria-label="Goal deadline" type="number" min="1" max="3650" step="1" value={goalDays} onChange={(event) => setGoalDays(event.target.value)} disabled={goalCreated} aria-invalid={!goalValid} aria-describedby={!goalValid ? "demo-goal-error" : undefined} /></label>
                    </>}
                    {selectedProduct === "save" && <>
                      <label className="field-label">Amount per cycle (QOR)<input aria-label="Amount per cycle" type="number" min="0.01" step="0.01" value={cycleAmount} onChange={(event) => setCycleAmount(event.target.value)} disabled={scheduleCreated && !scheduleCancelled} aria-invalid={!saveValid} aria-describedby={!saveValid ? "demo-save-error" : undefined} /></label>
                      <label className="field-label">Transfer frequency (days)<input aria-label="Transfer frequency" type="number" min="1" max="3650" step="1" value={cycleDays} onChange={(event) => setCycleDays(event.target.value)} disabled={scheduleCreated && !scheduleCancelled} aria-invalid={!saveValid} aria-describedby={!saveValid ? "demo-save-error" : undefined} /></label>
                    </>}
                  </div>

                  {(!amountIsValid || selectedAmount > walletBalance) && <p id="demo-amount-error" className="status-error demo-validation-message" role="status" aria-live="polite">{!amountIsValid ? "Enter an amount greater than zero." : `Your sample wallet has ${formatQor(walletBalance)} QOR available.`}</p>}
                  {selectedProduct === "lock" && !lockValid && <p id="demo-lock-error" className="status-error demo-validation-message" role="status" aria-live="polite">Choose a lock period between 1 and 3,650 days.</p>}
                  {selectedProduct === "goal" && !goalValid && <p id="demo-goal-error" className="status-error demo-validation-message" role="status" aria-live="polite">Enter a goal target greater than zero and a deadline between 1 and 3,650 days.</p>}
                  {selectedProduct === "save" && !saveValid && <p id="demo-save-error" className="status-error demo-validation-message" role="status" aria-live="polite">Use a positive cycle amount and a frequency between 1 and 3,650 days. Prefunding must cover at least one cycle.</p>}

                  {selectedProduct === "lock" && lockMaturityAt !== null && <p className="demo-inline-note">This demo vault's maturity is fixed at creation. Additional deposits do not extend the lock.</p>}
                  {selectedProduct === "goal" && goalCreated && <p className="demo-inline-note">Your goal is already set to {formatQor(goalTarget)} QOR with a deadline of {formatDate(goalDeadlineAt)}. New saves will add to this goal.</p>}
                  {selectedProduct === "save" && scheduleCreated && !scheduleCancelled && <p className="demo-inline-note">Your schedule is already set to {formatQor(scheduleCycleAmount)} QOR every {scheduleIntervalDays} days. This save will add more prefunding to it.</p>}
                  {selectedProduct === "save" && <p className="demo-inline-note">OwoSave keeps the prefunded amount in its schedule until a cycle is due, then sends the fixed cycle amount to your OwoFlex vault.</p>}

                  <div className="demo-review-footer">
                    <span>Wallet available after save <strong>{amountIsValid ? `${formatQor(walletBalance - selectedAmount)} QOR` : "—"}</strong></span>
                    <button className="button button-primary" type="button" disabled={!canReview} onClick={reviewSave}>Review demo save <Icon name="arrow-right" size={14} className="inline-icon" /></button>
                  </div>
                </>
              )}

              {stage === "review" && (
                <div className="demo-review-screen">
                  <h2>Review your save</h2>
                  <p>Check the details before confirming.</p>
                  <div className="demo-review-amount"><span>Amount to save</span><strong>{formatQor(selectedAmount)} <small>QOR</small></strong></div>
                  <div className="demo-review-rows">
                    <div><span>Savings product</span><strong>{selectedProductInfo.name}</strong></div>
                    {selectedProduct === "lock" && <div><span>Maturity date</span><strong>{lockMaturityAt !== null ? formatDate(lockMaturityAt) : `${lockDaysNumber} days from now`}</strong></div>}
                    {selectedProduct === "goal" && <><div><span>Goal target</span><strong>{formatQor(goalCreated ? goalTarget : goalTargetNumber)} QOR</strong></div><div><span>Deadline</span><strong>{goalCreated ? formatDate(goalDeadlineAt) : `${goalDaysNumber} days from now`}</strong></div></>}
                    {selectedProduct === "save" && <><div><span>Amount per cycle</span><strong>{formatQor(scheduleCreated && !scheduleCancelled ? scheduleCycleAmount : cycleAmountNumber)} QOR</strong></div><div><span>Frequency</span><strong>Every {scheduleCreated && !scheduleCancelled ? scheduleIntervalDays : cycleDaysNumber} days</strong></div><div><span>Destination</span><strong>Your OwoFlex demo vault</strong></div></>}
                    <div><span>Wallet balance before</span><strong>{formatQor(walletBalance)} QOR</strong></div>
                    <div><span>Wallet balance after</span><strong>{formatQor(walletBalance - selectedAmount)} QOR</strong></div>
                    <div><span>Network</span><strong>Simulation only</strong></div>
                  </div>
                  <div className="demo-review-actions">
                    <button className="button button-quiet" type="button" onClick={() => setStage("configure")}>Back to edit</button>
                    <button className="button button-primary" type="button" onClick={confirmDemoSave}>Confirm demo save <Icon name="check" size={14} className="inline-icon" /></button>
                  </div>
                </div>
              )}

              {stage === "success" && receipt && (
                <div className="demo-success-screen" role="status">
                  <div className="demo-success-mark"><Icon name="check-circle" size={36} /></div>
                  <h2>{receipt.title}</h2>
                  <strong className="demo-success-amount">{formatQor(receipt.amount)} <small>QOR</small></strong>
                  <p>{receipt.detail}</p>
                  <div className="demo-receipt-line"><span>Demo receipt</span><strong>{receipt.id}</strong></div>
                  <div className="demo-receipt-line"><span>Status</span><strong className="demo-status-success">Completed in demo</strong></div>
                  <button className="button button-primary" type="button" onClick={() => { setStage("configure"); setError(""); }}>Make another demo action <Icon name="arrow-right" size={14} className="inline-icon" /></button>
                </div>
              )}
            </section>

            <aside className="demo-dashboard">
              <section className="panel demo-summary-card">
                <div className="demo-summary-top"><span className="eyebrow">DEMO PORTFOLIO</span><span className="demo-live-dot">Simulation active</span></div>
                <strong>{formatQor(flexBalance + lockBalance + goalBalance + scheduleBalance)} <small>QOR</small></strong>
                <div className="demo-summary-breakdown">
                  <div><span>Available in wallet</span><strong>{formatQor(walletBalance)} QOR</strong></div>
                  <div><span>In savings products</span><strong>{formatQor(flexBalance + lockBalance + goalBalance + scheduleBalance)} QOR</strong></div>
                </div>
              </section>

              <section className="panel demo-vault-card">
                <div className="demo-vault-heading"><span className="demo-product-icon demo-icon-flex"><Icon name="wallet" size={18} /></span><div><h3>OwoFlex</h3></div><span className="demo-status-pill">Available</span></div>
                <strong className="demo-vault-amount">{formatQor(flexBalance)} <small>QOR</small></strong>
                <p>Withdraw any time. OwoSave transfers also arrive here.</p>
                <div className="demo-withdraw-row">
                  <label><span>Withdraw amount</span><input aria-label="OwoFlex withdrawal amount" type="number" min="0.01" step="0.01" value={withdrawAmount} onChange={(event) => setWithdrawAmount(event.target.value)} /></label>
                  <button className="button button-secondary" type="button" disabled={flexBalance <= 0} onClick={() => withdraw("flex")}>Withdraw</button>
                </div>
              </section>

              <section className="panel demo-vault-card">
                <div className="demo-vault-heading"><span className="demo-product-icon demo-icon-lock"><Icon name="lock" size={18} /></span><div><h3>OwoLock</h3></div><span className={lockUnlocked ? "demo-status-pill unlocked" : "demo-status-pill locked"}>{lockBalance <= 0 ? "Empty" : lockUnlocked ? "Unlocked" : "Locked"}</span></div>
                <strong className="demo-vault-amount">{formatQor(lockBalance)} <small>QOR</small></strong>
                <div className="demo-vault-detail"><span>Maturity date</span><strong>{formatDate(lockMaturityAt)}</strong></div>
                {lockBalance > 0 && !lockUnlocked && <button className="button button-quiet demo-full-button" type="button" onClick={() => advanceTime(0, "Fast-forwarded to the OwoLock maturity date.", lockMaturityAt ?? undefined)}>Fast-forward to unlock</button>}
                {lockBalance > 0 && lockUnlocked && <button className="button button-secondary demo-full-button" type="button" onClick={() => withdraw("lock")}>Withdraw from OwoLock</button>}
                <small className="demo-rule-note">{lockBalance > 0 && !lockUnlocked ? "Withdrawals unlock at maturity." : lockBalance > 0 ? "Matured. Withdrawals are available." : "No OwoLock vault yet."}</small>
              </section>

              <section className="panel demo-vault-card">
                <div className="demo-vault-heading"><span className="demo-product-icon demo-icon-goal"><Icon name="target" size={18} /></span><div><h3>OwoGoals</h3></div><span className={goalUnlocked ? "demo-status-pill unlocked" : "demo-status-pill locked"}>{!goalCreated ? "Not started" : goalReached ? "Target reached" : goalUnlocked ? "Deadline reached" : "In progress"}</span></div>
                <strong className="demo-vault-amount">{formatQor(goalBalance)} <small>QOR</small></strong>
                {goalCreated && <>
                  <div className="demo-goal-meta"><span>Target <strong>{formatQor(goalTarget)} QOR</strong></span><span>{goalProgress.toFixed(0)}%</span></div>
                  <div className="demo-goal-track"><span style={{ transform: `scaleX(${goalProgress / 100})` }} /></div>
                  <div className="demo-vault-detail"><span>Deadline</span><strong>{formatDate(goalDeadlineAt)}</strong></div>
                </>}
                {goalCreated && !goalUnlocked && goalDeadlineAt !== null && <button className="button button-quiet demo-full-button" type="button" onClick={() => advanceTime(0, "Fast-forwarded to the OwoGoals deadline.", goalDeadlineAt)}>Fast-forward to deadline</button>}
                {goalCreated && goalUnlocked && <button className="button button-secondary demo-full-button" type="button" disabled={goalBalance <= 0} onClick={() => withdraw("goal")}>Withdraw from OwoGoals</button>}
                <small className="demo-rule-note">{!goalCreated ? "Set a target and deadline to begin." : goalReached ? "Target reached. Withdrawals are available." : goalUnlocked ? "Deadline reached. Withdrawals are available." : "Unlocks at the target or deadline."}</small>
              </section>

              <section className="panel demo-vault-card">
                <div className="demo-vault-heading"><span className="demo-product-icon demo-icon-save"><Icon name="repeat" size={18} /></span><div><h3>OwoSave</h3></div><span className={scheduleCancelled ? "demo-status-pill locked" : schedulePaused ? "demo-status-pill locked" : scheduleCreated ? "demo-status-pill unlocked" : "demo-status-pill"}>{scheduleCancelled ? "Cancelled" : schedulePaused ? "Paused" : scheduleCreated ? "Active" : "Not started"}</span></div>
                <strong className="demo-vault-amount">{formatQor(scheduleBalance)} <small>QOR prefunded</small></strong>
                {scheduleCreated && <>
                  <div className="demo-vault-detail"><span>Per cycle</span><strong>{formatQor(scheduleCycleAmount)} QOR</strong></div>
                  <div className="demo-vault-detail"><span>Frequency</span><strong>Every {scheduleIntervalDays} days</strong></div>
                  <div className="demo-vault-detail"><span>Next cycle</span><strong>{formatDate(scheduleNextRun)}</strong></div>
                  <div className="demo-vault-detail"><span>Completed / missed</span><strong>{executedCycles} / {missedCycles}</strong></div>
                  <div className="demo-schedule-actions">
                    <button className="button button-quiet" type="button" disabled={scheduleCancelled} onClick={toggleSchedule}>{schedulePaused ? "Resume" : "Pause"}</button>
                    <button className="button button-secondary" type="button" disabled={!scheduleDue} onClick={runNextCycle}>Run due cycle</button>
                    <button className="button button-danger" type="button" disabled={scheduleCancelled} onClick={cancelSchedule}>Cancel & refund</button>
                  </div>
                  {scheduleCreated && !scheduleCancelled && !schedulePaused && <button className="button button-quiet demo-full-button" type="button" onClick={() => advanceTime(scheduleIntervalDays, `Advanced the demo clock by ${scheduleIntervalDays} days.`)}>Advance {scheduleIntervalDays} days</button>}
                </>}
                <small className="demo-rule-note">{!scheduleCreated ? "No recurring schedule yet." : scheduleCancelled ? "Cancelled. Unused funds were returned." : schedulePaused ? "Transfers paused." : scheduleDue ? "A cycle is due." : "Funds stay here until the next cycle."}</small>
              </section>
            </aside>
          </div>

          <section className="panel demo-activity-panel">
            <div className="demo-activity-heading"><div><h2>Recent activity</h2></div><span>{activity.length} event{activity.length === 1 ? "" : "s"}</span></div>
            {activity.length === 0 ? <p className="demo-empty-activity">Your demo activity will appear here.</p> : (
              <div className="demo-activity-list">
                {activity.map((item) => (
                  <div className="demo-activity-item" key={item.id}>
                    <span className="demo-activity-mark"><Icon name="check" size={15} /></span>
                    <div><strong>{item.title}</strong><small>{item.detail}</small><time>{new Date(item.at).toLocaleString()}</time></div>
                    <span className="demo-activity-amount">{item.amount !== undefined ? `${formatQor(item.amount)} QOR` : "DEMO"}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
