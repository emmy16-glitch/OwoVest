import { qorechain, qorechainTestnet } from "@qorechain/evm";
import { qorexWallet } from "@qorechain/qorex-rainbowkit";
import { createConfig, http } from "wagmi";

const qorex = qorexWallet({ pollAccountsOnFocus: true });

// Build the QoreX wagmi connector directly. RainbowKit is only used by the
// lazily loaded connection UI, not by the app's initial wallet configuration.
const qorexConnector = qorex.createConnector({
  rkDetails: {
    id: qorex.id,
    name: qorex.name,
    rdns: qorex.rdns,
    iconUrl: qorex.iconUrl,
    iconBackground: qorex.iconBackground,
    installed: qorex.installed,
    downloadUrls: qorex.downloadUrls,
    extension: qorex.extension,
    index: 0,
    groupIndex: 0,
    groupName: "QoreX",
    isRainbowKitConnector: true,
  },
});

// The testnet is listed first. App-level guards and transaction requests
// explicitly target chain ID 9800.
export const config = createConfig({
  chains: [qorechainTestnet, qorechain],
  connectors: [qorexConnector],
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
