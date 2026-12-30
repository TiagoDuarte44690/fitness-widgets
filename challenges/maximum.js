// Variables used by Scriptable.
// icon-color: pink; icon-glyph: bolt;

// ============================================================
// FITNOTES - MAXIMUMS AU LEST DU PALIER
// Pour chaque exercice : record de reps sur une série x1 au lest du palier en cours
// (celui de la dernière séance de série). Réglages : challenges/config/maximum.json.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Télécharge un fichier du dépôt ; hors ligne, la dernière copie valide est utilisée
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  // Copie locale utilisée sans réseau ; elle est renouvelée par le script de mise à jour
  if (local.fileExists(cache)) {
    return local.readString(cache);
  }
  const request = new Request(RAW_BASE + path + "?t=" + Date.now());
  const text = await request.loadString();
  if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
  if (check) check(text);
  local.writeString(cache, text);
  return text;
}

async function importRemote(path) {
  const module = { exports: {} };
  new Function("module", "exports", await fetchRepo(path))(module, module.exports);
  return module.exports;
}

async function importJson(path) {
  return JSON.parse(await fetchRepo(path, text => {
    try { JSON.parse(text); } catch (error) { throw new Error("JSON invalide dans " + path + " : " + error.message); }
  }));
}

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  pink: new Color("#FF2E93"),
  pinkLight: new Color("#FF70C5"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  mutedDark: new Color("#625873"),
  green: new Color("#2EE59D"),
  track: new Color("#2D2345")
};

function normalizeName(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

const fmtKg = n => (n > 0 ? "+" : "") + String(Math.round(n * 100) / 100).replace(".", ",") + " kg";

async function getData() {
  const [settings, source, data] = await Promise.all([
    importJson("challenges/config/maximum.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/FitNotesData.js")
  ]);
  const { headers, rows } = await data.load(source.bookmark);
  const idx = name => headers.findIndex(h => normalizeName(h) === normalizeName(name));
  const col = { date: idx("Date"), exercise: idx("Exercise"), weight: idx("Weight (kg)"), reps: idx("Reps"), warmup: idx("Is Warmup") };
  if ([col.date, col.exercise, col.weight, col.reps].some(i => i < 0)) {
    throw new Error("Colonnes manquantes : Date, Exercise, Weight (kg), Reps.");
  }
  const now = new Date();
  const today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  const read = re => {
    const sets = [];
    for (const row of rows) {
      if (!re.test(String(row[col.exercise] || "").trim())) continue;
      if (col.warmup >= 0 && ["1", "true"].includes(String(row[col.warmup]).toLowerCase())) continue;
      const date = String(row[col.date] || "").trim();
      const reps = Math.floor(Number(String(row[col.reps]).replace(",", ".")));
      const weight = Number(String(row[col.weight]).replace(",", ".")) || 0;
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && reps > 0) sets.push({ date, reps, weight });
    }
    return sets;
  };
  const exercises = settings.exercises.map(ex => {
    const palier = read(new RegExp(ex.palier, "i"));
    if (!palier.length) return { ex, empty: true };
    const last = palier.reduce((a, b) => (b.date > a ? b.date : a), "");
    const weight = Math.max(...palier.filter(s => s.date === last).map(s => s.weight));
    const atWeight = read(new RegExp(ex.max, "i")).filter(s => s.weight === weight);
    const best = atWeight.reduce((a, s) => Math.max(a, s.reps), 0);
    const bestDate = atWeight.filter(s => s.reps === best).map(s => s.date).sort().pop();
    const tries = new Set(atWeight.map(s => s.date)).size;
    return { ex, weight, best, bestDate, tries, validated: best >= ex.target };
  });
  return { exercises };
}

function drawBar(ratio, width, height, color) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  const radius = height * scale / 2;
  const track = new Path();
  track.addRoundedRect(new Rect(0, 0, width * scale, height * scale), radius, radius);
  ctx.setFillColor(C.track);
  ctx.addPath(track);
  ctx.fillPath();
  const fill = Math.min(Math.max(ratio, 0), 1) * width * scale;
  if (fill > 0) {
    const path = new Path();
    path.addRoundedRect(new Rect(0, 0, Math.max(fill, height * scale), height * scale), radius, radius);
    ctx.setFillColor(color);
    ctx.addPath(path);
    ctx.fillPath();
  }
  return ctx.getImage();
}

function addText(parent, value, font, color) {
  const t = parent.addText(String(value));
  t.font = font;
  t.textColor = color;
  return t;
}

function addExercise(panel, item) {
  const row = panel.addStack();
  row.layoutVertically();
  const head = row.addStack();
  head.centerAlignContent();
  const { ex } = item;
  if (item.empty) {
    addText(head, ex.title, Font.blackSystemFont(12), C.mutedDark);
    head.addSpacer();
    addText(head, "Aucune série", Font.boldSystemFont(9), C.mutedDark);
    return;
  }
  const color = item.validated ? C.green : C.pinkLight;
  addText(head, ex.title, Font.blackSystemFont(13), item.validated ? C.green : C.white);
  head.addSpacer(6);
  addText(head, fmtKg(item.weight), Font.boldSystemFont(9), color);
  head.addSpacer();
  addText(head, `${item.best} / ${ex.target}`, Font.boldSystemFont(10), color);
  row.addSpacer(2);
  const barWidth = 280;
  const bar = row.addImage(drawBar(item.best / ex.target, barWidth, 5, item.validated ? C.green : C.pink));
  bar.imageSize = new Size(barWidth, 5);
  row.addSpacer(2);
  const info = row.addStack();
  const left = item.best > 0 ? `MAX x1 · record ${item.best} reps` : "MAX x1 · pas encore tenté à ce lest";
  addText(info, left, Font.semiboldSystemFont(8.5), C.muted);
  info.addSpacer();
  const right = item.validated
    ? "MAX VALIDÉ"
    : `${item.tries} essai${item.tries > 1 ? "s" : ""} à ce lest`;
  addText(info, right, Font.boldSystemFont(8), item.validated ? C.green : C.mutedDark);
}

function buildWidget(d) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);
  w.spacing = 0;
  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });
  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 12;
  panel.setPadding(12, 12, 12, 12);
  d.exercises.forEach((item, i) => {
    if (i > 0) panel.addSpacer(7);
    addExercise(panel, item);
  });
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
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
    widget.setPadding(12, 12, 12, 12);
    addText(widget, "FITNOTES · ERREUR", Font.boldSystemFont(12), C.pink);
    widget.addSpacer(7);
    addText(widget, error.message || String(error), Font.systemFont(9), C.white);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
  Script.complete();
}

await main();
