// FITNESS — PROGRESSION GLOBALE (widget adaptatif)
// Indice base 100 : évolution des répétitions par série, à charge identique.

const RAW = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
async function remote(path) {
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.libraryDirectory(), "repo-" + path.split("/").join("_"));
  if (fm.fileExists(cache)) return fm.readString(cache);
  const req = new Request(RAW + path + "?t=" + Date.now());
  const content = await req.loadString();
  if (req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode + " : " + path);
  fm.writeString(cache, content);
  return content;
}
async function mod(path) {
  const m = { exports: {} };
  new Function("module", "exports", await remote(path))(m, m.exports);
  return m.exports;
}
async function json(path) { return JSON.parse(await remote(path)); }

const C = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345"),
  cyan: new Color("#00D2FF"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9F1C"),
  card: new Color("#161124")
};

// Même gabarit que les widgets de progression par palier.
const W = 306;
const H = 94;

function drawProgress(values, weekLabels) {
  const s = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(W * s, H * s);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  const points = values.map((value, index) => ({ value: Number(value), index }))
    .filter(p => valueIsNumber(p.value));
  if (!points.length) return ctx.getImage();

  // Échelle verticale avec 3 à 4 graduations, comme Progression biceps.
  const vals = points.map(p => p.value).concat([100]);
  const span = Math.max(...vals) - Math.min(...vals);
  const step = [1, 2, 5, 10, 20, 50].find(n => span / n <= 3) || 50;
  const lo = Math.floor(Math.min(...vals) / step) * step;
  let hi = Math.ceil(Math.max(...vals) / step) * step;
  if (hi === lo) hi += step;

  const left = 20 * s, right = 6 * s, top = 5 * s, bottom = 12 * s;
  const plotW = W * s - left - right;
  const plotH = H * s - top - bottom;
  const xOf = i => left + (values.length <= 1 ? plotW / 2 : i / (values.length - 1) * plotW);
  const yOf = v => top + plotH - (v - lo) / (hi - lo) * plotH;

  // Grille horizontale et graduations de l'axe vertical.
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedRight();
  for (let v = lo; v <= hi; v += step) {
    const y = yOf(v);
    const line = new Path();
    line.move(new Point(left, y));
    line.addLine(new Point(left + plotW, y));
    ctx.addPath(line);
    ctx.setStrokeColor(v === lo ? C.muted : C.border);
    ctx.setLineWidth(0.6 * s);
    ctx.strokePath();
    ctx.drawTextInRect(String(v), new Rect(0, y - 4 * s, left - 4 * s, 8 * s));
  }

  // Référence 100 : discrète mais identifiable.
  const base = new Path();
  base.move(new Point(left, yOf(100)));
  base.addLine(new Point(left + plotW, yOf(100)));
  ctx.addPath(base);
  ctx.setStrokeColor(C.cyan);
  ctx.setLineWidth(0.8 * s);
  ctx.strokePath();

  // Courbe : ne relie pas les semaines séparées par une absence de données.
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (b.index !== a.index + 1) continue;
    const path = new Path();
    path.move(new Point(xOf(a.index), yOf(a.value)));
    path.addLine(new Point(xOf(b.index), yOf(b.value)));
    ctx.addPath(path);
    ctx.setStrokeColor(C.cyan);
    ctx.setLineWidth(2.2 * s);
    ctx.strokePath();
  }
  points.forEach((p, i) => {
    const last = i === points.length - 1;
    const r = (last ? 2.4 : 1.8) * s;
    if (last) {
      ctx.setFillColor(C.bg);
      ctx.fillEllipse(new Rect(xOf(p.index) - r - s, yOf(p.value) - r - s, (r + s) * 2, (r + s) * 2));
    }
    ctx.setFillColor(C.cyan);
    ctx.fillEllipse(new Rect(xOf(p.index) - r, yOf(p.value) - r, r * 2, r * 2));
  });

  // Six repères hebdomadaires fixes, répartis sur les 20 semaines.
  // Les clés sont des dates de lundi ISO : on calcule le vrai numéro de semaine ISO.
  const tickCount = Math.min(6, values.length);
  const labelIndices = [];
  for (let i = 0; i < tickCount; i++) {
    const index = tickCount === 1 ? 0 : Math.round(i * (values.length - 1) / (tickCount - 1));
    if (!labelIndices.includes(index)) labelIndices.push(index);
  }
  const isoWeek = key => {
    const d = new Date(String(key) + "T12:00:00");
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const first = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7);
  };
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedCenter();
  const boxW = 26 * s;
  labelIndices.forEach(index => {
    const key = String((weekLabels || [])[index] || "");
    const label = key ? "S" + String(isoWeek(key)).padStart(2, "0") : "";
    const x = Math.min(Math.max(xOf(index) - boxW / 2, 0), W * s - boxW);
    ctx.drawTextInRect(label, new Rect(x, H * s - 9 * s, boxW, 9 * s));
  });
  return ctx.getImage();
}
function valueIsNumber(v) { return v !== null && v !== undefined && Number.isFinite(Number(v)); }

function buildWidget(values, weekLabels) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 16, 12, 16);

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const valid = values.filter(valueIsNumber);
  const latest = valid.length ? Number(valid[valid.length - 1]) : null;
  const delta = latest !== null ? latest - 100 : null;

  // Même placement du titre et de la légende que Progression biceps.
  const title = body.addText("Progression");
  title.font = Font.boldSystemFont(14);
  title.textColor = C.white;
  body.addSpacer(2);

  const legend = body.addStack();
  legend.centerAlignContent();
  const dot = legend.addStack();
  dot.size = new Size(6, 6);
  dot.cornerRadius = 3;
  dot.backgroundColor = C.cyan;
  legend.addSpacer(3);
  const label = legend.addText("RENFORCEMENT · BASE 100");
  label.font = Font.semiboldSystemFont(9);
  label.textColor = C.cyan;
  legend.addSpacer();
  if (latest !== null) {
    const score = legend.addText(Math.round(latest) + " · " + (delta >= 0 ? "+" : "") + Math.round(delta) + " pts");
    score.font = Font.semiboldSystemFont(9);
    score.textColor = delta >= 0 ? C.green : C.orange;
    score.rightAlignText();
  }

  body.addSpacer(8);
  const img = body.addImage(drawProgress(values, weekLabels));
  img.imageSize = new Size(W, H);

  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  return w;
}

async function main() {
  const [dataMod, engine, cfg, source] = await Promise.all([
    mod("shared/FitNotesData.js"),
    mod("shared/SportMuscles.js"),
    json("shared/config/muscles.json"),
    json("shared/config/source.json")
  ]);
  const table = await dataMod.load(source.bookmark);
  const d = new Date();
  const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const count = 20;
  const series = engine.weeklyProgress(table, cfg, today, count);
  const weeks = Object.keys(series).sort();
  const values = weeks.map(week => series[week]);
  const widget = buildWidget(values, weeks);
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
}
try {
  if (config.runsInApp) App.close();
  await main();
} catch (error) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  const title = w.addText("ERREUR PROGRESSION");
  title.font = Font.boldSystemFont(11);
  title.textColor = C.orange;
  const message = w.addText(String(error.message || error));
  message.font = Font.systemFont(8);
  message.textColor = C.white;
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentSmall();
}
Script.complete();
