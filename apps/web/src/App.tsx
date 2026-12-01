import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  QORECHAIN_REST_ENDPOINTS,
  classifyEvmWindowRejection,
  qorechainTestnet,
  evmWindowStatus,
  type EvmWindowRejection,
} from "@qorechain/evm";
import { envelopeToText, envelopeFromText, generateSealKeys, open, recipientOf, seal } from "@qorechain/qoreseal";
import { useQuery } from "@tanstack/react-query";
import { formatEther, parseEther } from "viem";
import {
  useAccount,
  useBalance,
  useBlockNumber,
  useReadContract,
  useSendTransaction,
  useWaitForTransactionReceipt,
  useDeployContract,
  useWriteContract,
} from "wagmi";
import { useState } from "react";
import { DEPLOYED, DIANA_CHAIN_ID, DIANA_CHAIN_NAME, EXPLORER, FAUCET, REGISTERED_QOR1, explorerAddress, explorerTx } from "./config";
import flexAbi from "./abi/OwoFlex.json";
import lockAbi from "./abi/OwoLock.json";
import goalAbi from "./abi/OwoGoal.json";
import saveAbi from "./abi/OwoSave.json";

const REMEDY: Record<EvmWindowRejection, string> = {
  "no-pqc-key": "This account has no registered ML-DSA-87 key. Register one on the native lane first (QoreX does this on your first native transaction).",
  "no-window": "No EVM authorisation window is open. Open one on the native lane in QoreX, then retry.",
  exhausted: "The window has run out of blocks, transactions or value. Open a new one.",
  invalid: "The chain refused the window parameters.",
};

const REST_PROXY: Record<number, string | undefined> = Object.fromEntries(
  Object.keys(QORECHAIN_REST_ENDPOINTS).map((id) => [
    Number(id),
    Number(id) === qorechainTestnet.id ? "/lcd-testnet" : "/lcd-mainnet",
  ]),
);

function WindowStatus({ address, chainId }: { address: `0x${string}`; chainId: number }) {
  const rest = REST_PROXY[chainId];
  const { data, error, isLoading } = useQuery({
    queryKey: ["evm-window", chainId, address],
    queryFn: () => evmWindowStatus({ rest: rest!, address }),
    enabled: rest !== undefined,
    refetchInterval: 10_000,
  });
  if (!rest) return <p>Unknown network.</p>;
  if (isLoading) return <p>Reading the EVM window…</p>;
  if (error) return <p>Could not read the window: {error.message}</p>;
  if (!data?.found) return <p><b>EVM window:</b> none. EVM transactions from this account are refused until a window is opened on the native lane.</p>;
  return (
    <p>
      <b>EVM window:</b> {data.live ? "live" : "not usable"} ({data.remainingBlocks.toString()} blocks,{" "}
      {data.remainingTxs.toString()} transactions, {data.remainingValue.toString()} uqor left)
    </p>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: "1rem", margin: "1rem 0" }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {children}
    </section>
  );
}

function TxStatus({ hash, error }: { hash?: `0x${string}`; error?: Error | null }) {
  const { isSuccess } = useWaitForTransactionReceipt({ hash });
  if (error) return <p style={{ color: "#a00" }}>Refused / failed: {error.message.slice(0, 300)}</p>;
  if (!hash) return null;
  return (
    <p>
      Tx: <a href={explorerTx(hash)} target="_blank" rel="noreferrer">{hash.slice(0, 18)}…</a>{" "}
      {isSuccess ? "— confirmed on Diana testnet." : "— submitted, waiting for confirmation…"}
    </p>
  );
}

function DeployPanel({ owner }: { owner: `0x${string}` }) {
  const [lockDays2, setLockDays2] = useState("30");
  const [goalDays, setGoalDays] = useState("60");
  const [saveDest, setSaveDest] = useState("");
  const deploy = useDeployContract();
  const receipt = useWaitForTransactionReceipt({ hash: deploy.data });
  const now = Math.floor(Date.now() / 1000);
  return (
    <Section title="Deploy your own vaults (from QoreX)">
      <p>Each deploy is an EVM transaction from your connected wallet, admitted through your bounded EVM window. You are the owner of every vault you deploy. Gas is paid in test QOR.</p>
      <button type="button" disabled={deploy.isPending} onClick={() => deploy.deployContract({ abi: flexAbi.abi, bytecode: flexAbi.bytecode as `0x${string}`, args: [owner] })}>Deploy OwoFlex</button>{" "}
      <button type="button" disabled={deploy.isPending} onClick={() => deploy.deployContract({ abi: lockAbi.abi, bytecode: lockAbi.bytecode as `0x${string}`, args: [owner, BigInt(now + Number(lockDays2) * 86400), "Rent"] })}>Deploy OwoLock</button>{" "}
      <label>lock days: <input value={lockDays2} onChange={(e) => setLockDays2(e.target.value)} style={{ width: 50 }} /></label><br /><br />
      <button type="button" disabled={deploy.isPending} onClick={() => deploy.deployContract({ abi: goalAbi.abi, bytecode: goalAbi.bytecode as `0x${string}`, args: [owner, parseEther("10"), BigInt(now + Number(goalDays) * 86400), "New laptop"] })}>Deploy OwoGoal (10 QOR target)</button>{" "}
      <label>goal days: <input value={goalDays} onChange={(e) => setGoalDays(e.target.value)} style={{ width: 50 }} /></label><br /><br />
      <label>Save destination (Flex address): <input value={saveDest} onChange={(e) => setSaveDest(e.target.value)} placeholder="0x…" style={{ width: "60%" }} /></label>{" "}
      <button type="button" disabled={!saveDest || deploy.isPending} onClick={() => deploy.deployContract({ abi: saveAbi.abi, bytecode: saveAbi.bytecode as `0x${string}`, args: [owner, saveDest as `0x${string}`, parseEther("1"), BigInt(7 * 86400), BigInt(now + 7 * 86400), 0n] })}>Deploy OwoSave (1 QOR / week)</button>
      <TxStatus hash={deploy.data} error={deploy.error} />
      {receipt.data?.contractAddress && <p>Deployed at: <a href={explorerAddress(receipt.data.contractAddress)} target="_blank" rel="noreferrer">{receipt.data.contractAddress}</a> — paste it into the matching section above.</p>}
    </Section>
  );
}

export function App() {
  const { address, chainId, isConnected } = useAccount();
  const { data: balance } = useBalance({ address });
  const { data: block } = useBlockNumber({ watch: true });
  const send = useSendTransaction();
  const rejection = send.error ? classifyEvmWindowRejection(send.error) : undefined;

  const [flexAddr, setFlexAddr] = useState<string>(DEPLOYED.OwoFlex);
  const [lockAddr, setLockAddr] = useState<string>(DEPLOYED.OwoLock);
  const [goalAddr, setGoalAddr] = useState<string>(DEPLOYED.OwoGoal);
  const [saveAddr, setSaveAddr] = useState<string>(DEPLOYED.OwoSave);
  const [amount, setAmount] = useState("1");
  const [lockName, setLockName] = useState("Rent");
  const [lockDays, setLockDays] = useState("30");
  const [goalTitle, setGoalTitle] = useState("New laptop");
  const [goalTarget, setGoalTarget] = useState("10");
  const [note, setNote] = useState("My goal: save 10 test QOR for a new laptop by January.");
  const [envelope, setEnvelope] = useState("");
  const [decrypted, setDecrypted] = useState("");
  const [sealError, setSealError] = useState("");
  const [demoKeys] = useState(() => generateSealKeys());

  const write = useWriteContract();
  const flexBal = useReadContract({
    address: flexAddr as `0x${string}` | undefined,
    abi: flexAbi.abi,
    functionName: "principal",
    query: { enabled: !!flexAddr && isConnected },
  });
  const goalProg = useReadContract({
    address: goalAddr as `0x${string}` | undefined,
    abi: goalAbi.abi,
    functionName: "progressBps",
    query: { enabled: !!goalAddr && isConnected },
  });

  const doSeal = () => {
    try {
      setSealError("");
      const env = seal({
        chainId: DIANA_CHAIN_NAME,
        purpose: "owovest-goal-note",
        recipients: [recipientOf(demoKeys)],
        plaintext: new TextEncoder().encode(note),
      });
      setEnvelope(envelopeToText(env));
      setDecrypted("");
    } catch (e) {
      setSealError(e instanceof Error ? e.message : String(e));
    }
  };
  const doOpen = () => {
    try {
      setSealError("");
      const plain = open({
        chainId: DIANA_CHAIN_NAME,
        purpose: "owovest-goal-note",
        envelope: envelopeFromText(envelope),
        keys: demoKeys,
      });
      setDecrypted(new TextDecoder().decode(plain));
    } catch (e) {
      setSealError(e instanceof Error ? e.message : String(e));
    }
  };

  const wrongChain = isConnected && chainId !== DIANA_CHAIN_ID;

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 780, margin: "2rem auto", padding: "0 1rem", lineHeight: 1.5 }}>
      <header>
        <h1 style={{ marginBottom: 0 }}>OwoVest</h1>
        <p style={{ marginTop: 4 }}><b>Save with purpose. Stay in control.</b> — Built on QoreChain.</p>
        <p>No signup. No password. Your QoreX wallet is your identity. Testnet only: test QOR has no monetary value and is never Naira or USD.</p>
        <ConnectButton />
        {wrongChain && <p style={{ color: "#a00" }}><b>Wrong network:</b> please switch to QoreChain Diana testnet (EVM chain ID 9800).</p>}
        <p>Latest Diana block: {block?.toString() ?? "…"} · Explorer: <a href={EXPLORER} target="_blank" rel="noreferrer">{EXPLORER}</a> · Faucet: <a href={FAUCET} target="_blank" rel="noreferrer">100 test QOR / 24h</a></p>
      </header>

      <Section title="Explore OwoVest — no wallet needed">
        <ul>
          <li><b>OwoFlex</b> — liquid balance. Deposit test QOR, withdraw any time.</li>
          <li><b>OwoLock</b> — fixed-term vault. Early withdrawal is rejected by the contract; after maturity you can withdraw.</li>
          <li><b>OwoGoals</b> — target vault. Set a target and deadline, watch progress, withdraw when the target is reached or the deadline passes.</li>
          <li><b>OwoSave</b> — recurring savings. Prefund once, a keeper moves a fixed amount each cycle when due — once per cycle, never twice, and a pause blocks the next cycle.</li>
          <li><b>QoreSeal demo</b> — encrypt a private goal note with ML-KEM-1024 so only the intended recipient can read it.</li>
        </ul>
        <p>Connect QoreX above to use your own balances. Amounts are in test QOR. OwoVest promises no interest or returns — there is no yield source in this build.</p>
      </Section>

      {isConnected && address && chainId ? (
        <>
          <DeployPanel owner={address} />
          <Section title="Your wallet">
            <p>Account <code>{address}</code> on chain {chainId}</p>
            <p>Balance: {balance ? `${formatEther(balance.value)} QOR` : "…"}</p>
            <p>Registered QoreX testnet address for this project: <code>{REGISTERED_QOR1}</code></p>
            <WindowStatus address={address} chainId={chainId} />
            <p><b>Hybrid proof (native lane):</b> native QOR transactions on QoreChain are signed twice — classical secp256k1 <i>and</i> post-quantum ML-DSA-87 — and validators check both. A thief with only the classical key cannot move native QOR. Send a native transfer from QoreX and look for the <code>pqc_hybrid_verify</code> event with status <code>verified</code> in the explorer.</p>
            <p><b>EVM lane, honestly:</b> EVM contract calls below are classically signed, like other EVM wallets. The chain admits them only while a bounded EVM authorisation window is open — a window opened by a hybrid-signed Native message, limited by contract, value, count and expiry. That is the window status above.</p>
            <button type="button" disabled={send.isPending} onClick={() => send.sendTransaction({ to: address, value: 0n })}>
              Send 0 QOR to yourself (EVM, window-gated)
            </button>
            {send.data && <p>Sent: <a href={explorerTx(send.data)} target="_blank" rel="noreferrer">{send.data.slice(0, 18)}…</a></p>}
            {send.error && <p style={{ color: "#a00" }}>Refused: {rejection ? REMEDY[rejection] : send.error.message}</p>}
          </Section>

          <Section title="OwoFlex — liquid balance">
            <label>Flex vault contract: <input value={flexAddr} onChange={(e) => setFlexAddr(e.target.value)} placeholder="0x… deployed OwoFlex address" style={{ width: "100%" }} /></label>
            <p>Vault principal: {flexBal.data !== undefined ? `${formatEther(flexBal.data as bigint)} QOR` : "— (deploy or paste an address)"}</p>
            <label>Amount (QOR): <input value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 80 }} /></label>{" "}
            <button type="button" disabled={!flexAddr || write.isPending} onClick={() => write.writeContract({ address: flexAddr as `0x${string}`, abi: flexAbi.abi, functionName: "deposit", value: parseEther(amount || "0") })}>Deposit</button>{" "}
            <button type="button" disabled={!flexAddr || write.isPending} onClick={() => write.writeContract({ address: flexAddr as `0x${string}`, abi: flexAbi.abi, functionName: "withdraw", args: [parseEther(amount || "0")] })}>Withdraw</button>
            <TxStatus hash={write.data} error={write.error} />
          </Section>

          <Section title="OwoLock — fixed-term vault">
            <label>Lock vault contract: <input value={lockAddr} onChange={(e) => setLockAddr(e.target.value)} placeholder="0x… deployed OwoLock address" style={{ width: "100%" }} /></label>
            <p>To create a new lock, deploy OwoLock from the contracts (owner = your address, maturity = now + days, name below) — see README / docs/DEPLOYMENT.md. Then paste its address here.</p>
            <label>Name: <input value={lockName} onChange={(e) => setLockName(e.target.value)} /></label>{" "}
            <label>Days: <input value={lockDays} onChange={(e) => setLockDays(e.target.value)} style={{ width: 60 }} /></label>
            <p>Try withdrawing before maturity: the contract reverts with <code>TooEarly</code>. After maturity the same call succeeds.</p>
            <button type="button" disabled={!lockAddr || write.isPending} onClick={() => write.writeContract({ address: lockAddr as `0x${string}`, abi: lockAbi.abi, functionName: "deposit", value: parseEther(amount || "0") })}>Deposit to lock</button>{" "}
            <button type="button" disabled={!lockAddr || write.isPending} onClick={() => write.writeContract({ address: lockAddr as `0x${string}`, abi: lockAbi.abi, functionName: "withdraw", args: [parseEther(amount || "0")] })}>Withdraw from lock</button>
            <TxStatus hash={write.data} error={write.error} />
          </Section>

          <Section title="OwoGoals — target vault">
            <label>Goal vault contract: <input value={goalAddr} onChange={(e) => setGoalAddr(e.target.value)} placeholder="0x… deployed OwoGoal address" style={{ width: "100%" }} /></label>
            <p>Progress: {goalProg.data !== undefined ? `${Number(goalProg.data as bigint) / 100}% of target` : "— (deploy or paste an address)"}</p>
            <label>Title: <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} /></label>{" "}
            <label>Target (QOR): <input value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} style={{ width: 80 }} /></label>
            <p>Withdraw is allowed only when the target is reached or the deadline has passed — otherwise the contract reverts.</p>
            <button type="button" disabled={!goalAddr || write.isPending} onClick={() => write.writeContract({ address: goalAddr as `0x${string}`, abi: goalAbi.abi, functionName: "deposit", value: parseEther(amount || "0") })}>Contribute</button>{" "}
            <button type="button" disabled={!goalAddr || write.isPending} onClick={() => write.writeContract({ address: goalAddr as `0x${string}`, abi: goalAbi.abi, functionName: "withdraw", args: [parseEther(amount || "0")] })}>Withdraw from goal</button>
            <TxStatus hash={write.data} error={write.error} />
          </Section>

          <Section title="OwoSave — recurring savings (keeper)">
            <label>Save schedule contract: <input value={saveAddr} onChange={(e) => setSaveAddr(e.target.value)} placeholder="0x… deployed OwoSave address" style={{ width: "100%" }} /></label>
            <p>Prefund the schedule, then anyone (the keeper) can call <code>executeCycle</code> when a cycle is due. The keeper cannot change the amount, destination or frequency, cannot withdraw to itself, and cannot run a cycle twice. Pausing blocks the next cycle. A cycle with too little prefund is recorded as missed — no debt, no catch-up charge.</p>
            <button type="button" disabled={!saveAddr || write.isPending} onClick={() => write.writeContract({ address: saveAddr as `0x${string}`, abi: saveAbi.abi, functionName: "prefund", value: parseEther(amount || "0") })}>Prefund schedule</button>{" "}
            <button type="button" disabled={!saveAddr || write.isPending} onClick={() => write.writeContract({ address: saveAddr as `0x${string}`, abi: saveAbi.abi, functionName: "executeCycle" })}>Run due cycle (keeper)</button>{" "}
            <button type="button" disabled={!saveAddr || write.isPending} onClick={() => write.writeContract({ address: saveAddr as `0x${string}`, abi: saveAbi.abi, functionName: "pause" })}>Pause</button>{" "}
            <button type="button" disabled={!saveAddr || write.isPending} onClick={() => write.writeContract({ address: saveAddr as `0x${string}`, abi: saveAbi.abi, functionName: "resume" })}>Resume</button>
            <TxStatus hash={write.data} error={write.error} />
          </Section>

          <Section title="QoreSeal demo — encrypt a private goal note">
            <p><b>Honest warning:</b> QoreSeal is version 0.1.0, a draft pending external review before 1.0 — not production-audited. This demo uses a fresh keypair generated in your browser memory only (never sent anywhere, never stored) to show the real ML-KEM-1024 seal/open round-trip. It does not use a key registered on chain.</p>
            <label>Private goal note:<br /><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} style={{ width: "100%" }} /></label><br />
            <button type="button" onClick={doSeal}>Encrypt note (ML-KEM-1024, hybrid mode)</button>{" "}
            <button type="button" disabled={!envelope} onClick={doOpen}>Decrypt as recipient</button>
            {sealError && <p style={{ color: "#a00" }}>{sealError}</p>}
            {envelope && <p>Ciphertext (envelope, truncated): <code>{envelope.slice(0, 80)}…</code> — {envelope.length} chars. The plaintext never leaves your device in this demo.</p>}
            {decrypted && <p>Decrypted by the intended recipient: <b>{decrypted}</b></p>}
          </Section>

          <Section title="Security dashboard">
            <ul>
              <li>Network: QoreChain Diana testnet — <code>qorechain-diana</code>, EVM chain ID 9800</li>
              <li>Registered QoreX testnet address: <code>{REGISTERED_QOR1}</code> — <a href={explorerAddress(REGISTERED_QOR1)} target="_blank" rel="noreferrer">view on explorer</a></li>
              <li>Wallet: {address} — keys stay in QoreX on your device. OwoVest never asks for a seed phrase or private key.</li>
              <li>Hybrid signing (native lane): secp256k1 + ML-DSA-87, both checked by validators. EVM calls: classically signed, admitted only inside a bounded EVM authorisation window (see window status above).</li>
              <li>Contracts: Flex <code>{flexAddr || "not deployed yet"}</code> · Lock <code>{lockAddr || "not deployed yet"}</code> · Goal <code>{goalAddr || "not deployed yet"}</code> · Save <code>{saveAddr || "not deployed yet"}</code></li>
              <li>Known limits: test QOR only, no yield, no fiat rails, no investment products, QoreSeal is a draft (0.1.0). If you lose your QoreX recovery phrase, OwoVest cannot recover your wallet.</li>
            </ul>
          </Section>
        </>
      ) : (
        <p>Connect QoreX above to see your dashboard, vaults and the QoreSeal demo. You can explore everything above without connecting.</p>
      )}

      <footer style={{ marginTop: "2rem", fontSize: "0.9rem", color: "#555" }}>
        <p>OwoVest — Make money work for you. Built on QoreChain. Not affiliated with PiggyVest or QoreChain. Testnet prototype for the Build Before Q-Day hackathon; not a bank, not an investment product.</p>
      </footer>
    </main>
  );
}
