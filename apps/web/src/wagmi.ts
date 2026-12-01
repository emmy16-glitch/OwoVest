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
//
// OwoVest is QoreX-only: the single custom QoreX connector above is the only
// way in. Wagmi's multi-injected-provider discovery is off on purpose —
// with it on, any EIP-6963 announcement under a different RDNS for the same
// underlying provider (e.g. a test mock announcing a second RDNS) creates a
// second connector for the same wallet. Both connectors then subscribe to the
// provider's accountsChanged events, an account switch creates a duplicate
// wagmi connection through the second connector, and a later disconnect of
// the QoreX connector leaves the duplicate connection current, so the app
// keeps showing the old address as connected.
export const config = createConfig({
  chains: [qorechainTestnet, qorechain],
  multiInjectedProviderDiscovery: false,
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
