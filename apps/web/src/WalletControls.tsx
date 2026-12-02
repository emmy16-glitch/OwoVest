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
      appInfo={{ appName: "OwoVest", learnMoreUrl: "https://link.qore.network/browse" }}
    >
      <OpenConnectModal autoOpen={autoOpen} />
      <ConnectButton.Custom>
        {({
          account,
          chain,
          openAccountModal,
          openChainModal,
          openConnectModal,
          authenticationStatus,
          mounted,
        }) => {
          const ready = mounted && authenticationStatus !== "loading";
          const connected = Boolean(
            ready &&
              account &&
              chain &&
              (!authenticationStatus || authenticationStatus === "authenticated"),
          );

          if (!ready) return null;

          if (!connected || !account || !chain) {
            return (
              <div className="owovest-wallet-controls">
                <button
                  type="button"
                  data-testid="rk-connect-button"
                  className="button button-primary wallet-connect-button"
                  onClick={openConnectModal}
                >
                  Connect QoreX
                </button>
              </div>
            );
          }

          return (
            <div className="owovest-wallet-controls">
              <button
                type="button"
                data-testid="rk-chain-button"
                className="wallet-chain-button"
                onClick={openChainModal}
                aria-label={"Change network. Current network: " + chain.name}
                aria-haspopup="dialog"
              >
                <span className="wallet-chain-dot" aria-hidden="true" />
                <span>{chain.unsupported ? "Wrong network" : chain.name}</span>
                <span className="wallet-control-chevron" aria-hidden="true">⌄</span>
              </button>
              <button
                type="button"
                data-testid="rk-account-button"
                className="wallet-account-button"
                onClick={openAccountModal}
                aria-label={"Open wallet account " + account.displayName}
                aria-haspopup="dialog"
              >
                {account.displayBalance && <span className="wallet-balance">{account.displayBalance}</span>}
                <span className="wallet-address">{account.displayName}</span>
                <span className="wallet-control-chevron" aria-hidden="true">⌄</span>
              </button>
            </div>
          );
        }}
      </ConnectButton.Custom>
    </RainbowKitProvider>
  );
}
