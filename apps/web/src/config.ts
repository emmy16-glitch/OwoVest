// OwoVest deployment configuration — QoreChain Diana testnet.
// Contract addresses are filled in after deployment (see docs/DEPLOYMENT.md).
// Until then the app lets a connected wallet paste a deployed address, or
// deploy a fresh vault from the Deploy panel. Test QOR only — no real funds.
export const DIANA_CHAIN_ID = 9800;
export const DIANA_CHAIN_NAME = "qorechain-diana";
export const EXPLORER = "https://explore.qore.network";
// Emmanuel's registered QoreX testnet address (supplied by him, 2026-12-01).
export const REGISTERED_QOR1 = "qor1kdh379up2vxk6nngtgv2hn0qt6kfqf5ggrhm6l";
export const FAUCET = "https://dashboard.qorechain.io/faucet";

export const DEPLOYED: Record<string, `0x${string}` | ""> = {
  OwoFlex: "",
  OwoLock: "",
  OwoGoal: "",
  OwoSave: "",
};

export const explorerTx = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const explorerAddress = (addr: string) => `${EXPLORER}/address/${addr}`;
