const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "../../../");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const dashboard = fs.readFileSync(path.join(__dirname, "../../index.html"), "utf8");

test("FitNotes workbook is the automatic source of truth", () => {
  assert.match(app, /fetch\("\.\.\/\.\.\/data\/Data\.xlsx"/);
  assert.match(app, /window\.FitNotesData\?\.parseWorkbook/);
  assert.doesNotMatch(app, /async function parseXLSX/);
  assert.match(app, /id:"github-data"/);
  assert.match(html, /data\/Data\.xlsx/);
  assert.match(html, /\.\.\/\.\.\/shared\/FitNotesData\.js/);
});
test("the Studio does not request manual XLSX or CSV uploads", () => {
  assert.doesNotMatch(html, /type="file"[^>]*accept="[^"]*\.(xlsx|csv)/i);
  assert.doesNotMatch(html, /type="file"[^>]*accept="\.xlsx/i);
});
test("the only file restore control is for a JSON configuration backup", () => {
  assert.match(html, /accept="\.json,application\/json"/);
  assert.match(html, /Restaurer sauvegarde/);
});
test("GitHub source changes invalidate the local cache by SHA-256", () => {
  assert.match(app, /crypto\.subtle\.digest\("SHA-256",buffer\)/);
  assert.match(app, /cached\.sourceVersion!==sourceVersion/);
});

test("existing web dashboard links to the Widget Builder", () => {
  assert.match(dashboard, /href="widget-builder\//);
});
