import "@rainbow-me/rainbowkit/styles.css";

import { ConnectButton, RainbowKitProvider, useConnectModal, lightTheme } from "@rainbow-me/rainbowkit";
import { useEffect, useRef } from "react";

const owovestWalletTheme = lightTheme({
  accentColor: "#7025c8",
  accentColorForeground: "#ffffff",
  borderRadius: "large",
  fontStack: "rounded",
});

function OpenConnectModal({ autoOpen }: { autoOpen: boolean }) {
  const { openConnectModal } = useConnectModal();
  const opened = useRef(false);

  useEffect(() => {
    if (autoOpen && !opened.current && openConnectModal) {
      opened.current = true;
      openConnectModal();
    }
  }, [autoOpen, openConnectModal]);

  return null;
}

export default function WalletControls({ autoOpen }: { autoOpen: boolean }) {
  return (
    <RainbowKitProvider theme={owovestWalletTheme}>
      <OpenConnectModal autoOpen={autoOpen} />
      <ConnectButton />
    </RainbowKitProvider>
  );
}
