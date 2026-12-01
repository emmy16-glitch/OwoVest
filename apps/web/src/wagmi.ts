import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { qorechain, qorechainTestnet } from "@qorechain/evm";
import { qorexWallet } from "@qorechain/qorex-rainbowkit";
import { createConfig, http } from "wagmi";

// QoreX is selected through its EIP-6963 identity, not window.ethereum.
// Keep the connector list focused on the wallet this app is built for.
const connectors = connectorsForWallets(
  [
    {
      groupName: "QoreX",
      wallets: [() => qorexWallet({ pollAccountsOnFocus: true })],
    },
  ],
  {
    appName: "OwoVest",
    projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? "unused",
  },
);

// The testnet is listed first. Transactions are still guarded in the app
// and explicitly submitted to chain ID 9800.
export const config = createConfig({
  chains: [qorechainTestnet, qorechain],
  connectors,
  transports: {
    [qorechainTestnet.id]: http(),
    [qorechain.id]: http(),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
