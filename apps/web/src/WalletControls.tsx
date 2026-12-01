import "@rainbow-me/rainbowkit/styles.css";

import { ConnectButton, RainbowKitProvider } from "@rainbow-me/rainbowkit";

export default function WalletControls() {
  return (
    <RainbowKitProvider>
      <ConnectButton />
    </RainbowKitProvider>
  );
}
