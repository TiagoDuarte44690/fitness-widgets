const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
let chromium = null;
try { chromium = require("playwright").chromium; } catch {}

test("browser loads repository Data.xlsx automatically and saves a widget", { skip: !chromium && "Playwright is not installed" }, async () => {
  const root = path.resolve(__dirname, "../../..");
  const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".json": "application/json" };
  const server = http.createServer((req, res) => {
    let file = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html"); } catch { res.writeHead(404).end(); return; }
    res.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).on("error", () => { if (!res.headersSent) res.writeHead(404).end(); }).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto("http://127.0.0.1:" + server.address().port + "/app/widget-builder/", { waitUntil: "networkidle" });
    await page.waitForFunction(() => /^[1-9]\d* enregistrements$/.test(document.querySelector("#row-count")?.textContent || ""), { timeout: 45000 });
    assert.match(await page.locator("#import-message").textContent(), /Source GitHub synchronisée/);
    assert.equal(await page.locator('input[type="file"]').count(), 1);
    assert.match(await page.locator("#backup-file").getAttribute("accept"), /\.json/);
    await page.locator("#add-widget").click();
    await page.locator("#widget-name").fill("Test E2E FitNotes");
    assert.equal(await page.locator("#aggregation").inputValue(), "avg");
    assert.equal(await page.locator('#aggregation option[value="sum"]').count(), 0);
    await page.locator("#formula").fill("weightKg * reps");
    assert.equal(await page.locator('#aggregation option[value="sum"]').count(), 1);
    await page.locator("#add-filter-group").click();
    assert.equal(await page.locator("#filter-builder .filter-group").count(), 2);
    const nestedGroup = page.locator("#filter-builder .filter-group").nth(1);
    await nestedGroup.locator('[data-filter-action="add-condition"]').click();
    await page.locator("#filter-builder .filter-condition [data-filter-value]").fill("Squat");
    await page.locator("#filter-builder .filter-condition [data-filter-value]").press("Tab");
    await page.waitForFunction(() => document.querySelector("#filter-tree")?.value.includes("Squat"));
    await page.locator("#cancel-builder").click();
    await page.locator("#add-widget").click();
    await page.locator("#widget-name").fill("Test E2E FitNotes");
    assert.equal(await page.locator("#formula").inputValue(), "");
    assert.equal(await page.locator("#filter-builder .filter-group").count(), 1);
    await page.locator("#save-widget").click();
    await page.waitForSelector(".widget-card");
    assert.match(await page.locator("#dashboard-grid").textContent(), /Test E2E FitNotes/);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => /^[1-9]\d* enregistrements$/.test(document.querySelector("#row-count")?.textContent || ""), null, { timeout: 45000 });
    await page.waitForSelector(".widget-card");
    assert.match(await page.locator("#dashboard-grid").textContent(), /Test E2E FitNotes/);
    page.on("dialog", dialog => dialog.accept());
    await page.locator('[data-view="data"]').click();
    await page.locator("#clear-local").click();
    await page.waitForFunction(() => !document.querySelector("#dashboard-grid")?.textContent.includes("Test E2E FitNotes"), null, { timeout: 45000 });
    assert.match(await page.locator("#import-message").textContent(), /Source GitHub synchronisée/);
    assert.doesNotMatch(await page.locator("#dashboard-grid").textContent(), /Test E2E FitNotes/);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
