import "@rainbow-me/rainbowkit/styles.css";

import { ConnectButton, RainbowKitProvider, useConnectModal } from "@rainbow-me/rainbowkit";
import { useEffect, useRef } from "react";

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
    <RainbowKitProvider>
      <OpenConnectModal autoOpen={autoOpen} />
      <ConnectButton />
    </RainbowKitProvider>
  );
}
