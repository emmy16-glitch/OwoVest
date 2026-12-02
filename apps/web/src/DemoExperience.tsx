import { useRef, useState } from "react";
import { Icon, type IconName } from "./components/Icon";

type DemoProduct = "flex" | "lock" | "goal" | "save";
type DemoStage = "dashboard" | "product" | "review" | "success";
type DemoAction = "deposit" | "withdraw" | "cancel" | "cycle";

type DemoActivity = {
  id: number;
  title: string;
  detail: string;
  amount?: number;
  at: number;
};

type DemoReview = {
  action: DemoAction;
  product: DemoProduct;
  amount: number;
  walletBefore: number;
  walletAfter: number;
  productBefore: number;
  productAfter: number;
  title: string;
  detail: string;
  lockMaturityAt?: number;
  goalTarget?: number;
  goalDeadlineAt?: number;
  cycleAmount?: number;
  cycleDays?: number;
  scheduleNextRun?: number;
  destinationBefore?: number;
  destinationAfter?: number;
  cycleMissed?: boolean;
};

type DemoReceipt = {
  id: string;
  title: string;
  detail: string;
  amount: number;
  product: DemoProduct;
  action: DemoAction;
  status: string;
  walletBalance: number;
  productBalance: number;
  destinationBalance?: number;
};

const DAY = 24 * 60 * 60 * 1000;
const STARTING_BALANCE = 250;
const productOrder: DemoProduct[] = ["flex", "lock", "goal", "save"];

const productDetails: Record<DemoProduct, {
  name: string;
  label: string;
  description: string;
  icon: IconName;
}> = {
  flex: {
    name: "OwoFlex",
    label: "Flexible savings",
    description: "Keep money accessible. Add funds and withdraw whenever you need.",
    icon: "wallet",
  },
  lock: {
    name: "OwoLock",
    label: "Fixed-term savings",
    description: "Choose a lock period and withdraw when the maturity date arrives.",
    icon: "lock",
  },
  goal: {
    name: "OwoGoals",
    label: "Target savings",
    description: "Set a target and deadline, then track your progress as you save.",
    icon: "target",
  },
  save: {
    name: "OwoSave",
    label: "Recurring savings",
    description: "Prefund a schedule that moves a fixed amount into OwoFlex each cycle.",
    icon: "repeat",
  },
};

function roundQor(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatQor(value: number) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(roundQor(value));
}

function formatDate(value: number | null) {
  if (value === null) return "Not set";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: number) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function parseAmount(value: string) {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return Number.isFinite(amount) && amount > 0 ? roundQor(amount) : null;
}

export default function DemoExperience() {
  const [started, setStarted] = useState(false);
  const [stage, setStage] = useState<DemoStage>("dashboard");
  const [selectedProduct, setSelectedProduct] = useState<DemoProduct>("flex");
  const [actionMode, setActionMode] = useState<"deposit" | "withdraw">("deposit");

  const [walletBalance, setWalletBalance] = useState(STARTING_BALANCE);
  const [demoNow, setDemoNow] = useState(() => Date.now());
  const [amount, setAmount] = useState("25");
  const [lockDays, setLockDays] = useState("30");
  const [goalTargetInput, setGoalTargetInput] = useState("100");
  const [goalDays, setGoalDays] = useState("60");
  const [prefundAmount, setPrefundAmount] = useState("60");
  const [cycleAmount, setCycleAmount] = useState("10");
  const [cycleDays, setCycleDays] = useState("7");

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
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [review, setReview] = useState<DemoReview | null>(null);
  const [receipt, setReceipt] = useState<DemoReceipt | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const confirming = useRef(false);
  const confirmedReview = useRef<DemoReview | null>(null);

  const lockDaysNumber = Number(lockDays);
  const goalDaysNumber = Number(goalDays);
  const goalTargetNumber = Number(goalTargetInput);
  const cycleDaysNumber = Number(cycleDays);
  const cycleAmountNumber = Number(cycleAmount);
  const scheduleIsActive = scheduleCreated && !scheduleCancelled;
  const effectiveCycleAmount = scheduleIsActive ? scheduleCycleAmount : cycleAmountNumber;
  const effectiveCycleDays = scheduleIsActive ? scheduleIntervalDays : cycleDaysNumber;

  const lockUnlocked = lockMaturityAt !== null && demoNow >= lockMaturityAt;
  const goalUnlocked = goalCreated && (
    goalReached || (goalDeadlineAt !== null && demoNow >= goalDeadlineAt)
  );
  const scheduleDue = scheduleIsActive && !schedulePaused &&
    scheduleNextRun !== null && demoNow >= scheduleNextRun;
  const goalProgress = goalTarget > 0
    ? Math.min(100, (goalBalance / goalTarget) * 100)
    : 0;
  const totalSavings = roundQor(flexBalance + lockBalance + goalBalance + scheduleBalance);
  const currentProductBalance = selectedProduct === "flex"
    ? flexBalance
    : selectedProduct === "lock"
      ? lockBalance
      : selectedProduct === "goal"
        ? goalBalance
        : scheduleBalance;

  const getProductBalance = (product: DemoProduct) => {
    if (product === "flex") return flexBalance;
    if (product === "lock") return lockBalance;
    if (product === "goal") return goalBalance;
    return scheduleBalance;
  };

  const getProductStatus = (product: DemoProduct) => {
    if (product === "flex") return "Available";
    if (product === "lock") {
      return lockBalance <= 0 ? "Not started" : lockUnlocked ? "Unlocked" : "Locked";
    }
    if (product === "goal") {
      if (!goalCreated) return "Not started";
      if (goalReached) return "Target reached";
      return goalUnlocked ? "Unlocked" : "In progress";
    }
    if (!scheduleCreated || scheduleCancelled) return "Not started";
    if (schedulePaused) return "Paused";
    return scheduleDue ? "Due now" : "Active";
  };

  const getProductSummary = (product: DemoProduct) => {
    if (product === "flex") return "Available to withdraw at any time";
    if (product === "lock") {
      return lockBalance > 0
        ? "Matures " + formatDate(lockMaturityAt)
        : "Choose a term for your first lock";
    }
    if (product === "goal") {
      return goalCreated
        ? formatQor(goalBalance) + " of " + formatQor(goalTarget) + " QOR saved"
        : "Set a target and deadline to begin";
    }
    return scheduleIsActive
      ? formatQor(scheduleCycleAmount) + " QOR every " + scheduleIntervalDays + " days"
      : "Create a schedule for regular transfers";
  };

  const recordActivity = (title: string, detail: string, value?: number, at = demoNow) => {
    setActivity((current) => [
      { id: current.length + 1, title, detail, amount: value, at },
      ...current,
    ]);
  };

  const startDemo = () => {
    setStarted(true);
    setStage("dashboard");
    setWalletBalance(STARTING_BALANCE);
    setDemoNow(Date.now());
    setActivity([{
      id: 1,
      title: "Sample wallet started",
      detail: "250 fictional QOR is ready to explore. No wallet was connected.",
      at: Date.now(),
    }]);
    setError("");
    setNotice("");
  };

  const openProduct = (product: DemoProduct) => {
    setSelectedProduct(product);
    setActionMode("deposit");
    setAmount("25");
    setStage("product");
    setReview(null);
    setReceipt(null);
    setError("");
    setNotice("");
  };

  const returnToDashboard = () => {
    setStage("dashboard");
    setReview(null);
    setError("");
    setNotice("");
    setShowResetConfirm(false);
  };

  const returnToProduct = () => {
    setStage("product");
    setReview(null);
    setError("");
  };

  const prepareDeposit = () => {
    setError("");
    const value = parseAmount(selectedProduct === "save" ? prefundAmount : amount);
    if (value === null) {
      setError("Enter an amount greater than zero, using up to two decimal places.");
      return;
    }
    if (value > walletBalance) {
      setError("Your sample wallet has only " + formatQor(walletBalance) + " QOR available.");
      return;
    }

    if (selectedProduct === "lock" &&
      lockMaturityAt === null &&
      (!Number.isInteger(lockDaysNumber) || lockDaysNumber < 1 || lockDaysNumber > 3650)) {
      setError("Choose a lock period between 1 and 3,650 days.");
      return;
    }

    if (selectedProduct === "goal" && !goalCreated &&
      (!Number.isInteger(goalDaysNumber) || goalDaysNumber < 1 || goalDaysNumber > 3650 ||
        !Number.isFinite(goalTargetNumber) || goalTargetNumber <= 0)) {
      setError("Enter a valid savings target and a deadline between 1 and 3,650 days.");
      return;
    }

    if (selectedProduct === "save" &&
      (!Number.isInteger(effectiveCycleDays) || effectiveCycleDays < 1 || effectiveCycleDays > 3650 ||
        !Number.isFinite(effectiveCycleAmount) || effectiveCycleAmount <= 0 ||
        value < effectiveCycleAmount)) {
      setError("The amount set aside must cover at least one cycle. Check the cycle amount and frequency.");
      return;
    }

    const product = productDetails[selectedProduct];
    const productBefore = getProductBalance(selectedProduct);
    const maturity = selectedProduct === "lock"
      ? (lockMaturityAt ?? demoNow + lockDaysNumber * DAY)
      : undefined;
    const target = selectedProduct === "goal"
      ? (goalCreated ? goalTarget : goalTargetNumber)
      : undefined;
    const deadline = selectedProduct === "goal"
      ? (goalCreated && goalDeadlineAt !== null ? goalDeadlineAt : demoNow + goalDaysNumber * DAY)
      : undefined;
    const cycle = selectedProduct === "save" ? effectiveCycleAmount : undefined;
    const interval = selectedProduct === "save" ? effectiveCycleDays : undefined;
    const nextRun = selectedProduct === "save"
      ? (scheduleIsActive && scheduleNextRun !== null
        ? scheduleNextRun
        : demoNow + effectiveCycleDays * DAY)
      : undefined;

    let detail = "Added to your " + product.name + " savings balance.";
    if (selectedProduct === "flex") {
      detail = "Your OwoFlex balance increased. Withdrawals are available at any time.";
    } else if (selectedProduct === "lock") {
      detail = "Your funds are locked until " + formatDate(maturity ?? null) + ". Early withdrawal is unavailable.";
    } else if (selectedProduct === "goal") {
      detail = "Your goal balance will be " + formatQor(productBefore + value) +
        " of " + formatQor(target ?? 0) + " QOR.";
    } else {
      detail = "Your schedule will hold " + formatQor(productBefore + value) +
        " QOR, moving " + formatQor(cycle ?? 0) + " QOR to OwoFlex every " +
        String(interval ?? 0) + " days.";
    }

    confirmedReview.current = null;
    setReview({
      action: "deposit",
      product: selectedProduct,
      amount: value,
      walletBefore: walletBalance,
      walletAfter: roundQor(walletBalance - value),
      productBefore,
      productAfter: roundQor(productBefore + value),
      title: "Review " + product.name + " deposit",
      detail,
      lockMaturityAt: maturity,
      goalTarget: target,
      goalDeadlineAt: deadline,
      cycleAmount: cycle,
      cycleDays: interval,
      scheduleNextRun: nextRun,
    });
    setStage("review");
  };

  const prepareWithdrawal = () => {
    setError("");
    if (selectedProduct === "save") return;
    const value = parseAmount(amount);
    if (value === null) {
      setError("Enter a withdrawal amount greater than zero, using up to two decimal places.");
      return;
    }
    const balance = getProductBalance(selectedProduct);
    if (value > balance) {
      setError("This vault has only " + formatQor(balance) + " QOR available to withdraw.");
      return;
    }
    if (selectedProduct === "lock" && !lockUnlocked) {
      setError("OwoLock withdrawals are unavailable until the maturity date.");
      return;
    }
    if (selectedProduct === "goal" && !goalUnlocked) {
      setError("OwoGoals withdrawals unlock when the target is reached or the deadline arrives.");
      return;
    }

    const product = productDetails[selectedProduct];
    confirmedReview.current = null;
    setReview({
      action: "withdraw",
      product: selectedProduct,
      amount: value,
      walletBefore: walletBalance,
      walletAfter: roundQor(walletBalance + value),
      productBefore: balance,
      productAfter: roundQor(balance - value),
      title: "Review " + product.name + " withdrawal",
      detail: formatQor(value) + " QOR will return to your sample wallet.",
    });
    setStage("review");
  };

  const prepareCancel = () => {
    setError("");
    if (!scheduleIsActive) {
      setError("There is no active OwoSave schedule to cancel.");
      return;
    }
    confirmedReview.current = null;
    setReview({
      action: "cancel",
      product: "save",
      amount: scheduleBalance,
      walletBefore: walletBalance,
      walletAfter: roundQor(walletBalance + scheduleBalance),
      productBefore: scheduleBalance,
      productAfter: 0,
      title: "Review OwoSave cancellation",
      detail: "The schedule will stop. Any unused prefunding will return to your sample wallet.",
    });
    setStage("review");
  };

  const prepareCycle = () => {
    setError("");
    if (!scheduleDue || scheduleNextRun === null) {
      setError(schedulePaused
        ? "Resume the schedule before running a cycle."
        : "Advance the demo date until the next cycle is due.");
      return;
    }
    const missed = scheduleBalance < scheduleCycleAmount;
    const nextRun = scheduleNextRun + scheduleIntervalDays * DAY;
    confirmedReview.current = null;
    setReview({
      action: "cycle",
      product: "save",
      amount: scheduleCycleAmount,
      walletBefore: walletBalance,
      walletAfter: walletBalance,
      productBefore: scheduleBalance,
      productAfter: missed ? scheduleBalance : roundQor(scheduleBalance - scheduleCycleAmount),
      title: "Review OwoSave cycle",
      detail: missed
        ? "There is not enough prefunding. This cycle will be recorded as missed and no transfer will occur."
        : formatQor(scheduleCycleAmount) + " QOR will move from OwoSave into your OwoFlex demo vault.",
      scheduleNextRun: nextRun,
      destinationBefore: flexBalance,
      destinationAfter: missed ? flexBalance : roundQor(flexBalance + scheduleCycleAmount),
      cycleMissed: missed,
    });
    setStage("review");
  };

  const confirmReview = () => {
    if (!review || confirming.current || confirmedReview.current === review) return;
    confirming.current = true;
    confirmedReview.current = review;

    const currentBalance = getProductBalance(review.product);
    const destinationChanged = review.action === "cycle" &&
      review.destinationBefore !== undefined &&
      roundQor(review.destinationBefore) !== roundQor(flexBalance);

    if (roundQor(walletBalance) !== roundQor(review.walletBefore) ||
      roundQor(currentBalance) !== roundQor(review.productBefore) ||
      destinationChanged) {
      setError("The demo balances changed before confirmation. Please review this action again.");
      confirmedReview.current = null;
      setReview(null);
      setStage("product");
      confirming.current = false;
      return;
    }

    const receiptId = "DEMO-" + String(activity.length + 1).padStart(4, "0");
    let result: DemoReceipt;

    if (review.action === "deposit") {
      setWalletBalance(review.walletAfter);
      if (review.product === "flex") {
        setFlexBalance(review.productAfter);
      } else if (review.product === "lock") {
        setLockBalance(review.productAfter);
        if (lockMaturityAt === null && review.lockMaturityAt !== undefined) {
          setLockMaturityAt(review.lockMaturityAt);
        }
      } else if (review.product === "goal") {
        setGoalBalance(review.productAfter);
        if (!goalCreated) {
          setGoalTarget(review.goalTarget ?? goalTargetNumber);
          setGoalDeadlineAt(review.goalDeadlineAt ?? demoNow + goalDaysNumber * DAY);
          setGoalCreated(true);
        }
        if (review.productAfter >= (review.goalTarget ?? goalTarget)) setGoalReached(true);
      } else {
        setScheduleBalance(review.productAfter);
        if (!scheduleIsActive) {
          setScheduleCycleAmount(review.cycleAmount ?? cycleAmountNumber);
          setScheduleIntervalDays(review.cycleDays ?? cycleDaysNumber);
          setScheduleNextRun(review.scheduleNextRun ?? demoNow + cycleDaysNumber * DAY);
          setSchedulePaused(false);
          setScheduleCancelled(false);
          setScheduleCreated(true);
          setExecutedCycles(0);
          setMissedCycles(0);
        }
      }
      result = {
        id: receiptId,
        title: review.product === "save" ? "OwoSave schedule funded" : productDetails[review.product].name + " deposit complete",
        detail: review.detail,
        amount: review.amount,
        product: review.product,
        action: review.action,
        status: "Completed in demo",
        walletBalance: review.walletAfter,
        productBalance: review.productAfter,
      };
    } else if (review.action === "withdraw") {
      setWalletBalance(review.walletAfter);
      if (review.product === "flex") setFlexBalance(review.productAfter);
      if (review.product === "lock") setLockBalance(review.productAfter);
      if (review.product === "goal") setGoalBalance(review.productAfter);
      result = {
        id: receiptId,
        title: productDetails[review.product].name + " withdrawal complete",
        detail: review.detail,
        amount: review.amount,
        product: review.product,
        action: review.action,
        status: "Completed in demo",
        walletBalance: review.walletAfter,
        productBalance: review.productAfter,
      };
    } else if (review.action === "cancel") {
      setWalletBalance(review.walletAfter);
      setScheduleBalance(0);
      setScheduleCancelled(true);
      setSchedulePaused(false);
      result = {
        id: receiptId,
        title: "OwoSave schedule cancelled",
        detail: formatQor(review.amount) + " QOR of unused prefunding returned to your sample wallet.",
        amount: review.amount,
        product: "save",
        action: review.action,
        status: "Completed in demo",
        walletBalance: review.walletAfter,
        productBalance: 0,
      };
    } else {
      setScheduleNextRun(review.scheduleNextRun ?? scheduleNextRun);
      if (review.cycleMissed) {
        setMissedCycles((current) => current + 1);
        result = {
          id: receiptId,
          title: "OwoSave cycle missed",
          detail: review.detail,
          amount: review.amount,
          product: "save",
          action: "cycle",
          status: "Missed in demo",
          walletBalance: walletBalance,
          productBalance: scheduleBalance,
          destinationBalance: flexBalance,
        };
      } else {
        setScheduleBalance(review.productAfter);
        setFlexBalance(review.destinationAfter ?? flexBalance);
        setExecutedCycles((current) => current + 1);
        result = {
          id: receiptId,
          title: "OwoSave transfer complete",
          detail: review.detail,
          amount: review.amount,
          product: "save",
          action: "cycle",
          status: "Completed in demo",
          walletBalance: walletBalance,
          productBalance: review.productAfter,
          destinationBalance: review.destinationAfter,
        };
      }
    }

    recordActivity(result.title, result.detail, result.amount);
    setReceipt(result);
    setReview(null);
    setStage("success");
    setError("");
    setNotice("");
    confirming.current = false;
  };

  const advanceTime = (days: number, reason: string, targetTime?: number) => {
    const nextTime = targetTime ?? demoNow + days * DAY;
    setDemoNow(nextTime);
    recordActivity("Demo date advanced", reason, undefined, nextTime);
    setNotice(reason);
    setError("");
  };

  const toggleSchedule = () => {
    const nextPaused = !schedulePaused;
    setSchedulePaused(nextPaused);
    const message = nextPaused
      ? "OwoSave is paused. No cycle will run until you resume it."
      : "OwoSave is active again. Due cycles can now run.";
    recordActivity(nextPaused ? "OwoSave paused" : "OwoSave resumed", message);
    setNotice(message);
    setError("");
  };

  const resetDemo = () => {
    setStarted(false);
    setStage("dashboard");
    setSelectedProduct("flex");
    setActionMode("deposit");
    setWalletBalance(STARTING_BALANCE);
    setDemoNow(Date.now());
    setAmount("25");
    setLockDays("30");
    setGoalTargetInput("100");
    setGoalDays("60");
    setPrefundAmount("60");
    setCycleAmount("10");
    setCycleDays("7");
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
    setShowAllActivity(false);
    setReview(null);
    setReceipt(null);
    setError("");
    setNotice("");
    setShowResetConfirm(false);
  };

  const productInfo = productDetails[selectedProduct];
  const selectedStatus = getProductStatus(selectedProduct);
  const selectedBalance = currentProductBalance;
  const withdrawAvailable = selectedProduct === "flex"
    ? flexBalance > 0
    : selectedProduct === "lock"
      ? lockBalance > 0 && lockUnlocked
      : selectedProduct === "goal"
        ? goalBalance > 0 && goalUnlocked
        : false;

  const flowSteps = (active: "setup" | "review" | "complete") => (
    <ol className="demo-flow-steps" aria-label="Demo action progress">
      <li className={active === "setup" ? "active" : "done"} aria-current={active === "setup" ? "step" : undefined}>
        <span>{active === "setup" ? "1" : <Icon name="check" size={13} />}</span> Set up
      </li>
      <li className={active === "review" ? "active" : active === "complete" ? "done" : ""} aria-current={active === "review" ? "step" : undefined}>
        <span>{active === "complete" ? <Icon name="check" size={13} /> : "2"}</span> Review
      </li>
      <li className={active === "complete" ? "active" : ""} aria-current={active === "complete" ? "step" : undefined}>
        <span>3</span> Done
      </li>
    </ol>
  );

  return (
    <section className="demo-experience demo-workspace" aria-labelledby="demo-title">
      {!started && (
        <div className="demo-welcome-screen">
          <div className="demo-welcome-copy">
            <span className="demo-overline">INTERACTIVE WALKTHROUGH</span>
            <h1 id="demo-title">Explore OwoVest</h1>
            <p>Try four ways to save using a sample wallet. Choose a product, make a decision and see what changes.</p>
          </div>

          <section className="demo-start-card" aria-label="Start sample wallet">
            <div className="demo-start-card-top">
              <span className="demo-wallet-icon"><Icon name="wallet" size={23} /></span>
              <div>
                <strong>Sample wallet</strong>
                <p>No sign-in or wallet connection needed.</p>
              </div>
            </div>
            <div className="demo-start-balance">
              <span>Starting balance</span>
              <strong>250 <small>QOR</small></strong>
            </div>
            <button className="button button-primary demo-start-button" type="button" onClick={startDemo}>
              Start with 250 QOR <Icon name="arrow-right" size={17} className="inline-icon" />
            </button>
          </section>

          <p className="demo-safety-note">
            <Icon name="info" size={16} />
            Fictional QOR only. All actions stay in this browser session; no wallet or blockchain transaction is involved.
          </p>
        </div>
      )}

      {started && stage === "dashboard" && (
        <div className="demo-dashboard-view">
          <div className="demo-dashboard-heading">
            <div>
              <h1 id="demo-title">Your demo wallet</h1>
              <p>Choose a savings product to see how it works.</p>
            </div>
            <button className="button button-quiet demo-reset-button" type="button" onClick={() => setShowResetConfirm(true)}>
              Reset demo
            </button>
          </div>

          {showResetConfirm && (
            <div className="demo-reset-confirm" role="group" aria-label="Confirm demo reset">
              <div>
                <strong>Reset this sample?</strong>
                <p>Your demo balances and activity will return to the starting state.</p>
              </div>
              <div>
                <button className="button button-quiet" type="button" onClick={() => setShowResetConfirm(false)}>Keep demo</button>
                <button className="button button-danger" type="button" onClick={resetDemo}>Reset sample</button>
              </div>
            </div>
          )}

          <section className="demo-wallet-overview" aria-label="Sample wallet balances">
            <div className="demo-wallet-primary">
              <div className="demo-wallet-primary-top">
                <span>Available balance</span>
                <span className="demo-sample-chip">Sample wallet</span>
              </div>
              <strong>{formatQor(walletBalance)} <small>QOR</small></strong>
              <p>Fictional funds · no wallet connection</p>
            </div>
            <div className="demo-wallet-secondary">
              <div>
                <span>In savings products</span>
                <strong>{formatQor(totalSavings)} QOR</strong>
              </div>
              <div>
                <span>Demo date</span>
                <strong>{formatDate(demoNow)}</strong>
              </div>
            </div>
          </section>

          <div className="demo-section-heading">
            <div>
              <h2>Your savings products</h2>
              <p>Open one product to manage its own actions and rules.</p>
            </div>
            <span>4 products</span>
          </div>

          <div className="demo-product-grid">
            {productOrder.map((key) => {
              const product = productDetails[key];
              const balance = getProductBalance(key);
              const status = getProductStatus(key);
              return (
                <button
                  className={"demo-product-card demo-product-" + key}
                  type="button"
                  key={key}
                  onClick={() => openProduct(key)}
                  aria-label={product.name + ". " + formatQor(balance) + " QOR. " + status + ". Open product."}
                >
                  <span className={"demo-product-icon demo-icon-" + key}>
                    <Icon name={product.icon} size={20} />
                  </span>
                  <span className={"demo-product-status demo-status-" + key}>{status}</span>
                  <span className="demo-product-card-copy">
                    <strong>{product.name}</strong>
                    <small>{getProductSummary(key)}</small>
                  </span>
                  <span className="demo-product-card-balance">
                    <strong>{formatQor(balance)}</strong>
                    <small>{key === "save" ? "QOR prefunded" : "QOR saved"}</small>
                  </span>
                  <span className="demo-product-card-action">
                    Open {product.name} <Icon name="arrow-right" size={15} />
                  </span>
                </button>
              );
            })}
          </div>

          <section className="demo-activity-preview" aria-labelledby="demo-activity-title">
            <div className="demo-section-heading demo-activity-title-row">
              <div>
                <h2 id="demo-activity-title">Recent activity</h2>
                <p>Every simulated action is recorded here.</p>
              </div>
              <span>{activity.length} event{activity.length === 1 ? "" : "s"}</span>
            </div>
            {activity.length === 0 ? (
              <p className="demo-empty-activity">Your demo actions will appear here.</p>
            ) : (
              <div className="demo-activity-list">
                {activity.slice(0, showAllActivity ? activity.length : 3).map((item) => (
                  <div className="demo-activity-item" key={item.id}>
                    <span className="demo-activity-mark"><Icon name="check" size={14} /></span>
                    <div>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                      <time>{formatDateTime(item.at)}</time>
                    </div>
                    <span className="demo-activity-amount">
                      {item.amount !== undefined ? formatQor(item.amount) + " QOR" : "DEMO"}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {activity.length > 3 && (
              <button className="demo-show-activity" type="button" onClick={() => setShowAllActivity((value) => !value)}>
                {showAllActivity ? "Show recent only" : "Show all activity"}
              </button>
            )}
          </section>

          <p className="demo-safety-note">
            <Icon name="info" size={16} />
            This is a local simulation. Resetting the demo clears its sample balances and activity.
          </p>
        </div>
      )}

      {started && stage === "product" && (
        <div className="demo-product-view">
          {flowSteps("setup")}
          <button className="demo-back-button" type="button" onClick={returnToDashboard}>
            <Icon name="arrow-left" size={16} /> All products
          </button>

          <div className="demo-product-heading">
            <div className="demo-product-heading-main">
              <span className={"demo-product-icon demo-icon-" + selectedProduct}>
                <Icon name={productInfo.icon} size={22} />
              </span>
              <div>
                <h1 id="demo-title">{productInfo.name}</h1>
                <p>{productInfo.description}</p>
              </div>
            </div>
            <span className={"demo-product-status demo-status-" + selectedProduct}>{selectedStatus}</span>
          </div>

          <section className="demo-product-balance" aria-label={productInfo.name + " balance"}>
            <div>
              <span>{selectedProduct === "save" ? "Prefunded balance" : "Current balance"}</span>
              <strong>{formatQor(selectedBalance)} <small>QOR</small></strong>
            </div>
            {selectedProduct === "flex" && <p>Withdraw any time.</p>}
            {selectedProduct === "lock" && (
              <p>{lockBalance > 0 ? "Maturity date · " + formatDate(lockMaturityAt) : "Your lock begins when you make the first deposit."}</p>
            )}
            {selectedProduct === "goal" && (
              <p>{goalCreated ? "Target · " + formatQor(goalTarget) + " QOR" : "Choose a target and a deadline when you begin."}</p>
            )}
            {selectedProduct === "save" && (
              <p>{scheduleIsActive ? formatQor(scheduleCycleAmount) + " QOR every " + scheduleIntervalDays + " days" : "Funds stay in the schedule until a cycle is due."}</p>
            )}
          </section>

          {notice && <p className="demo-inline-notice" role="status">{notice}</p>}
          {error && <p className="demo-inline-error" role="alert">{error}</p>}

          {selectedProduct === "flex" && (
            <section className="demo-action-panel">
              <div className="demo-action-heading">
                <h2>What would you like to do?</h2>
                <p>Add funds to your flexible balance or withdraw money back to your sample wallet.</p>
              </div>
              <div className="demo-action-switch" role="group" aria-label="OwoFlex action">
                <button type="button" aria-pressed={actionMode === "deposit"} className={actionMode === "deposit" ? "active" : ""} onClick={() => { setActionMode("deposit"); setError(""); }}>Add funds</button>
                <button type="button" aria-pressed={actionMode === "withdraw"} className={actionMode === "withdraw" ? "active" : ""} disabled={flexBalance <= 0} onClick={() => { setActionMode("withdraw"); setError(""); }}>Withdraw</button>
              </div>
              <label className="field-label demo-field">
                {actionMode === "deposit" ? "Amount to add (QOR)" : "Amount to withdraw (QOR)"}
                <input
                  aria-label={actionMode === "deposit" ? "Amount to add" : "Amount to withdraw"}
                  type="number" min="0.01" step="0.01" inputMode="decimal"
                  value={amount}
                  onChange={(event) => { setAmount(event.target.value); setError(""); }}
                />
              </label>
              <div className="demo-available-line">
                <span>{actionMode === "deposit" ? "Available in wallet" : "Available in OwoFlex"}</span>
                <strong>{formatQor(actionMode === "deposit" ? walletBalance : flexBalance)} QOR</strong>
              </div>
              <button className="button button-primary demo-primary-action" type="button" onClick={actionMode === "deposit" ? prepareDeposit : prepareWithdrawal}>
                Review {actionMode === "deposit" ? "deposit" : "withdrawal"} <Icon name="arrow-right" size={16} />
              </button>
            </section>
          )}

          {selectedProduct === "lock" && (
            <>
              {lockBalance > 0 && (
                <section className="demo-product-facts">
                  <div><span>Maturity date</span><strong>{formatDate(lockMaturityAt)}</strong></div>
                  <div><span>Withdrawal status</span><strong>{lockUnlocked ? "Available" : "Locked until maturity"}</strong></div>
                </section>
              )}
              {lockBalance > 0 && !lockUnlocked && (
                <div className="demo-rule-callout">
                  <div>
                    <strong>Your funds are locked</strong>
                    <p>Withdrawals become available on {formatDate(lockMaturityAt)}. Additional deposits do not extend this date.</p>
                  </div>
                  <button className="button button-secondary" type="button" onClick={() => advanceTime(0, "The demo date was moved to the OwoLock maturity date.", lockMaturityAt ?? undefined)}>
                    Simulate maturity
                  </button>
                </div>
              )}
              <section className="demo-action-panel">
                <div className="demo-action-heading">
                  <h2>{lockBalance > 0 ? "Manage your OwoLock" : "Start your first lock"}</h2>
                  <p>{lockBalance > 0 ? "Add to this lock or withdraw after maturity." : "Choose an amount and how long you want to lock it."}</p>
                </div>
                <div className="demo-action-switch" role="group" aria-label="OwoLock action">
                  <button type="button" aria-pressed={actionMode === "deposit"} className={actionMode === "deposit" ? "active" : ""} onClick={() => { setActionMode("deposit"); setError(""); }}>Add funds</button>
                  <button type="button" aria-pressed={actionMode === "withdraw"} className={actionMode === "withdraw" ? "active" : ""} disabled={!withdrawAvailable} onClick={() => { setActionMode("withdraw"); setError(""); }}>Withdraw</button>
                </div>
                {actionMode === "deposit" ? (
                  <>
                    <label className="field-label demo-field">Amount to add (QOR)
                      <input aria-label="Amount to add" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
                    </label>
                    {lockMaturityAt === null && (
                      <label className="field-label demo-field">Lock duration (days)
                        <input aria-label="Lock duration" type="number" min="1" max="3650" step="1" value={lockDays} onChange={(event) => { setLockDays(event.target.value); setError(""); }} />
                      </label>
                    )}
                    {lockMaturityAt !== null && <p className="demo-field-help">This lock keeps its original maturity date. Adding funds will not extend the term.</p>}
                    <div className="demo-available-line"><span>Available in wallet</span><strong>{formatQor(walletBalance)} QOR</strong></div>
                    <button className="button button-primary demo-primary-action" type="button" onClick={prepareDeposit}>Review deposit <Icon name="arrow-right" size={16} /></button>
                  </>
                ) : (
                  <>
                    <label className="field-label demo-field">Amount to withdraw (QOR)
                      <input aria-label="Amount to withdraw" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
                    </label>
                    <div className="demo-available-line"><span>Available in OwoLock</span><strong>{formatQor(lockBalance)} QOR</strong></div>
                    <button className="button button-primary demo-primary-action" type="button" onClick={prepareWithdrawal}>Review withdrawal <Icon name="arrow-right" size={16} /></button>
                  </>
                )}
              </section>
            </>
          )}

          {selectedProduct === "goal" && (
            <>
              {goalCreated && (
                <section className="demo-goal-progress">
                  <div className="demo-goal-progress-top">
                    <div><span>Goal progress</span><strong>{formatQor(goalBalance)} / {formatQor(goalTarget)} QOR</strong></div>
                    <b>{goalProgress.toFixed(0)}%</b>
                  </div>
                  <div className="demo-goal-track" role="progressbar" aria-label="OwoGoals progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goalProgress)}>
                    <span style={{ width: goalProgress + "%" }} />
                  </div>
                  <div className="demo-product-facts">
                    <div><span>Target</span><strong>{formatQor(goalTarget)} QOR</strong></div>
                    <div><span>Deadline</span><strong>{formatDate(goalDeadlineAt)}</strong></div>
                  </div>
                </section>
              )}
              {goalCreated && !goalUnlocked && (
                <div className="demo-rule-callout">
                  <div>
                    <strong>Your goal is still in progress</strong>
                    <p>Withdrawals unlock when the target is reached or on {formatDate(goalDeadlineAt)}.</p>
                  </div>
                  <button className="button button-secondary" type="button" onClick={() => advanceTime(0, "The demo date was moved to the OwoGoals deadline.", goalDeadlineAt ?? undefined)}>
                    Simulate deadline
                  </button>
                </div>
              )}
              <section className="demo-action-panel">
                <div className="demo-action-heading">
                  <h2>{goalCreated ? "Add to your goal" : "Create your savings goal"}</h2>
                  <p>{goalCreated ? "Your target and deadline stay the same as you make more contributions." : "Set the amount you want to reach and the date your goal should unlock."}</p>
                </div>
                <div className="demo-action-switch" role="group" aria-label="OwoGoals action">
                  <button type="button" aria-pressed={actionMode === "deposit"} className={actionMode === "deposit" ? "active" : ""} onClick={() => { setActionMode("deposit"); setError(""); }}>Contribute</button>
                  <button type="button" aria-pressed={actionMode === "withdraw"} className={actionMode === "withdraw" ? "active" : ""} disabled={!withdrawAvailable} onClick={() => { setActionMode("withdraw"); setError(""); }}>Withdraw</button>
                </div>
                {actionMode === "deposit" ? (
                  <>
                    <label className="field-label demo-field">Contribution amount (QOR)
                      <input aria-label="Contribution amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
                    </label>
                    {!goalCreated && (
                      <div className="demo-form-grid">
                        <label className="field-label demo-field">Savings target (QOR)
                          <input aria-label="Savings target" type="number" min="0.01" step="0.01" value={goalTargetInput} onChange={(event) => { setGoalTargetInput(event.target.value); setError(""); }} />
                        </label>
                        <label className="field-label demo-field">Goal deadline (days)
                          <input aria-label="Goal deadline" type="number" min="1" max="3650" step="1" value={goalDays} onChange={(event) => { setGoalDays(event.target.value); setError(""); }} />
                        </label>
                      </div>
                    )}
                    <div className="demo-available-line"><span>Available in wallet</span><strong>{formatQor(walletBalance)} QOR</strong></div>
                    <button className="button button-primary demo-primary-action" type="button" onClick={prepareDeposit}>Review contribution <Icon name="arrow-right" size={16} /></button>
                  </>
                ) : (
                  <>
                    <label className="field-label demo-field">Amount to withdraw (QOR)
                      <input aria-label="Amount to withdraw" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
                    </label>
                    <div className="demo-available-line"><span>Available in OwoGoals</span><strong>{formatQor(goalBalance)} QOR</strong></div>
                    <button className="button button-primary demo-primary-action" type="button" onClick={prepareWithdrawal}>Review withdrawal <Icon name="arrow-right" size={16} /></button>
                  </>
                )}
              </section>
            </>
          )}

          {selectedProduct === "save" && (
            <>
              {scheduleIsActive && (
                <section className="demo-schedule-overview">
                  <div className="demo-schedule-heading">
                    <div>
                      <span>Schedule status</span>
                      <strong>{getProductStatus("save")}</strong>
                    </div>
                    <span className={"demo-product-status demo-status-save" + (schedulePaused ? " paused" : "")}>{getProductStatus("save")}</span>
                  </div>
                  <div className="demo-product-facts">
                    <div><span>Amount per cycle</span><strong>{formatQor(scheduleCycleAmount)} QOR</strong></div>
                    <div><span>Frequency</span><strong>Every {scheduleIntervalDays} days</strong></div>
                    <div><span>Next cycle</span><strong>{formatDate(scheduleNextRun)}</strong></div>
                    <div><span>Completed / missed</span><strong>{executedCycles} / {missedCycles}</strong></div>
                  </div>
                  <div className="demo-schedule-actions">
                    <button className="button button-secondary" type="button" onClick={toggleSchedule}>{schedulePaused ? "Resume schedule" : "Pause schedule"}</button>
                    <button className="button button-quiet" type="button" disabled={schedulePaused} onClick={() => advanceTime(scheduleIntervalDays, "The demo date advanced by " + scheduleIntervalDays + " days.")}>
                      Advance {scheduleIntervalDays} days
                    </button>
                    <button className="button button-primary" type="button" disabled={!scheduleDue} onClick={prepareCycle}>Run due cycle</button>
                    <button className="button button-danger" type="button" onClick={prepareCancel}>Cancel &amp; refund</button>
                  </div>
                  <p className="demo-field-help">
                    {schedulePaused
                      ? "The schedule is paused. Resume it before advancing or running a cycle."
                      : scheduleDue
                        ? "A cycle is due. Review it before moving funds to OwoFlex."
                        : "Advance the demo date to make the next cycle due. Cycles are not run automatically."}
                  </p>
                </section>
              )}

              <section className="demo-action-panel">
                <div className="demo-action-heading">
                  <h2>{scheduleIsActive ? "Add funds to this schedule" : "Create a recurring schedule"}</h2>
                  <p>{scheduleIsActive
                    ? "Add more prefunding without changing the schedule terms."
                    : "Choose how much to set aside, the amount moved each cycle and how often it happens."}</p>
                </div>
                <label className="field-label demo-field">Amount to set aside (QOR)
                  <input aria-label="Amount to set aside" type="number" min="0.01" step="0.01" inputMode="decimal" value={prefundAmount} onChange={(event) => { setPrefundAmount(event.target.value); setError(""); }} />
                </label>
                {!scheduleIsActive && (
                  <div className="demo-form-grid">
                    <label className="field-label demo-field">Amount per cycle (QOR)
                      <input aria-label="Amount per cycle" type="number" min="0.01" step="0.01" inputMode="decimal" value={cycleAmount} onChange={(event) => { setCycleAmount(event.target.value); setError(""); }} />
                    </label>
                    <label className="field-label demo-field">Transfer frequency (days)
                      <input aria-label="Transfer frequency" type="number" min="1" max="3650" step="1" value={cycleDays} onChange={(event) => { setCycleDays(event.target.value); setError(""); }} />
                    </label>
                  </div>
                )}
                {scheduleIsActive && <p className="demo-field-help">Existing terms: {formatQor(scheduleCycleAmount)} QOR every {scheduleIntervalDays} days, sent to your OwoFlex demo balance.</p>}
                <div className="demo-available-line"><span>Available in wallet</span><strong>{formatQor(walletBalance)} QOR</strong></div>
                <button className="button button-primary demo-primary-action" type="button" onClick={prepareDeposit}>
                  Review {scheduleIsActive ? "funding" : "schedule"} <Icon name="arrow-right" size={16} />
                </button>
              </section>
            </>
          )}
        </div>
      )}

      {started && stage === "review" && review && (
        <div className="demo-review-view">
          {flowSteps("review")}
          <button className="demo-back-button" type="button" onClick={returnToProduct}>
            <Icon name="arrow-left" size={16} /> Back to {productDetails[review.product].name}
          </button>
          <div className="demo-review-heading">
            <h1 id="demo-title">{review.title}</h1>
            <p>Check the amounts and destination before confirming this simulated action.</p>
          </div>

          <section className="demo-review-highlight">
            <span>{review.action === "withdraw" ? "Withdrawal amount" : review.action === "cancel" ? "Refund to wallet" : review.action === "cycle" ? "Scheduled cycle amount" : "Amount to save"}</span>
            <strong>{formatQor(review.amount)} <small>QOR</small></strong>
          </section>

          <section className="demo-review-details" aria-label="Action details">
            <div><span>Product</span><strong>{productDetails[review.product].name}</strong></div>
            <div><span>Wallet balance before</span><strong>{formatQor(review.walletBefore)} QOR</strong></div>
            <div><span>Wallet balance after</span><strong>{formatQor(review.walletAfter)} QOR</strong></div>
            <div><span>{review.product === "save" ? "Prefunded balance before" : "Product balance before"}</span><strong>{formatQor(review.productBefore)} QOR</strong></div>
            <div><span>{review.product === "save" ? "Prefunded balance after" : "Product balance after"}</span><strong>{formatQor(review.productAfter)} QOR</strong></div>
            {review.lockMaturityAt !== undefined && <div><span>Maturity date</span><strong>{formatDate(review.lockMaturityAt)}</strong></div>}
            {review.goalTarget !== undefined && <div><span>Goal target</span><strong>{formatQor(review.goalTarget)} QOR</strong></div>}
            {review.goalDeadlineAt !== undefined && <div><span>Goal deadline</span><strong>{formatDate(review.goalDeadlineAt)}</strong></div>}
            {review.cycleAmount !== undefined && <div><span>Amount per cycle</span><strong>{formatQor(review.cycleAmount)} QOR</strong></div>}
            {review.cycleDays !== undefined && <div><span>Frequency</span><strong>Every {review.cycleDays} days</strong></div>}
            {review.scheduleNextRun !== undefined && <div><span>Next cycle</span><strong>{formatDate(review.scheduleNextRun)}</strong></div>}
            {review.destinationBefore !== undefined && <div><span>OwoFlex balance before</span><strong>{formatQor(review.destinationBefore)} QOR</strong></div>}
            {review.destinationAfter !== undefined && <div><span>OwoFlex balance after</span><strong>{formatQor(review.destinationAfter)} QOR</strong></div>}
            <div><span>Environment</span><strong>Local simulation only</strong></div>
          </section>

          <p className="demo-review-explanation">{review.detail}</p>
          {error && <p className="demo-inline-error" role="alert">{error}</p>}
          <div className="demo-review-actions">
            <button className="button button-quiet" type="button" onClick={returnToProduct}>Back to edit</button>
            <button className="button button-primary" type="button" disabled={confirming.current} onClick={confirmReview}>
              Confirm demo action <Icon name="check" size={16} />
            </button>
          </div>
        </div>
      )}

      {started && stage === "success" && receipt && (
        <div className="demo-success-view">
          {flowSteps("complete")}
          <div className="demo-success-mark"><Icon name="check-circle" size={34} /></div>
          <span className="demo-success-status">{receipt.status}</span>
          <h1 id="demo-title">{receipt.title}</h1>
          <p>{receipt.detail}</p>

          <section className="demo-result-balances" aria-label="Updated demo balances">
            <div><span>Available in wallet</span><strong>{formatQor(receipt.walletBalance)} QOR</strong></div>
            <div>
              <span>{receipt.product === "save" ? "OwoSave prefunding" : productDetails[receipt.product].name + " balance"}</span>
              <strong>{formatQor(receipt.productBalance)} QOR</strong>
            </div>
            {receipt.destinationBalance !== undefined && (
              <div><span>OwoFlex balance after cycle</span><strong>{formatQor(receipt.destinationBalance)} QOR</strong></div>
            )}
          </section>

          <div className="demo-receipt-line"><span>Demo receipt</span><strong>{receipt.id}</strong></div>
          <div className="demo-success-actions">
            <button className="button button-primary" type="button" onClick={() => { setStage("product"); setError(""); setNotice(""); }}>
              Return to {productDetails[receipt.product].name} <Icon name="arrow-right" size={16} />
            </button>
            <button className="button button-quiet" type="button" onClick={returnToDashboard}>All products</button>
          </div>
        </div>
      )}
    </section>
  );
}
