const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const code=fs.readFileSync(require("node:path").join(__dirname,"../templates.js"),"utf8");
const sandbox={window:{}};vm.runInNewContext(code,sandbox);
const registry=sandbox.window.FitnessTemplates;
const fields=[{id:"date",type:"date"},{id:"exercise",type:"string"},{id:"weightKg",type:"number"}];
test("all required templates are registered",()=>{assert.equal(registry.list.length,8);for(const id of ["kpi","line","area","bar","stacked-bar","donut","heatmap","table"])assert.ok(registry.list.some(x=>x.id===id));});
test("stacked bars require a series dimension",()=>{assert.throws(()=>registry.validate({template:"stacked-bar",dimension:"date",metric:"weightKg",aggregation:"sum"},fields));assert.equal(registry.validate({template:"stacked-bar",dimension:"date",metric:"weightKg",seriesDimension:"exercise",aggregation:"sum"},fields),true);});
test("time series and heatmap require the date dimension",()=>{assert.throws(()=>registry.validate({template:"line",dimension:"exercise",metric:"weightKg",aggregation:"sum"},fields));assert.throws(()=>registry.validate({template:"heatmap",dimension:"exercise",metric:"weightKg",aggregation:"sum"},fields));});

test("daily sport metrics cannot be grouped by individual exercise rows", () => {
  const withDaily = [...fields, { id: "sportLoad", type: "number", granularity: "jour" }];
  assert.throws(() => registry.validate({ template: "bar", dimension: "exercise", metric: "sportLoad", aggregation: "sum" }, withDaily), /grain journalier/);
});
test("template manifests reject unsupported aggregations", () => {
  assert.throws(() => registry.validate({ template: "donut", dimension: "exercise", aggregation: "max", metric: "weightKg" }, fields), /Agrégation non autorisée/);
});
test("date templates accept only the date dimension", () => {
  assert.equal(registry.validate({ template: "line", dimension: "date", aggregation: "sum", metric: "weightKg" }, fields), true);
  assert.throws(() => registry.validate({ template: "area", dimension: "exercise", aggregation: "sum", metric: "weightKg" }, fields), /dimension temporelle/);
});

test("metrics must be numeric and dimensions must exist", () => {
  assert.throws(() => registry.validate({ template: "bar", dimension: "exercise", aggregation: "sum", metric: "exercise" }, fields), /mesure doit être numérique/);
  assert.throws(() => registry.validate({ template: "bar", dimension: "missing", aggregation: "sum", metric: "weightKg" }, fields), /Dimension inconnue/);
});
test("stacked series must be categorical", () => {
  const withDate = [...fields, { id: "sportLoad", type: "number", granularity: "jour" }];
  assert.throws(() => registry.validate({ template: "stacked-bar", dimension: "date", aggregation: "sum", metric: "weightKg", seriesDimension: "sportLoad" }, withDate), /champ catégoriel/);
});

test("raw external weight cannot be summed as a performance metric", () => {
  const typed = fields.map(field => field.id === "weightKg" ? { ...field, aggregations: ["avg", "min", "max", "count", "countDistinct"] } : field);
  assert.throws(() => registry.validate({ template: "kpi", dimension: "date", aggregation: "sum", metric: "weightKg" }, typed), /Agrégation non adaptée/);
  assert.equal(registry.validate({ template: "kpi", dimension: "date", aggregation: "avg", metric: "weightKg" }, typed), true);
});
