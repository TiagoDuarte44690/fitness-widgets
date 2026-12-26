const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
let chromium = null;
try { chromium = require("playwright").chromium; } catch {}

test("browser loads FitNotes, selects exercise tags and saves a simplified widget", { skip: !chromium && "Playwright is not installed" }, async () => {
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
    await page.locator("#add-widget").click();
    await page.locator("#widget-name").fill("Test tags exercices");
    assert.equal(await page.locator("#template-choices [data-template]").count(), 6);
    assert.deepEqual(await page.locator("#aggregation option").allTextContents(), ["Moyenne", "Somme", "Maximum", "Minimum"]);
    assert.equal(await page.locator("#exercise-search").count(), 1);
    await page.locator("#exercise-search").fill("Pull-up x4");
    assert.match(await page.locator("#exercise-suggestions").textContent(), /Pull-up x4/);
    await page.locator("#exercise-search").fill("Dip x4");
    assert.match(await page.locator("#exercise-suggestions").textContent(), /Dip x4/);
    await page.locator("#exercise-suggestions [data-add-exercise]").first().click();
    assert.equal(await page.locator("#exercise-selected .exercise-chip").count(), 1);
    await page.locator("#exercise-search").focus();
    await page.locator("#exercise-search").press("Backspace");
    await page.locator("#exercise-search").press("Delete");
    assert.equal(await page.locator("#exercise-selected .exercise-chip").count(), 1);
    await page.locator("#aggregation").selectOption("sum");
    await page.locator("#save-widget").click();
    await page.waitForSelector(".widget-card");
    assert.match(await page.locator("#dashboard-grid").textContent(), /Test tags exercices/);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".widget-card");
    assert.match(await page.locator("#dashboard-grid").textContent(), /Test tags exercices/);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
