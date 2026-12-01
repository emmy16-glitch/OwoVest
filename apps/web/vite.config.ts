import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The public REST APIs send no CORS headers, so the browser reaches them
// through the dev/preview server. Production hosts need the equivalent
// same-origin rewrites (Vercel configuration is included at repo root).
const rest = (target: string) => ({
  target,
  changeOrigin: true,
  rewrite: (p: string) => p.replace(/^\/lcd-(testnet|mainnet)/, ""),
});
const proxy = {
  "/lcd-testnet": rest("https://api-testnet.qore.host"),
  "/lcd-mainnet": rest("https://api.qore.host"),
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { proxy },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("/node_modules/")) return;
          if (id.includes("/@rainbow-me/") || id.includes("/@wagmi/") || id.includes("/wagmi/") || id.includes("/@qorechain/qorex-rainbowkit/")) return "wallet";
          if (id.includes("/@qorechain/qoreseal/")) return "qoreseal";
          if (id.includes("/@qorechain/")) return "qorechain";
          if (id.includes("/viem/")) return "viem";
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/@tanstack/")) return "framework";
        },
      },
    },
  },
});
