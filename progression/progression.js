// FITNESS — PROGRESSION GLOBALE (petit widget)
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

const W = 218;
const H = 47; // environ la moitié du graphique Volume (94 pt)

function drawProgress(values, weekLabels) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(W * scale, H * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  const valid = values.map((value, index) => ({ value, index }))
    .filter(p => valueIsNumber(p.value));
  if (!valid.length) {
    ctx.setTextColor(C.muted);
    ctx.setFont(Font.systemFont(8 * scale));
    ctx.setTextAlignedCenter();
    ctx.drawTextInRect("Pas encore assez de données", new Rect(0, 15 * scale, W * scale, 14 * scale));
    return ctx.getImage();
  }

  const raw = valid.map(p => p.value).concat([100]);
  const low = Math.min(...raw), high = Math.max(...raw);
  const span = Math.max(high - low, 4);
  const pad = Math.max(2, span * 0.18);
  const min = low - pad, max = high + pad;
  const left = 4 * scale, right = 4 * scale, top = 3 * scale, bottom = 9 * scale;
  const chartW = W * scale - left - right;
  const chartH = H * scale - top - bottom;
  const x = index => left + (values.length <= 1 ? chartW / 2 : index / (values.length - 1) * chartW);
  const y = value => top + (max - value) / (max - min) * chartH;

  // Grille légère et ligne de référence 100 en pointillés.
  [min, (min + max) / 2, max].forEach(v => {
    const line = new Path();
    line.move(new Point(left, y(v)));
    line.addLine(new Point(W * scale - right, y(v)));
    ctx.setStrokeColor(C.border);
    ctx.setLineWidth(0.55 * scale);
    ctx.addPath(line);
    ctx.strokePath();
  });
  const base = new Path();
  base.move(new Point(left, y(100)));
  base.addLine(new Point(W * scale - right, y(100)));
  ctx.setStrokeColor(C.cyan);
  ctx.setLineWidth(0.8 * scale);
  ctx.addPath(base);
  ctx.strokePath();

  // Ne relie que deux semaines consécutives avec des données.
  for (let i = 1; i < valid.length; i++) {
    const a = valid[i - 1], b = valid[i];
    if (b.index !== a.index + 1) continue;
    const line = new Path();
    line.move(new Point(x(a.index), y(a.value)));
    line.addLine(new Point(x(b.index), y(b.value)));
    ctx.setStrokeColor(C.cyan);
    ctx.setLineWidth(1.8 * scale);
    ctx.addPath(line);
    ctx.strokePath();
  }
  valid.forEach((p, i) => {
    const r = i === valid.length - 1 ? 2.4 * scale : 1.6 * scale;
    ctx.setFillColor(C.bg);
    ctx.fillEllipse(new Rect(x(p.index) - r - scale, y(p.value) - r - scale, (r + scale) * 2, (r + scale) * 2));
    ctx.setFillColor(C.cyan);
    ctx.fillEllipse(new Rect(x(p.index) - r, y(p.value) - r, r * 2, r * 2));
  });

  // Repères issus des vraies clés hebdomadaires, avec marges pour éviter toute coupe.
  ctx.setFont(Font.semiboldSystemFont(5.5 * scale));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedCenter();
  const labels = [...new Set([0, Math.floor((values.length - 1) / 2), values.length - 1])];
  labels.forEach(i => {
    const key = String((weekLabels || [])[i] || "");
    const match = key.match(/(?:W|S)?(\\d{1,2})$/i);
    const label = match ? "S" + String(Number(match[1])).padStart(2, "0") : key.slice(-5);
    const labelW = 22 * scale;
    const labelX = Math.max(left, Math.min(x(i) - labelW / 2, W * scale - right - labelW));
    ctx.drawTextInRect(label, new Rect(labelX, H * scale - 8 * scale, labelW, 7 * scale));
  });
  return ctx.getImage();
}
function valueIsNumber(v) { return v !== null && v !== undefined && Number.isFinite(Number(v)); }
function weekNumber(index) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * (7 - index));
  const onejan = new Date(d.getFullYear(), 0, 1);
  return Math.ceil((((d - onejan) / 86400000) + onejan.getDay() + 1) / 7);
}

function buildWidget(values) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(9, 10, 9, 10);

  const valid = values.filter(valueIsNumber);
  const latest = valid.length ? Number(valid[valid.length - 1]) : null;
  const previous = valid.length > 1 ? Number(valid[valid.length - 2]) : null;
  const delta = latest !== null ? latest - 100 : null;

  const header = w.addStack();
  header.centerAlignContent();
  const title = header.addStack();
  title.layoutVertically();
  const name = title.addText("PROGRESSION");
  name.font = Font.boldSystemFont(11);
  name.textColor = C.white;
  const sub = title.addText("RENFORCEMENT · BASE 100");
  sub.font = Font.semiboldSystemFont(6.5);
  sub.textColor = C.muted;
  header.addSpacer();
  if (latest !== null) {
    const value = header.addStack();
    value.layoutVertically();
    value.addSpacer(1);
    const number = value.addText(Math.round(latest).toString());
    number.font = Font.boldSystemFont(14);
    number.textColor = delta >= 0 ? C.green : C.orange;
    number.rightAlignText();
    const change = value.addText((delta >= 0 ? "+" : "") + Math.round(delta) + " pts");
    change.font = Font.semiboldSystemFont(7);
    change.textColor = delta >= 0 ? C.green : C.orange;
    change.rightAlignText();
  } else {
    const noData = header.addText("—");
    noData.font = Font.boldSystemFont(13);
    noData.textColor = C.muted;
  }

  w.addSpacer(5);
  const image = w.addImage(drawProgress(values, weeks));
  image.imageSize = new Size(W, H);
  w.addSpacer(3);
  const foot = w.addStack();
  const left = foot.addText("100 = référence initiale");
  left.font = Font.systemFont(6.5);
  left.textColor = C.muted;
  foot.addSpacer();
  const right = foot.addText("8 dernières semaines");
  right.font = Font.systemFont(6.5);
  right.textColor = C.muted;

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
  const count = 8;
  const series = engine.weeklyProgress(table, cfg, today, count);
  const weeks = Object.keys(series).sort();
  const values = weeks.map(week => series[week]);
  const widget = buildWidget(values);
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentSmall();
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
