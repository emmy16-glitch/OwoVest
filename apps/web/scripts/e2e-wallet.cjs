const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const baseUrl = process.env.OWOVEST_BASE_URL || "http://127.0.0.1:4173";
const screenshotDir = process.env.OWOVEST_SCREENSHOT_DIR || path.join(process.cwd(), "test-results", "ui-review");
fs.mkdirSync(screenshotDir, { recursive: true });
const pageErrors = [];

async function captureUi(page, name) {
  await page.screenshot({
    path: path.join(screenshotDir, `${name}.png`),
    fullPage: true,
    animations: "disabled",
  });
}
const QOREX_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%230a8278'/%3E%3Ctext x='16' y='22' font-size='18' text-anchor='middle' fill='white'%3EQ%3C/text%3E%3C/svg%3E";

function rpcResult(method, params = []) {
  switch (method) {
    case "eth_chainId": return "0x2648";
    case "eth_blockNumber": return "0x64";
    case "eth_getBalance": return "0xde0b6b3a7640000";
    case "eth_getTransactionCount": return "0x0";
    case "eth_getCode": return "0x";
    case "eth_getLogs": return [];
    case "eth_call": return "0x";
    case "eth_estimateGas": return "0x5208";
    case "eth_gasPrice": return "0x3b9aca00";
    case "eth_maxPriorityFeePerGas": return "0x3b9aca00";
    case "eth_getBlockByNumber": return {
      number: params[0] === "latest" ? "0x64" : params[0],
      hash: "0x" + "11".repeat(32),
      parentHash: "0x" + "22".repeat(32),
      nonce: "0x0000000000000000",
      sha3Uncles: "0x" + "33".repeat(32),
      logsBloom: "0x" + "00".repeat(256),
      transactionsRoot: "0x" + "44".repeat(32),
      stateRoot: "0x" + "55".repeat(32),
      receiptsRoot: "0x" + "66".repeat(32),
      miner: "0x0000000000000000000000000000000000000000",
      difficulty: "0x0",
      totalDifficulty: "0x0",
      extraData: "0x",
      size: "0x0",
      gasLimit: "0x1c9c380",
      gasUsed: "0x0",
      timestamp: "0x67500000",
      transactions: [],
      uncles: [],
    };
    case "eth_feeHistory": return {
      oldestBlock: "0x64",
      baseFeePerGas: ["0x3b9aca00", "0x3b9aca00"],
      gasUsedRatio: [0],
      reward: [["0x3b9aca00"]],
    };
    default: return "0x1";
  }
}

async function stubDianaRpc(page) {
  await page.route(/evm-testnet\.qore\.host/, async (route) => {
    let payload;
    try {
      payload = route.request().postDataJSON();
    } catch {
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }

    const reply = (item) => ({
      jsonrpc: "2.0",
      id: item.id ?? null,
      result: rpcResult(item.method, item.params || []),
    });
    const body = Array.isArray(payload) ? payload.map(reply) : reply(payload);

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

async function installQorexMock(page, createQorexMock, options = {}) {
  const mock = createQorexMock({
    profile: options.profile ?? "planned",
    autoApprove: options.autoApprove ?? true,
    // This suite switches to mainnet only to test wrong-network handling.
    // It never signs or broadcasts a mainnet transaction.
    allowMainnet: true,
  });

  // The mock deliberately announces a .mock RDNS. This test-only bridge
  // exposes the same provider under QoreX's production RDNS so the app's
  // strict QoreX connector can be exercised without a real extension.
  const bridge = [
    'window.addEventListener("eip6963:requestProvider", () => {',
    '  const provider = window.qorex && window.qorex.evm;',
    '  if (!provider || window.__owovestMockAliasSent) return;',
    '  window.__owovestMockAliasSent = true;',
    '  window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {',
    '    detail: {',
    '      info: {',
    '        uuid: "owovest-qorex-test",',
    '        name: "QoreX",',
    '        icon: ' + JSON.stringify(QOREX_ICON) + ',',
    '        rdns: "network.qore.qorex"',
    '      },',
    '      provider',
    '    }',
    '  }));',
    '});'
  ].join("\n");

  await page.addInitScript({ content: mock.initScript() + "\n" + bridge });
  return mock;
}

async function connectQorexWallet(page) {
  // The injected QoreX provider is connected directly; no RainbowKit chooser
  // is expected when the wallet is already available in the browser.
  await page.locator(".topbar").getByRole("button", { name: "Connect QoreX" }).click();
}

async function checkConnectedWallet(browser, createQorexMock) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("wallet: " + error.message));
  await stubDianaRpc(page);
  const mock = await installQorexMock(page, createQorexMock);
  const firstAddress = mock.addresses().evm;

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  await connectQorexWallet(page);

  await page.getByTestId("rk-account-button").waitFor({ timeout: 15_000 });
  const accountButtonColor = await page.getByTestId("rk-account-button").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    color: getComputedStyle(element).color,
  }));
  assert.ok(!/255,\s*255,\s*255/.test(accountButtonColor.background), "connected wallet control should use the dark theme");
  assert.ok(!/0,\s*0,\s*0/.test(accountButtonColor.color), "connected wallet control text should remain readable on the dark theme");
  await page.locator(".topbar-actions").getByText(/QoreChain Testnet/).waitFor({ timeout: 15_000 });
  assert.equal(await page.locator(".network-indicator").isVisible(), false, "desktop should not repeat the network label beside the chain selector");
  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  const connectedAddress = page.locator(".security-grid .detail-row").filter({ hasText: "Connected wallet" }).locator("strong");
  await connectedAddress.waitFor({ timeout: 15_000 });
  assert.equal((await connectedAddress.innerText()).trim().toLowerCase(), firstAddress.toLowerCase());
  assert.match(await page.locator(".network-indicator").innerText(), /Diana testnet/);

  await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Your savings", exact: true }).waitFor();
  await page.locator(".vault-list").waitFor({ timeout: 15_000 });
  await captureUi(page, "desktop-connected-savings");
  for (const selector of [".vault-panel-flex", ".vault-panel-lock", ".vault-panel-goal", ".vault-panel-save"]) {
    const panel = page.locator(selector);
    assert.equal(await panel.locator(".vault-settings").evaluate((element) => element.open), true, `${selector} should expose address setup when unverified`);
    assert.equal(await panel.locator(".vault-settings input").count(), 1, `${selector} should expose its address field`);
    assert.equal(await panel.locator(".vault-setup-hint").count(), 1, `${selector} should explain how to unlock actions`);
    assert.equal(await panel.locator(".button-row").count(), 0, `${selector} should not show unusable transaction controls`);
  }
  assert.equal(await page.locator(".vault-panel-flex input[inputmode='decimal']").count(), 0, "unverified vaults should not show a deposit amount field");
  const deployPanel = page.locator(".deploy-panel");
  assert.equal(await deployPanel.evaluate((element) => element.open), false, "new vault options should remain progressively disclosed");
  await deployPanel.locator("summary").click();
  await page.waitForFunction(() => document.querySelector(".deploy-panel")?.open === true);
  await deployPanel.locator("summary").click();
  await page.waitForFunction(() => document.querySelector(".deploy-panel")?.open === false);

  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.getByRole("heading", { name: "Security", exact: true }).waitFor();
  await page.evaluate(() => window.__qorexMock.switchNetwork("qorechain-vladi"));
  await page.getByText("Wrong network selected").waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: "Recheck connection" }).waitFor();

  await page.locator(".desktop-nav").getByRole("button", { name: "Home" }).click();
  await page.getByRole("heading", { name: "Switch to Diana testnet." }).waitFor();
  assert.equal(await page.locator(".network-alert").count(), 0, "Home should use its hero network guidance without a duplicate banner");
  await page.getByRole("button", { name: "Recheck connection" }).waitFor();
  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.getByText("Wrong network selected").waitFor({ timeout: 10_000 });

  await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Switch to Diana testnet in QoreX to load your vaults." }).waitFor();
  assert.equal(await page.locator(".network-alert").count(), 0, "Savings should use its page-level wrong-network state without a duplicate banner");
  await page.locator(".workspace-empty-state").getByRole("button", { name: "Recheck connection" }).waitFor();

  await page.locator(".desktop-nav").getByRole("button", { name: "Activity" }).click();
  await page.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  assert.equal(await page.locator(".network-alert").count(), 1, "Activity should show one network-switch alert");
  await page.locator(".network-alert").getByRole("button", { name: "Recheck connection" }).waitFor();

  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.getByText("Wrong network selected").waitFor({ timeout: 10_000 });
  // The mock exposes a test control for changing networks; it does not emulate
  // QoreX's in-wallet network-selection UI or wallet_switchEthereumChain.
  await page.evaluate(() => window.__qorexMock.switchNetwork("qorechain-diana"));
  await page.getByText("Wrong network selected").waitFor({ state: "hidden", timeout: 10_000 });

  await page.evaluate(() => window.__qorexMock.switchAccount(1));
  const changedAccounts = await page.evaluate(async () =>
    await window.qorex.evm.request({ method: "eth_accounts" })
  );
  const secondAddress = changedAccounts[0];
  assert.ok(secondAddress && secondAddress.toLowerCase() !== firstAddress.toLowerCase());
  await page.getByText(secondAddress, { exact: true }).waitFor({ timeout: 10_000 });

  // Exercise the actual RainbowKit disconnect action rather than mutating the mock provider.
  await page.getByTestId("rk-account-button").click();
  // RainbowKit's disconnect button is icon-only: its "Disconnect" label lives
  // in the svg <title>, so it has no "Disconnect" accessible name and a
  // getByRole(name: "Disconnect") lookup never matches. Target its stable
  // testid instead, as with rk-account-button above.
  await page.getByTestId("rk-disconnect-button").click();
  await page.getByRole("button", { name: "Connect QoreX", exact: true }).waitFor({ timeout: 10_000 });
  await context.close();
}

async function checkConnectedWalletResponsive(browser, createQorexMock) {
  for (const width of [320, 390, 768]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      isMobile: width <= 700,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push("mobile-wallet: " + error.message));
    await stubDianaRpc(page);
    const mock = await installQorexMock(page, createQorexMock);

    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
    await connectQorexWallet(page);
    await page.getByTestId("rk-account-button").waitFor({ timeout: 15_000 });
    if (width <= 700) {
      await page.locator(".network-indicator").getByText("Diana", { exact: true }).waitFor({ timeout: 15_000 });
      assert.equal(await page.locator(".mobile-nav").isVisible(), true);
      assert.equal(await page.locator(".desktop-nav").isVisible(), false);
      assert.equal(await page.getByTestId("rk-chain-button").isVisible(), false);
    } else {
      await page.locator(".topbar-actions").getByText(/QoreChain Testnet/).waitFor({ timeout: 15_000 });
      assert.equal(await page.locator(".network-indicator").isVisible(), false);
      assert.equal(await page.locator(".desktop-nav").isVisible(), true);
      assert.equal(await page.getByTestId("rk-chain-button").isVisible(), true);
    }

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    const overflowElements = await page.evaluate(() => {
      const viewport = document.documentElement.clientWidth;
      return Array.from(document.querySelectorAll("body *"))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            className: typeof element.className === "string" ? element.className : "",
            testId: element.getAttribute("data-testid"),
            text: (element.textContent || "").trim().slice(0, 70),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          };
        })
        .filter((element) => element.width > 0 && element.right > viewport + 1)
        .sort((a, b) => b.right - a.right)
        .slice(0, 12);
    });
    await captureUi(page, "connected-wallet-" + width);
    assert.ok(
      dimensions.content <= dimensions.viewport + 1,
      "connected mobile layout overflows at " + width + "px: " + JSON.stringify({ dimensions, overflowElements }),
    );

    if (width === 390) {
      await page.locator(".mobile-nav").getByRole("button", { name: "Savings" }).click();
      await page.locator(".vault-list").waitFor({ timeout: 15_000 });
      await captureUi(page, "mobile-connected-savings");
    }
    if (width === 768) {
      await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();
      await page.locator(".vault-list").waitFor({ timeout: 15_000 });
      await captureUi(page, "tablet-connected-savings");
    }

    await context.close();
  }
}

async function checkCurrentQorexPolling(browser, createQorexMock) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("current-qorex: " + error.message));
  await stubDianaRpc(page);
  const mock = await installQorexMock(page, createQorexMock, { profile: "current" });
  const firstAddress = mock.addresses().evm;

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  await connectQorexWallet(page);
  await page.getByTestId("rk-account-button").waitFor({ timeout: 15_000 });
  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();

  await page.evaluate(() => window.__qorexMock.switchNetwork("qorechain-vladi"));
  assert.equal(await page.locator(".network-alert").count(), 0, "current QoreX profile should not emit a chainChanged event");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("Wrong network selected").waitFor({ timeout: 10_000 });

  await page.evaluate(() => window.__qorexMock.switchNetwork("qorechain-diana"));
  await page.locator(".network-alert").getByRole("button", { name: "Recheck connection" }).click();
  await page.getByText("Wrong network selected").waitFor({ state: "hidden", timeout: 10_000 });

  await page.evaluate(() => window.__qorexMock.switchAccount(1));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const changedAccounts = await page.evaluate(async () =>
    await window.qorex.evm.request({ method: "eth_accounts" })
  );
  const secondAddress = changedAccounts[0];
  assert.ok(secondAddress && secondAddress.toLowerCase() !== firstAddress.toLowerCase());
  await page.getByText(secondAddress, { exact: true }).waitFor({ timeout: 10_000 });

  await context.close();
}

async function checkRejectedConnection(browser, createQorexMock) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("rejection: " + error.message));
  await stubDianaRpc(page);
  await installQorexMock(page, createQorexMock, { autoApprove: false });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  await page.evaluate(() => window.__qorexMock.rejectNext());
  await page.locator(".topbar").getByRole("button", { name: "Connect QoreX" }).click();

  // An injected QoreX wallet connects directly. A rejected request is reported
  // in OwoVest's status notice rather than returning to a wallet chooser modal.
  const notice = page.locator(".wallet-connection-notice");
  await notice.waitFor({ state: "visible", timeout: 15_000 });
  assert.match(await notice.innerText(), /cancelled the QoreX connection request/i);
  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.locator(".detail-row", { hasText: "Connected wallet" }).getByText("Not connected", { exact: true }).waitFor({ timeout: 10_000 });
  await context.close();
}

(async () => {
  const { createQorexMock } = require("@qorechain/qorex-wallet-mock");
  const browser = await chromium.launch({ headless: true });

  try {
    await checkConnectedWallet(browser, createQorexMock);
    await checkCurrentQorexPolling(browser, createQorexMock);
    await checkConnectedWalletResponsive(browser, createQorexMock);
    await checkRejectedConnection(browser, createQorexMock);
    assert.deepEqual(pageErrors, [], "browser runtime errors were reported");
    process.stdout.write("OwoVest QoreX wallet integration checks passed (desktop/mobile/tablet connect, network, account change, disconnect, rejection).\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  process.stderr.write(String(error.stack || error) + "\n");
  process.exitCode = 1;
});
