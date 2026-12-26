const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../analytics.js"), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox);
const analytics = sandbox.window.FitnessAnalytics;

test("formula parser evaluates arithmetic with precedence", () => {
  const ast = analytics.parseFormula("weightKg * reps + 2", ["weightKg", "reps"]);
  assert.equal(analytics.evaluate(ast, { weightKg: 20, reps: 5 }), 102);
});
test("formula parser rejects unknown fields and arbitrary JavaScript", () => {
  assert.throws(() => analytics.parseFormula("window.location", ["weightKg"]));
  assert.throws(() => analytics.parseFormula("weightKg.constructor()", ["weightKg"]));
});
test("division by zero and missing fields return null", () => {
  const ast = analytics.parseFormula("weightKg / reps", ["weightKg", "reps"]);
  assert.equal(analytics.evaluate(ast, { weightKg: 10, reps: 0 }), null);
  assert.equal(analytics.evaluate(ast, { weightKg: 10, reps: null }), null);
});
test("nested AND and OR filters are evaluated explicitly", () => {
  const filter = { type: "group", logic: "AND", children: [
    { type: "group", logic: "OR", children: [
      { field: "exercise", op: "eq", value: "Squat" },
      { field: "exercise", op: "eq", value: "Bench" }
    ]},
    { field: "reps", op: "gte", value: 5 }
  ]};
  assert.equal(analytics.matches(filter, { exercise: "Bench", reps: 8 }), true);
  assert.equal(analytics.matches(filter, { exercise: "Deadlift", reps: 8 }), false);
  assert.equal(analytics.matches(filter, { exercise: "Squat", reps: 2 }), false);
});
test("week buckets begin on ISO Monday", () => {
  assert.equal(analytics.bucket("2026-01-07", "week"), "2026-01-05");
});
test("query applies OR filters, period-independent grouping and ignores warmups", () => {
  const result = analytics.runQuery({
    template: "line", dimension: "date", metric: "weightKg", aggregation: "max",
    bucket: "week", period: "all", exercise: "", category: "", min: "",
    filterLogic: "OR", filterTree: { type: "group", logic: "OR", children: [
      { field: "exercise", op: "eq", value: "Squat" },
      { field: "exercise", op: "eq", value: "Bench" }
    ] }
  }, [
    { date: "2026-01-05", exercise: "Squat", weightKg: 80, warmup: false },
    { date: "2026-01-06", exercise: "Bench", weightKg: 50, warmup: false },
    { date: "2026-01-07", exercise: "Deadlift", weightKg: 120, warmup: false },
    { date: "2026-01-08", exercise: "Squat", weightKg: 40, warmup: true }
  ], [{id:"exercise",type:"string"},{id:"weightKg",type:"number"}]);
  assert.equal(result.filtered, 2);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].value, 80);
});
test("query supports safe per-record formulas", () => {
  const result = analytics.runQuery({
    template: "kpi", dimension: "date", metric: "weightKg", aggregation: "sum",
    bucket: "week", period: "all", formula: "weightKg * reps",
    exercise: "", category: "", min: ""
  }, [{ date: "2026-01-05", weightKg: 20, reps: 5, warmup: false }]);
  assert.equal(result.value, 100);
});

test("date filters compare ISO calendar dates lexicographically", () => {
  const filter = { field: "date", op: "gt", value: "2026-03-10" };
  assert.equal(analytics.matches(filter, { date: "2026-03-11" }), true);
  assert.equal(analytics.matches(filter, { date: "2026-03-09" }), false);
});
test("formula units preserve dimensions and reject incompatible addition", () => {
  const fields = [{ id: "weightKg", type: "number", unit: "kg" }, { id: "reps", type: "number", unit: "reps" }];
  const ast = analytics.parseFormula("weightKg * reps", fields.map(f => f.id));
  assert.equal(analytics.inferUnit(ast, fields), "kg·reps");
  assert.throws(() => analytics.inferUnit(analytics.parseFormula("weightKg + reps", fields.map(f => f.id)), fields), /Unités incompatibles/);
});
test("aggregate formulas evaluate within the filtered group", () => {
  const result = analytics.runQuery({
    template: "kpi", metric: "weightKg", aggregation: "sum", period: "all",
    formula: "sum(weightKg) / count(reps)", exercise: "", category: "", min: ""
  }, [
    { date: "2026-03-01", weightKg: 20, reps: 5, warmup: false },
    { date: "2026-03-02", weightKg: 30, reps: 10, warmup: false }
  ], [{ id: "weightKg", type: "number", unit: "kg" }, { id: "reps", type: "number", unit: "reps" }]);
  assert.equal(result.value, 25);
});
test("typed filters support IN, BETWEEN and empty checks", () => {
  const fields = [
    { id: "exercise", type: "string" },
    { id: "weightKg", type: "number" },
    { id: "date", type: "date" }
  ];
  const tree = { type: "group", logic: "AND", children: [
    { field: "exercise", op: "in", value: ["Squat", "Bench"] },
    { field: "weightKg", op: "between", value: [20, 100] },
    { field: "date", op: "between", value: ["2026-01-01", "2026-12-31"] }
  ] };
  assert.doesNotThrow(() => analytics.validateFilter(tree, fields));
  assert.equal(analytics.matches(tree, { exercise: "Bench", weightKg: 60, date: "2026-06-01" }), true);
  assert.equal(analytics.matches({ field: "exercise", op: "isEmpty" }, { exercise: null }), true);
});

test("formula aggregates respect field-specific aggregation rules", () => {
  const fields = [
    { id: "weightKg", type: "number", label: "Poids", unit: "kg", aggregations: ["avg", "min", "max", "count", "countDistinct"] },
    { id: "reps", type: "number", label: "Répétitions", unit: "reps", aggregations: ["sum", "avg", "min", "max", "count", "countDistinct"] }
  ];
  const rawWeightSum = analytics.parseFormula("sum(weightKg)", ["weightKg"]);
  assert.throws(() => analytics.validateFormula(rawWeightSum, fields), /Agrégation sum non autorisée/);
  const disguisedWeightSum = analytics.parseFormula("sum(weightKg * 1)", ["weightKg"]);
  assert.throws(() => analytics.validateFormula(disguisedWeightSum, fields), /somme de poids brut/);
  const workVolume = analytics.parseFormula("sum(weightKg * reps)", ["weightKg", "reps"]);
  assert.equal(analytics.validateFormula(workVolume, fields), true);
  assert.equal(analytics.inferUnit(workVolume, fields), "kg·reps");
  assert.equal(analytics.evaluate(workVolume, {}, [{ weightKg: 20, reps: 5 }, { weightKg: 30, reps: 10 }]), 400);
});

test("query supports multiple selected exercises as a single IN filter", () => {
  const result = analytics.runQuery({
    template: "kpi", metric: "reps", aggregation: "sum", period: "all",
    exercises: ["Squat", "Bench"], exercise: "", category: "", min: ""
  }, [
    { date: "2026-03-01", exercise: "Squat", reps: 5, warmup: false },
    { date: "2026-03-02", exercise: "Bench", reps: 8, warmup: false },
    { date: "2026-03-03", exercise: "Deadlift", reps: 12, warmup: false },
    { date: "2026-03-04", exercise: "Squat", reps: 2, warmup: true }
  ], [{ id: "exercise", type: "string" }, { id: "reps", type: "number" }]);
  assert.equal(result.filtered, 2);
  assert.equal(result.value, 13);
});
test("legacy single-exercise widget configuration remains compatible", () => {
  const result = analytics.runQuery({
    template: "kpi", metric: "reps", aggregation: "sum", period: "all",
    exercise: "Squat", category: "", min: ""
  }, [
    { date: "2026-03-01", exercise: "Squat", reps: 5, warmup: false },
    { date: "2026-03-02", exercise: "Bench", reps: 8, warmup: false }
  ], [{ id: "exercise", type: "string" }, { id: "reps", type: "number" }]);
  assert.equal(result.filtered, 1);
  assert.equal(result.value, 5);
});
