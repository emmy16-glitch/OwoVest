const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const baseUrl = process.env.OWOVEST_BASE_URL || "http://127.0.0.1:4173";
const pageErrors = [];
const screenshotDir = process.env.OWOVEST_SCREENSHOT_DIR || path.join(process.cwd(), "test-results", "ui-review");
fs.mkdirSync(screenshotDir, { recursive: true });

async function captureUi(page, name) {
  await page.screenshot({
    path: path.join(screenshotDir, `${name}.png`),
    animations: "disabled",
  });
}

function rpcResult(method) {
  if (method === "eth_chainId") return "0x2648";
  if (method === "eth_blockNumber") return "0x1";
  if (method === "eth_getBalance") return "0x0";
  if (method === "eth_getTransactionCount") return "0x0";
  return "0x1";
}

async function stubDianaRpc(page) {
  await page.route(/evm-testnet\.qore.host/, async (route) => {
    const request = route.request();
    let payload;

    try {
      payload = request.postDataJSON();
    } catch {
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }

    const reply = (item) => ({
      jsonrpc: "2.0",
      id: item.id ?? null,
      result: rpcResult(item.method),
    });
    const body = Array.isArray(payload) ? payload.map(reply) : reply(payload);

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}


async function checkDemoFlow(page) {
  await page.locator(".desktop-nav").getByRole("button", { name: "Demo" }).click();
  await page.getByRole("heading", { name: "Explore OwoVest" }).waitFor();
  await page.getByRole("button", { name: /Start with 250 QOR/ }).click();
  await page.getByRole("heading", { name: "Your demo wallet" }).waitFor();

  assert.equal(await page.locator(".demo-product-row").count(), 4, "the demo dashboard should show exactly four product choices");
  assert.match(await page.locator(".demo-wallet-primary").innerText(), /250 QOR/);
  assert.match(await page.locator(".demo-wallet-secondary").innerText(), /0 QOR/);
  await captureUi(page, "desktop-demo-dashboard");

  // OwoFlex: deposit, then review and confirm a withdrawal.
  await page.getByRole("button", { name: /OwoFlex/ }).click();
  await page.getByRole("heading", { name: "OwoFlex" }).waitFor();
  const desktopInputSize = await page.getByLabel("Amount to add").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  assert.ok(desktopInputSize >= 15, "demo amount inputs should remain comfortably readable");
  await page.getByLabel("Amount to add").fill("0");
  await page.getByRole("button", { name: /Review deposit/ }).click();
  await page.getByRole("alert").getByText(/Enter an amount greater than zero/).waitFor();
  await page.getByLabel("Amount to add").fill("30");
  assert.equal(await page.locator(".demo-product-row").count(), 0, "a focused product view should not show the dashboard list");
  await page.getByRole("button", { name: /Review deposit/ }).click();
  await page.getByRole("heading", { name: "Review OwoFlex deposit" }).waitFor();
  assert.match(await page.locator(".demo-review-highlight").innerText(), /30 QOR/);
  assert.match(await page.locator(".demo-review-details").innerText(), /Wallet balance after\s*220 QOR/);
  await captureUi(page, "desktop-demo-review");
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoFlex deposit complete" }).waitFor();
  assert.match(await page.locator(".demo-result-balances").innerText(), /220 QOR/);
  await page.getByRole("button", { name: /Return to OwoFlex/ }).click();

  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await page.getByLabel("Amount to withdraw").fill("10");
  await page.getByRole("button", { name: /Review withdrawal/ }).click();
  await page.getByRole("heading", { name: "Review OwoFlex withdrawal" }).waitFor();
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoFlex withdrawal complete" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoFlex/ }).click();
  await page.getByRole("button", { name: "All products" }).click();

  // OwoLock: first deposit fixes maturity; a top-up must not extend it.
  await page.getByRole("button", { name: /OwoLock/ }).click();
  await page.getByLabel("Amount to add").fill("20");
  await page.getByLabel("Lock duration").fill("30");
  await page.getByRole("button", { name: /Review deposit/ }).click();
  assert.match(await page.locator(".demo-review-highlight").innerText(), /20 QOR/);
  assert.match(await page.locator(".demo-review-details").innerText(), /Wallet balance after\s*210 QOR/);
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoLock deposit complete" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoLock/ }).click();
  const maturityBeforeTopUp = await page.locator(".demo-product-facts").first().locator("div").first().locator("strong").innerText();
  await page.getByLabel("Amount to add").fill("5");
  await page.getByRole("button", { name: /Review deposit/ }).click();
  assert.match(await page.locator(".demo-review-highlight").innerText(), /5 QOR/);
  assert.match(await page.locator(".demo-review-details").innerText(), /Wallet balance after\s*205 QOR/);
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoLock deposit complete" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoLock/ }).click();
  assert.equal(await page.locator(".demo-product-facts").first().locator("div").first().locator("strong").innerText(), maturityBeforeTopUp);
  await page.getByRole("button", { name: "Simulate maturity" }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await page.getByLabel("Amount to withdraw").fill("25");
  await page.getByRole("button", { name: /Review withdrawal/ }).click();
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoLock withdrawal complete" }).waitFor();
  await page.getByRole("button", { name: "All products" }).click();

  // OwoGoals: reach the target, then withdraw.
  await page.getByRole("button", { name: /OwoGoals/ }).click();
  await page.getByLabel("Contribution amount").fill("100");
  await page.getByLabel("Savings target").fill("100");
  await page.getByLabel("Goal deadline").fill("60");
  await page.getByRole("button", { name: /Review contribution/ }).click();
  assert.match(await page.locator(".demo-review-highlight").innerText(), /100 QOR/);
  assert.match(await page.locator(".demo-review-details").innerText(), /Wallet balance after\s*130 QOR/);
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoGoals deposit complete" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoGoals/ }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await page.getByLabel("Amount to withdraw").fill("10");
  await page.getByRole("button", { name: /Review withdrawal/ }).click();
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoGoals withdrawal complete" }).waitFor();
  await page.getByRole("button", { name: "All products" }).click();

  // OwoSave: create a schedule, run one due cycle, pause/resume and refund.
  await page.getByRole("button", { name: /OwoSave/ }).click();
  await page.getByLabel("Amount to set aside").fill("60");
  await page.getByLabel("Amount per cycle").fill("10");
  await page.getByLabel("Transfer frequency").fill("7");
  await page.getByRole("button", { name: /Review schedule/ }).click();
  assert.match(await page.locator(".demo-review-highlight").innerText(), /60 QOR/);
  assert.match(await page.locator(".demo-review-details").innerText(), /Wallet balance after\s*80 QOR/);
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoSave schedule funded" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoSave/ }).click();
  const scheduleButtons = await page.locator(".demo-schedule-actions .button").evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height));
  assert.ok(scheduleButtons.length >= 4 && scheduleButtons.every((height) => height >= 44), "OwoSave controls should meet the 44px touch target");
  await page.getByRole("button", { name: "Advance 7 days" }).click();
  await page.getByRole("button", { name: "Run due cycle" }).click();
  await page.getByRole("heading", { name: "Review OwoSave cycle" }).waitFor();
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoSave transfer complete" }).waitFor();
  await page.getByRole("button", { name: /Return to OwoSave/ }).click();
  await page.getByRole("button", { name: "Pause schedule" }).click();
  await page.getByRole("button", { name: "Resume schedule" }).click();
  await page.getByRole("button", { name: "Cancel & refund" }).click();
  await page.getByRole("heading", { name: "Review OwoSave cancellation" }).waitFor();
  await page.getByRole("button", { name: "Confirm demo action" }).click();
  await page.getByRole("heading", { name: "OwoSave schedule cancelled" }).waitFor();
  await page.getByRole("button", { name: "All products" }).click();

  await page.getByRole("button", { name: "Show all activity" }).click();
  assert.ok(await page.locator(".demo-activity-item").count() >= 10, "the demo activity feed should preserve the simulated journey");
  assert.match(await page.locator(".demo-wallet-primary").innerText(), /130 QOR/);
  assert.match(await page.locator(".demo-wallet-secondary").innerText(), /120 QOR/);
  await captureUi(page, "desktop-demo-complete");
}
async function checkDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("desktop: " + error.message));
  await stubDianaRpc(page);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  assert.match(await page.title(), /OwoVest/);
  const typefaces = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    heading: getComputedStyle(document.querySelector("h1")).fontFamily,
    button: getComputedStyle(document.querySelector(".button-primary")).fontFamily,
  }));
  assert.match(typefaces.body, /Inter/, "body copy should use the approved Inter typeface");
  assert.match(typefaces.heading, /Poppins/, "headings should use the approved Poppins typeface");
  assert.match(typefaces.button, /DM Sans/, "controls should use the approved DM Sans typeface");
  assert.match(await page.locator(".network-indicator").innerText(), /Testnet preview/);
  assert.equal(await page.locator("input, textarea").count(), 0, "public overview should not ask for account details");
  assert.equal(await page.locator(".stats-grid").count(), 0, "product balances should not be repeated above the product tiles");
  assert.equal(await page.locator(".product-row").count(), 4, "all four savings products should remain visible");
  assert.equal(await page.locator(".product-card").count(), 0, "product discovery should use the compact list layout");
  assert.equal(await page.locator("main").getByRole("heading", { level: 1 }).count(), 1, "overview should have one page heading");
  await captureUi(page, "desktop-home");

  await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Your savings", exact: true }).waitFor();
  const savingsEmptyState = page.locator(".workspace-empty-state");
  await savingsEmptyState.getByRole("heading", { name: "Connect to load your vaults." }).waitFor();
  const savingsEmptyStateWidth = await savingsEmptyState.evaluate((element) => element.getBoundingClientRect().width);
  assert.ok(savingsEmptyStateWidth <= 1041, "desktop empty states should stay centered and avoid full-width blank space");
  assert.equal(await savingsEmptyState.getByRole("button", { name: "Connect QoreX" }).count(), 1);
  assert.equal(await page.locator(".workspace-empty-state").getByRole("button", { name: "Try the demo" }).count(), 1);
  await captureUi(page, "desktop-savings");
  await page.locator(".workspace-empty-state").getByRole("button", { name: "Try the demo" }).click();
  await page.getByRole("heading", { name: "Explore OwoVest" }).waitFor();
  await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();

  await page.locator(".desktop-nav").getByRole("button", { name: "Activity" }).click();
  await page.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  const activityEmptyState = page.locator(".workspace-empty-state");
  await activityEmptyState.getByRole("heading", { name: "Connect to load your history." }).waitFor();
  const activityEmptyStateWidth = await activityEmptyState.evaluate((element) => element.getBoundingClientRect().width);
  assert.ok(activityEmptyStateWidth <= 1041, "activity empty state should use the same centered width as savings");
  assert.equal(await activityEmptyState.getByRole("button", { name: "Try the demo" }).count(), 1);
  await captureUi(page, "desktop-activity");

  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.getByRole("heading", { name: "Security", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Wallet connection" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Wallet connection", level: 2 }).count(), 1);
  await captureUi(page, "desktop-security");
  await page.getByText("View signing details", { exact: true }).click();
  await page.getByRole("heading", { name: "Chain security" }).waitFor();
  await page.getByText("QoreSeal encryption playground · Experimental", { exact: true }).click();
  await page.getByRole("heading", { name: "QoreSeal encryption playground" }).waitFor();
  await page.getByText(/does not encrypt your QoreX wallet, vault balances or transaction history/).waitFor();

  await checkDemoFlow(page);
  await page.locator(".desktop-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Your savings", exact: true }).waitFor();
  await page.locator(".topbar").getByRole("button", { name: "Connect QoreX" }).click();
  const walletDialog = page.getByRole("dialog");
  await walletDialog.waitFor({ timeout: 10_000 });
  await walletDialog.getByTestId("rk-wallet-option-qorex").waitFor({ timeout: 10_000 });
  const dialogColors = await walletDialog.evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    color: getComputedStyle(element).color,
  }));
  assert.ok(!/255,\s*255,\s*255/.test(dialogColors.background), "wallet modal should use the dark OwoVest surface");
  assert.ok(!/0,\s*0,\s*0/.test(dialogColors.color), "wallet modal text should remain light on the dark surface");
  await captureUi(page, "desktop-wallet-connect");

  await context.close();
}

async function checkMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("mobile: " + error.message));
  await stubDianaRpc(page);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  await captureUi(page, "mobile-home");

  assert.equal(await page.locator(".mobile-nav").isVisible(), true, "mobile navigation should be visible");
  assert.equal(await page.locator(".network-indicator").isVisible(), true, "network status should remain visible on mobile");
  assert.equal(await page.locator(".network-indicator-compact").isVisible(), true, "mobile network status should use its compact label");
  const networkFontSize = await page.locator(".network-indicator").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  assert.ok(networkFontSize >= 9, "mobile network status should remain readable");
  assert.equal(await page.locator(".product-row").count(), 4, "mobile product list should show all savings products");
  assert.equal(await page.locator(".desktop-nav").isVisible(), false, "desktop navigation should be hidden");
  await page.locator(".mobile-nav").getByRole("button", { name: "Demo" }).click();
  await page.getByRole("heading", { name: "Explore OwoVest" }).waitFor();
  await page.getByRole("button", { name: /Start with 250 QOR/ }).click();
  await page.getByRole("heading", { name: "Your demo wallet" }).waitFor();
  assert.equal(await page.locator(".demo-product-row").count(), 4);
  const mobileDemoInputSize = await page.locator(".demo-product-row").first().evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  assert.ok(mobileDemoInputSize >= 12, "mobile product choices should remain readable");
  await page.locator(".demo-product-row").first().click();
  await page.getByRole("heading", { name: "OwoFlex" }).waitFor();
  const mobileAmountSize = await page.getByLabel("Amount to add").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  assert.ok(mobileAmountSize >= 16, "mobile demo inputs should use 16px text to avoid browser zoom");
  const mobileActionHeight = await page.getByRole("button", { name: /Review deposit/ }).evaluate((element) => element.getBoundingClientRect().height);
  assert.ok(mobileActionHeight >= 44, "mobile demo primary action should meet the 44px touch target");
  await captureUi(page, "mobile-demo-product");
  await page.getByRole("button", { name: "All products" }).click();
  await captureUi(page, "mobile-demo-dashboard");
  const demoDimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  assert.ok(demoDimensions.content <= demoDimensions.viewport + 1, "mobile demo overflows horizontally: " + JSON.stringify(demoDimensions));
  await page.locator(".mobile-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Your savings", exact: true }).waitFor();
  await page.locator(".workspace-empty-state").getByRole("heading", { name: "Connect to load your vaults." }).waitFor();
  await captureUi(page, "mobile-savings");

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(
    dimensions.content <= dimensions.viewport + 1,
    "mobile layout overflows horizontally: " + JSON.stringify(dimensions),
  );

  await page.locator(".mobile-nav").getByRole("button", { name: "Activity" }).click();
  await page.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  await page.locator(".workspace-empty-state").getByRole("heading", { name: "Connect to load your history." }).waitFor();
  await captureUi(page, "mobile-activity");
  await page.locator(".mobile-nav").getByRole("button", { name: "Security" }).click();
  await page.getByRole("heading", { name: "Security", exact: true }).waitFor();
  await captureUi(page, "mobile-security");

  await context.close();
}

async function checkResponsiveViewports(browser) {
  for (const width of [320, 360, 390, 768, 1280]) {
    const isMobile = width <= 430;
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(`viewport-${width}: ${error.message}`));
    await stubDianaRpc(page);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();

    const layout = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      icons: document.querySelectorAll("svg.owovest-icon").length,
      overflowing: Array.from(document.querySelectorAll("body *"))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            className: String(element.className || ""),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          };
        })
        .filter((element) => element.left < -1 || element.right > window.innerWidth + 1)
        .slice(0, 8),
    }));
    assert.ok(
      layout.content <= layout.viewport + 1,
      `horizontal overflow at ${width}px: ${JSON.stringify(layout)}`,
    );
    assert.ok(layout.icons >= 6, `shared SVG icon system did not render at ${width}px`);
    assert.equal(await page.locator(".product-row").count(), 4, `product rows should remain visible at ${width}px`);

    if (isMobile) {
      assert.equal(await page.locator(".mobile-nav").isVisible(), true);
      assert.equal(await page.locator(".network-indicator").isVisible(), true, `network status should remain visible at ${width}px`);
      const statusSize = await page.locator(".network-indicator").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
      assert.ok(statusSize >= 9, `network status should remain readable at ${width}px`);
      const navHeights = await page.locator(".mobile-nav button").evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height));
      assert.ok(navHeights.length === 5 && navHeights.every((height) => height >= 44), `mobile navigation targets should be at least 44px at ${width}px`);
    }
    if (width === 320) await captureUi(page, "mobile-320-home");
    if (width <= 430) {
      assert.equal(
        await page.locator(".network-indicator-compact").isVisible(),
        true,
        "compact Diana/testnet status should remain visible on narrow phones",
      );
    }
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await checkDesktop(browser);
    await checkMobile(browser);
    await checkResponsiveViewports(browser);
    assert.deepEqual(pageErrors, [], "browser runtime errors were reported");
    process.stdout.write("OwoVest browser smoke tests passed (desktop + mobile).\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  process.stderr.write(String(error.stack || error) + "\n");
  process.exitCode = 1;
});
