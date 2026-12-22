// Variables used by Scriptable.
// icon-color: pink; icon-glyph: chart-line;

// ============================================================
// FITNOTES - PROGRESSION HAUT DU CORPS
// Moyenne des 4 meilleures séries de la séance, au lest choisi.
// ============================================================

// ---------- RÉGLAGES ----------
const WEIGHT = 20;     // lest en kg
const SETS = 4;        // séries moyennées
const SESSIONS = 12;   // séances affichées
const DATE_TICKS = 6;  // nombre de dates affichées en abscisse
const EXERCISES = [
  { title: "TRACTIONS", regex: /^pull-?up( x(?!1$)\d+)?$/i,                color: "#00CFFF" },
  { title: "DIPS",      regex: /^dips?( x(?!1$)\d+)?$/i,                   color: "#FF2E93" },
  { title: "POMPES",    regex: /^push-?up (normal|large)( x(?!1$)\d+)?$/i, color: "#FFB020" }
];

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345"),
  pink: new Color("#FF007F"),
  pinkLight: new Color("#FF70C5")
};

// ---------- CHARGEMENT (même principe que tes autres widgets) ----------
async function fetchRepo(path) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  if (local.fileExists(cache)) return local.readString(cache);
  const request = new Request(RAW_BASE + path + "?t=" + Date.now());
  const text = await request.loadString();
  if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
  local.writeString(cache, text);
  return text;
}

async function importRemote(path) {
  const module = { exports: {} };
  new Function("module", "exports", await fetchRepo(path))(module, module.exports);
  return module.exports;
}

// ---------- DONNÉES ----------
const num = v => Number(String(v).replace(",", "."));
const fmt = v => v.toFixed(1).replace(".", ",");

async function getData() {
  const source = JSON.parse(await fetchRepo("shared/config/source.json"));
  const data = await importRemote("shared/FitNotesData.js");
  const { headers, rows } = await data.load(source.bookmark);

  const col = n => headers.findIndex(h => String(h).trim().toLowerCase() === n.toLowerCase());
  const iDate = col("Date"), iEx = col("Exercise"), iW = col("Weight (kg)"), iReps = col("Reps"), iWarm = col("Is Warmup");
  if ([iDate, iEx, iW, iReps].some(i => i < 0)) throw new Error("Colonnes FitNotes manquantes");

  const d = new Date();
  const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  return EXERCISES.map(ex => {
    const byDay = {};
    for (const row of rows) {
      if (!ex.regex.test(String(row[iEx] || "").trim())) continue;
      if (iWarm >= 0 && ["1", "true"].includes(String(row[iWarm]).toLowerCase())) continue;
      const date = String(row[iDate] || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) continue;
      const reps = Math.floor(num(row[iReps]));
      if (!(reps > 0) || Math.abs(num(row[iW]) - WEIGHT) > 0.01) continue;
      (byDay[date] = byDay[date] || []).push(reps);
    }
    const history = Object.keys(byDay).sort()
      .filter(date => byDay[date].length >= SETS)
      .map(date => {
        const top = byDay[date].sort((a, b) => b - a).slice(0, SETS);
        return { date, t: new Date(date + "T12:00:00").getTime(), avg: top.reduce((a, b) => a + b, 0) / SETS };
      })
      .slice(-SESSIONS);
    const last = history[history.length - 1];
    return { title: ex.title, color: new Color(ex.color), history, current: last ? last.avg : null };
  });
}

// ---------- GRAPHIQUE ----------
function drawChart(series, width, height) {
  const s = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * s, height * s);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  const points = series.flatMap(x => x.history);
  if (!points.length) return ctx.getImage();

  const vals = points.map(p => p.avg);
  const step = Math.max(...vals) - Math.min(...vals) > 15 ? 10 : 5;
  let lo = Math.floor(Math.min(...vals) / step) * step;
  let hi = Math.ceil(Math.max(...vals) / step) * step;
  if (hi === lo) hi += step;

  const t0 = Math.min(...points.map(p => p.t));
  const t1 = Math.max(...points.map(p => p.t));
  const left = 20 * s, right = 6 * s, top = 5 * s, bottom = 12 * s;
  const W = width * s - left - right;
  const H = height * s - top - bottom;
  const xOf = t => left + (t1 === t0 ? W / 2 : (t - t0) / (t1 - t0) * W);
  const yOf = v => top + H - (v - lo) / (hi - lo) * H;

  // Grille + échelle
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedRight();
  for (let v = lo; v <= hi; v += step) {
    const y = yOf(v);
    const line = new Path();
    line.move(new Point(left, y));
    line.addLine(new Point(left + W, y));
    ctx.addPath(line);
    ctx.setStrokeColor(v === lo ? C.muted : C.border);
    ctx.setLineWidth(0.6 * s);
    ctx.strokePath();
    ctx.drawTextInRect(String(v), new Rect(0, y - 4 * s, left - 4 * s, 8 * s));
  }

  // Courbes
  series.forEach(ex => {
    const pts = ex.history.map(h => new Point(xOf(h.t), yOf(h.avg)));
    if (pts.length > 1) {
      const path = new Path();
      path.move(pts[0]);
      pts.slice(1).forEach(p => path.addLine(p));
      ctx.addPath(path);
      ctx.setStrokeColor(ex.color);
      ctx.setLineWidth(1.8 * s);
      ctx.strokePath();
    }
    pts.forEach((p, i) => {
      const r = (i === pts.length - 1 ? 3 : 1.8) * s;
      if (i === pts.length - 1) {
        ctx.setFillColor(C.bg);
        ctx.fillEllipse(new Rect(p.x - r - s, p.y - r - s, (r + s) * 2, (r + s) * 2));
      }
      ctx.setFillColor(ex.color);
      ctx.fillEllipse(new Rect(p.x - r, p.y - r, r * 2, r * 2));
    });
  });

  // Dates : DATE_TICKS repères répartis régulièrement sur la plage de données
  const label = t => {
    const d = new Date(t);
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
  };
  const yText = height * s - 9 * s;
  const boxW = 30 * s;
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedCenter();
  const count = t1 > t0 ? DATE_TICKS : 1;
  let previous = "";
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? t0 : t0 + (t1 - t0) * i / (count - 1);
    const text = label(t);
    if (text === previous) continue;   // plage courte : pas de doublon
    previous = text;
    // Texte centré sur son repère, sans dépasser du widget
    const x = Math.min(Math.max(xOf(t) - boxW / 2, 0), width * s - boxW);
    ctx.drawTextInRect(text, new Rect(x, yText, boxW, 9 * s));
  }
  return ctx.getImage();
}

// ---------- WIDGET ----------
function buildWidget(series) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 16, 12, 16);

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  // En-tête : titre + valeurs actuelles, badge du lest à droite
  const header = body.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();

  const title = titleCol.addText("Progression haut du corps");
  title.font = Font.boldSystemFont(14);
  title.textColor = C.white;
  titleCol.addSpacer(2);

  const legend = titleCol.addStack();
  legend.centerAlignContent();
  series.forEach((ex, i) => {
    if (i > 0) legend.addSpacer(8);
    const dot = legend.addStack();
    dot.size = new Size(6, 6);
    dot.cornerRadius = 3;
    dot.backgroundColor = ex.color;
    legend.addSpacer(4);
    const t = legend.addText(ex.title + " " + (ex.current === null ? "–" : fmt(ex.current)));
    t.font = Font.semiboldSystemFont(9.5);
    t.textColor = ex.color;
  });

  header.addSpacer();
  const badge = header.addStack();
  badge.backgroundColor = C.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);
  badge.borderColor = C.border;
  badge.borderWidth = 1;
  const bt = badge.addText("+" + WEIGHT + " kg");
  bt.font = Font.boldSystemFont(9);
  bt.textColor = C.pink;

  body.addSpacer(8);
  const img = body.addImage(drawChart(series, 306, 94));
  img.imageSize = new Size(306, 94);

  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  return w;
}

async function main() {
  if (config.runsInApp) App.close();
  let widget;
  try {
    widget = buildWidget(await getData());
  } catch (error) {
    console.error(error);
    widget = new ListWidget();
    widget.backgroundColor = C.bg;
    const t = widget.addText("ERREUR PROGRESSION");
    t.font = Font.boldSystemFont(12);
    t.textColor = C.pink;
    const m = widget.addText(String(error.message || error));
    m.font = Font.systemFont(10);
    m.textColor = C.white;
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
  Script.complete();
}

await main();