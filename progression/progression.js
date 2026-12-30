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

  // Chaque semaine occupe un emplacement fixe, même sans séance.
  const valid = values.map((value, index) => ({ value, index }))
    .filter(p => valueIsNumber(p.value));
  if (!valid.length) return ctx.getImage();

  // On retire la référence 100 : le tracé représente l'écart en %,
  // mais l'échelle reste volontairement invisible pour privilégier la tendance.
  const deltas = valid.map(p => Number(p.value) - 100);
  const low = Math.min(0, ...deltas);
  const high = Math.max(0, ...deltas);
  const span = Math.max(high - low, 10);
  const pad = span * 0.12;
  const minY = low - pad;
  const maxY = high + pad;

  const left = 2 * s, right = 3 * s, top = 7 * s, bottom = 13 * s;
  const plotW = W * s - left - right;
  const plotH = H * s - top - bottom;
  const xOf = i => left + (values.length <= 1 ? plotW / 2 : i / (values.length - 1) * plotW);
  const yOf = v => top + plotH - (v - minY) / (maxY - minY) * plotH;

  // Courbe cyan, avec une interruption réelle lorsqu'une semaine est vide.
  for (let i = 1; i < valid.length; i++) {
    const p = valid[i - 1], q = valid[i];
    if (q.index !== p.index + 1) continue;
    const line = new Path();
    line.move(new Point(xOf(p.index), yOf(Number(p.value) - 100)));
    line.addLine(new Point(xOf(q.index), yOf(Number(q.value) - 100)));
    ctx.addPath(line);
    ctx.setStrokeColor(C.cyan);
    ctx.setLineWidth(2.4 * s);
    ctx.strokePath();
  }

  valid.forEach((p, i) => {
    const last = i === valid.length - 1;
    const r = (last ? 2.8 : 1.7) * s;
    const x = xOf(p.index), y = yOf(Number(p.value) - 100);
    if (last) {
      ctx.setFillColor(C.bg);
      ctx.fillEllipse(new Rect(x - r - s, y - r - s, (r + s) * 2, (r + s) * 2));
    }
    ctx.setFillColor(C.cyan);
    ctx.fillEllipse(new Rect(x - r, y - r, r * 2, r * 2));
  });

  // Repères hebdomadaires : mêmes espacements réguliers que le graphique Volume.
  const tickCount = Math.min(6, values.length);
  const labelIndices = [];
  for (let i = 0; i < tickCount; i++) {
    const index = tickCount === 1 ? 0 : Math.round(i * (values.length - 1) / (tickCount - 1));
    if (!labelIndices.includes(index)) labelIndices.push(index);
  }
  const isoWeek = key => {
    const date = new Date(String(key) + "T12:00:00");
    date.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
    const first = new Date(date.getFullYear(), 0, 4);
    return 1 + Math.round(((date - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7);
  };
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedCenter();
  const boxW = 26 * s;
  labelIndices.forEach(index => {
    const key = String((weekLabels || [])[index] || "");
    if (!key) return;
    const label = "S" + String(isoWeek(key)).padStart(2, "0");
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

  // Comparaison de deux fenêtres de trois semaines renseignées.
  // Le pourcentage exprime la variation récente de l'indice de répétitions,
  // pas une variation de force ni la progression cumulée depuis le début.
  const recent = values.filter(valueIsNumber).slice(-3).map(Number);
  const previous = values.filter(valueIsNumber).slice(-6, -3).map(Number);
  let trend = null;
  if (recent.length === 3 && previous.length === 3) {
    const avgRecent = recent.reduce((sum, value) => sum + value, 0) / 3;
    const avgPrevious = previous.reduce((sum, value) => sum + value, 0) / 3;
    if (avgPrevious > 0) trend = (avgRecent / avgPrevious - 1) * 100;
  }

  const header = body.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText("Progression");
  title.font = Font.boldSystemFont(14);
  title.textColor = C.white;
  titleCol.addSpacer(2);
  const subtitle = titleCol.addText("RÉPÉTITIONS À CHARGE IDENTIQUE");
  subtitle.font = Font.semiboldSystemFont(8);
  subtitle.textColor = C.muted;
  header.addSpacer();

  const badge = header.addStack();
  badge.layoutVertically();
  badge.rightAlignContent();
  if (trend === null) {
    const status = badge.addText("EN COURS");
    status.font = Font.boldSystemFont(9);
    status.textColor = C.muted;
    const caption = badge.addText("3 sem. + 3 sem.");
    caption.font = Font.semiboldSystemFont(7);
    caption.textColor = C.muted;
  } else {
    const stable = Math.abs(trend) < 1;
    const up = trend >= 1;
    const symbol = stable ? "→" : (up ? "↗" : "↘");
    const status = badge.addText(symbol + " " + (trend > 0 ? "+" : "") + trend.toFixed(1).replace(".", ",") + "%");
    status.font = Font.boldSystemFont(16);
    status.textColor = stable ? C.muted : (up ? C.green : C.orange);
    const caption = badge.addText("TENDANCE · 3 SEM.");
    caption.font = Font.semiboldSystemFont(7);
    caption.textColor = C.muted;
  }

  body.addSpacer(7);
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
