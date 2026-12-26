const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const code=fs.readFileSync(require("node:path").join(__dirname,"../templates.js"),"utf8");
const sandbox={window:{}};vm.runInNewContext(code,sandbox);
const registry=sandbox.window.FitnessTemplates;
const fields=[{id:"date",type:"date"},{id:"exercise",type:"string"},{id:"weightKg",type:"number",aggregations:["avg","min","max"]}];
test("the builder exposes exactly six simple visualizations",()=>{
 assert.equal(registry.list.length,6);
 for(const id of ["kpi","line","bar","donut","heatmap","table"])assert.ok(registry.list.some(x=>x.id===id));
});
test("all four requested aggregations are supported by each visualization",()=>{
 for(const template of registry.list)for(const aggregation of ["avg","sum","max","min"])assert.ok(template.aggregations.includes(aggregation));
});
test("date visualizations require the date dimension",()=>{
 assert.equal(registry.validate({template:"line",dimension:"date",metric:"weightKg",aggregation:"avg"},fields),true);
 assert.equal(registry.validate({template:"heatmap",dimension:"date",metric:"weightKg",aggregation:"sum"},fields),true);
 assert.throws(()=>registry.validate({template:"line",dimension:"exercise",metric:"weightKg",aggregation:"avg"},fields),/dimension temporelle/);
});
test("exercise visualizations group by the exercise tag",()=>{
 for(const template of ["bar","donut","table"])assert.equal(registry.validate({template,dimension:"exercise",metric:"weightKg",aggregation:"max"},fields),true);
});
test("metrics must be numeric and dimensions must exist",()=>{
 assert.throws(()=>registry.validate({template:"bar",dimension:"exercise",aggregation:"sum",metric:"exercise"},fields),/mesure doit être numérique/);
 assert.throws(()=>registry.validate({template:"bar",dimension:"missing",aggregation:"sum",metric:"weightKg"},fields),/Dimension inconnue/);
});
