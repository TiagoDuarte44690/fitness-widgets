const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../../../shared/FitNotesData.js"), "utf8");

test("shared FitNotes module exposes the same parser to Scriptable and the browser", () => {
  const sandbox = { window: {}, module: { exports: {} } };
  vm.runInNewContext(source, sandbox);
  for (const name of ["load", "importFile", "clearImport", "parseCSV", "parseWorkbook", "normalizeTable"]) {
    assert.equal(typeof sandbox.module.exports[name], "function", "CommonJS export " + name);
    assert.equal(typeof sandbox.window.FitNotesData[name], "function", "browser export " + name);
  }
  assert.equal(sandbox.module.exports.parseWorkbook, sandbox.window.FitNotesData.parseWorkbook);
});
