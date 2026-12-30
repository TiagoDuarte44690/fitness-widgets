// ============================================================
// FITNOTES - MOTEUR DES WIDGETS DE PROGRESSION PAR PALIER
// Pour chaque exercice : le PALIER est la charge de la dernière séance complète.
// On trace la moyenne des SETS meilleures séries (en répétitions) de chaque séance à ce palier.
// Une séance compte si elle a au moins SETS séries à la même charge (échauffements exclus).
// Utilisé par progression/haut.js, progression/biceps.js, etc.
// ============================================================

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345"),
  pink: new Color("#FF007F")
};

const num = v => Number(String(v).replace(",", "."));
const fmt = v => String(Math.round(v * 10) / 10).replace(".", ",");

// ---------- DONNÉES ----------
// table = { headers, rows } ; S = réglages du widget (voir progression/biceps.js)
function getSeries(table, S) {
  const { headers, rows } = table;
  const col = n => headers.findIndex(h => String(h).trim().toLowerCase() === n.toLowerCase());
  const iDate = col("Date"), iEx = col("Exercise"), iW = col("Weight (kg)"), iReps = col("Reps"), iWarm = col("Is Warmup");
  if ([iDate, iEx, iW, iReps].some(i => i < 0)) throw new Error("Colonnes FitNotes manquantes");

  const d = new Date();
  const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  const all = S.exercises.map(ex => {
    // date -> { charge -> [répétitions] }
    const byDay = {};
    for (const row of rows) {
      if (!ex.regex.test(String(row[iEx] || "").trim())) continue;
      if (iWarm >= 0 && ["1", "true"].includes(String(row[iWarm]).toLowerCase())) continue;
      const date = String(row[iDate] || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) continue;   // séances planifiées ignorées
      const reps = Math.floor(num(row[iReps]));
      if (!(reps > 0)) continue;                                           // séries ratées (0 rep) ignorées
      const weight = num(row[iW]) || 0;                                    // 0 = poids du corps
      const day = (byDay[date] = byDay[date] || {});
      (day[weight] = day[weight] || []).push(reps);
    }

    // Une séance = la charge la plus lourde de la journée qui a au moins SETS séries
    const sessions = [];
    for (const date of Object.keys(byDay).sort()) {
      const weights = Object.keys(byDay[date]).map(Number)
        .filter(w => byDay[date][w].length >= S.sets)
        .sort((a, b) => b - a);
      if (!weights.length) continue;
      const weight = weights[0];
      const top = byDay[date][weight].slice().sort((a, b) => b - a).slice(0, S.sets);
      sessions.push({
        date,
        t: new Date(date + "T12:00:00").getTime(),
        weight,
        reps: top.reduce((sum, r) => sum + r, 0) / S.sets
      });
    }

    // Palier actuel = charge de la dernière séance ; on ne garde que les séances à cette charge
    const last = sessions[sessions.length - 1];
    const palier = last ? last.weight : null;
    return {
      short: ex.short, color: new Color(ex.color), line: ex.line || 2,
      palier, history: sessions.filter(s => s.weight === palier)
    };
  });

  // Même fenêtre de dates pour tous les exercices : les S.sessions dernières dates
  const dates = [...new Set(all.flatMap(ex => ex.history.map(h => h.date)))].sort().slice(-S.sessions);
  const cutoff = dates[0] || "";
  return all.map(ex => {
    const history = ex.history.filter(h => h.date >= cutoff);
    return { ...ex, history, last: history[history.length - 1] };
  });
}

// ---------- GRAPHIQUE ----------
function drawChart(series, S, width, height) {
  const s = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * s, height * s);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  const points = series.flatMap(x => x.history);
  if (!points.length) return ctx.getImage();

  // Échelle verticale (répétitions) : 3 à 4 graduations
  const vals = points.map(p => p.reps);
  const span = Math.max(...vals) - Math.min(...vals);
  const step = [1, 2, 5, 10, 20, 50].find(n => span / n <= 3) || 50;
  const lo = Math.max(0, Math.floor(Math.min(...vals) / step) * step);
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

  // Courbes (la plus épaisse d'abord : si deux courbes se superposent, la plus fine reste visible)
  [...series].sort((a, b) => b.line - a.line).forEach(ex => {
    const pts = ex.history.map(h => new Point(xOf(h.t), yOf(h.reps)));
    if (pts.length > 1) {
      const path = new Path();
      path.move(pts[0]);
      pts.slice(1).forEach(p => path.addLine(p));
      ctx.addPath(path);
      ctx.setStrokeColor(ex.color);
      ctx.setLineWidth(ex.line * s);
      ctx.strokePath();
    }
    pts.forEach((p, i) => {
      const isLast = i === pts.length - 1;
      const r = (isLast ? 2.4 + ex.line / 2 : 1 + ex.line / 2) * s;
      if (isLast) {
        ctx.setFillColor(C.bg);
        ctx.fillEllipse(new Rect(p.x - r - s, p.y - r - s, (r + s) * 2, (r + s) * 2));
      }
      ctx.setFillColor(ex.color);
      ctx.fillEllipse(new Rect(p.x - r, p.y - r, r * 2, r * 2));
    });
  });

  // Dates : S.dateTicks repères répartis régulièrement sur la plage de données
  const label = t => {
    const dt = new Date(t);
    return String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0");
  };
  const yText = height * s - 9 * s;
  const boxW = 30 * s;
  ctx.setFont(Font.semiboldSystemFont(6 * s));
  ctx.setTextColor(C.muted);
  ctx.setTextAlignedCenter();
  const count = t1 > t0 ? S.dateTicks : 1;
  let previous = "";
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? t0 : t0 + (t1 - t0) * i / (count - 1);
    const text = label(t);
    if (text === previous) continue;   // plage courte : pas de doublon
    previous = text;
    const x = Math.min(Math.max(xOf(t) - boxW / 2, 0), width * s - boxW);
    ctx.drawTextInRect(text, new Rect(x, yText, boxW, 9 * s));
  }
  return ctx.getImage();
}

// ---------- WIDGET ----------
// Légende : « G 22kg · 6,5 » = palier actuel · répétitions moyennes de la dernière séance à ce palier
function weightLabel(weight, prefix) {
  return weight === 0 ? "PDC" : (prefix || "") + fmt(weight) + "kg";
}

function buildWidget(series, S) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 16, 12, 16);

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const title = body.addText(S.title);
  title.font = Font.boldSystemFont(14);
  title.textColor = C.white;
  body.addSpacer(2);

  const legend = body.addStack();
  legend.centerAlignContent();
  series.forEach((ex, i) => {
    if (i > 0) legend.addSpacer(7);
    const dot = legend.addStack();
    dot.size = new Size(6, 6);
    dot.cornerRadius = 3;
    dot.backgroundColor = ex.color;
    legend.addSpacer(3);
    const text = ex.last
      ? ex.short + " " + weightLabel(ex.palier, S.prefix) + " · " + fmt(ex.last.reps)
      : ex.short + " –";
    const t = legend.addText(text);
    t.font = Font.semiboldSystemFont(9);
    t.textColor = ex.color;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.8;
  });

  body.addSpacer(8);
  const img = body.addImage(drawChart(series, S, 306, 94));
  img.imageSize = new Size(306, 94);

  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  return w;
}

function errorWidget(title, error) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  const t = w.addText("ERREUR " + String(title).toUpperCase());
  t.font = Font.boldSystemFont(12);
  t.textColor = C.pink;
  const m = w.addText(String((error && error.message) || error));
  m.font = Font.systemFont(10);
  m.textColor = C.white;
  return w;
}

// Point d'entrée commun : env = { config, Script, App, console } du script du widget
async function run(S, loadTable, env) {
  const { config, Script, App, console } = env;
  if (config.runsInApp) App.close();
  let widget;
  try {
    widget = buildWidget(getSeries(await loadTable(), S), S);
  } catch (error) {
    console.error(error);
    widget = errorWidget(S.title, error);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
  Script.complete();
}

module.exports = { getSeries, buildWidget, run };