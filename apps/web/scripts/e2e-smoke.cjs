const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const baseUrl = process.env.OWOVEST_BASE_URL || "http://127.0.0.1:4173";
const pageErrors = [];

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

async function checkDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("desktop: " + error.message));
  await stubDianaRpc(page);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();
  assert.match(await page.title(), /OwoVest/);
  assert.match(await page.locator(".network-indicator").innerText(), /Testnet preview/);
  assert.equal(await page.locator("input, textarea").count(), 0, "public overview should not ask for account details");

  await page.locator(".desktop-nav").getByRole("button", { name: "My savings" }).click();
  await page.getByRole("heading", { name: "Manage your vaults." }).waitFor();
  assert.equal(await page.getByText("Connect your QoreX wallet").count(), 1);
  assert.equal(await page.getByRole("button", { name: "Connect QoreX" }).count(), 2);

  await page.locator(".desktop-nav").getByRole("button", { name: "Activity" }).click();
  await page.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  assert.equal(await page.getByText("Connect your wallet to view its vault activity.").count(), 1);

  await page.locator(".desktop-nav").getByRole("button", { name: "Security" }).click();
  await page.getByRole("heading", { name: "Security", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Wallet connection" }).waitFor();
  await page.getByRole("heading", { name: "Hybrid signing" }).waitFor();
  await page.getByRole("heading", { name: "QoreSeal private note demo" }).waitFor();

  await page.locator(".desktop-nav").getByRole("button", { name: "My savings" }).click();
  await page.getByRole("heading", { name: "Manage your vaults." }).waitFor();
  await page.locator(".topbar").getByRole("button", { name: "Connect QoreX" }).click();
  await page.getByRole("button", { name: "Connect Wallet" }).waitFor({ timeout: 10_000 });

  await context.close();
}

async function checkMobile(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push("mobile: " + error.message));
  await stubDianaRpc(page);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "A clearer way to save." }).waitFor();

  assert.equal(await page.locator(".mobile-nav").isVisible(), true, "mobile navigation should be visible");
  assert.equal(await page.locator(".desktop-nav").isVisible(), false, "desktop navigation should be hidden");
  await page.locator(".mobile-nav").getByRole("button", { name: "Savings" }).click();
  await page.getByRole("heading", { name: "Manage your vaults." }).waitFor();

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
  await page.locator(".mobile-nav").getByRole("button", { name: "Security" }).click();
  await page.getByRole("heading", { name: "Security", exact: true }).waitFor();

  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await checkDesktop(browser);
    await checkMobile(browser);
    assert.deepEqual(pageErrors, [], "browser runtime errors were reported");
    process.stdout.write("OwoVest browser smoke tests passed (desktop + mobile).\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  process.stderr.write(String(error.stack || error) + "\n");
  process.exitCode = 1;
});
