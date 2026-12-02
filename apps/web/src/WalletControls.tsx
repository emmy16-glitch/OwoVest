import "@rainbow-me/rainbowkit/styles.css";

import { ConnectButton, RainbowKitProvider, useConnectModal, darkTheme } from "@rainbow-me/rainbowkit";
import { useEffect, useRef } from "react";

const owovestWalletTheme = darkTheme({
  accentColor: "#7025c8",
  accentColorForeground: "#ffffff",
  borderRadius: "large",
  fontStack: "system",
  overlayBlur: "small",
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
    <RainbowKitProvider
      theme={owovestWalletTheme}
      appInfo={{ appName: "OwoVest", getWalletUrl: "https://link.qore.network/browse" }}
    >
      <OpenConnectModal autoOpen={autoOpen} />
      <ConnectButton />
    </RainbowKitProvider>
  );
}
