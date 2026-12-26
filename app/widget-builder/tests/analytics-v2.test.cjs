const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../analytics.js"),"utf8");
const sandbox={window:{}};vm.runInNewContext(source,sandbox);
const A=sandbox.window.FitnessAnalytics;
const fields=[{id:"date",type:"date"},{id:"exercise",type:"string"},{id:"category",type:"string"},{id:"weightKg",type:"number"},{id:"reps",type:"number"},{id:"warmup",type:"boolean"}];
const records=[
 {date:"2026-01-05",exercise:"Squat",category:"Legs",weightKg:80,reps:5,warmup:false},
 {date:"2026-01-06",exercise:"Bench",category:"Push",weightKg:50,reps:8,warmup:false},
 {date:"2026-01-07",exercise:"Deadlift",category:"Legs",weightKg:120,reps:3,warmup:false},
 {date:"2026-01-08",exercise:"Squat",category:"Legs",weightKg:40,reps:10,warmup:true}
];
test("formula parser respects precedence and blocks arbitrary code",()=>{
 const ast=A.parseFormula("weightKg * reps + 2",["weightKg","reps"]);
 assert.equal(A.evaluate(ast,{weightKg:20,reps:5}),102);
 assert.throws(()=>A.parseFormula("window.location",["weightKg"]));
 assert.throws(()=>A.parseFormula("weightKg.constructor()",["weightKg"]));
});
test("aggregate formulas evaluate once over the query",()=>{
 const q=A.runQuery({template:"kpi",metric:"weightKg",aggregation:"sum",period:"all",formula:"sum(weightKg) / count(reps)"},records,fields);
 assert.equal(q.value,250/3);
});
test("nested AND/OR filters validate and evaluate",()=>{
 const filter={type:"group",logic:"AND",children:[{type:"group",logic:"OR",children:[{field:"exercise",op:"eq",value:"Squat"},{field:"exercise",op:"eq",value:"Bench"}]},{field:"reps",op:"gte",value:5}]};
 A.validateFilter(filter,fields);
 assert.equal(A.matches(filter,records[1]),true);
 assert.equal(A.matches(filter,records[2]),false);
 assert.throws(()=>A.validateFilter({field:"weightKg",op:"contains",value:"8"},fields));
});
test("stacked series group values by category",()=>{
 const q=A.runQuery({template:"stacked-bar",dimension:"date",metric:"weightKg",aggregation:"sum",bucket:"week",period:"all",seriesDimension:"category"},records,fields);
 assert.equal(q.rows.length,1);
 assert.equal(q.rows[0].series.Legs,200);
 assert.equal(q.rows[0].series.Push,50);
});
test("calendar heatmap retains daily date keys and excludes warmups",()=>{
 const q=A.runQuery({template:"heatmap",dimension:"date",metric:"reps",aggregation:"sum",bucket:"month",period:"all"},records,fields);
 assert.equal(JSON.stringify(q.rows.map(x=>x.label)),JSON.stringify(["2026-01-05","2026-01-06","2026-01-07"]));
 assert.equal(q.filtered,3);
});
test("weekly buckets start on ISO Monday",()=>assert.equal(A.bucket("2026-01-07","week"),"2026-01-05"));

test("manual exercise tags include only selected exercises",()=>{
 const q=A.runQuery({template:"kpi",metric:"reps",aggregation:"sum",period:"all",exercises:["Squat","Bench"]},records,fields);
 assert.equal(q.filtered,2);
 assert.equal(q.value,13);
 const none=A.runQuery({template:"kpi",metric:"reps",aggregation:"sum",period:"all",exercises:[]},records,fields);
 assert.equal(none.filtered,0);
});

test("multi-exercise line aggregation stays separate by exercise and session",()=>{
 const data=[
  {date:"2026-01-05",exercise:"Tractions",reps:10,warmup:false},
  {date:"2026-01-05",exercise:"Tractions",reps:8,warmup:false},
  {date:"2026-01-05",exercise:"Pompes",reps:20,warmup:false},
  {date:"2026-01-06",exercise:"Tractions",reps:12,warmup:false},
  {date:"2026-01-06",exercise:"Pompes",reps:30,warmup:false}
 ];
 const q=A.runQuery({template:"line",dimension:"date",metric:"reps",aggregation:"avg",bucket:"day",period:"all",exercises:["Tractions","Pompes"]},data,fields);
 assert.equal(q.rows.length,2);
 assert.deepEqual(Object.keys(q.rows[0].series).sort(),["Pompes","Tractions"]);
 assert.equal(q.rows[0].series.Tractions,9);
 assert.equal(q.rows[0].series.Pompes,20);
 assert.equal(q.rows[1].series.Tractions,12);
 assert.equal(q.rows[1].series.Pompes,30);
});
