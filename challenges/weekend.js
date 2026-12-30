// Variables used by Scriptable.
// icon-color: pink; icon-glyph: dumbbell;

// ============================================================
// FITNOTES - DÉFI DU WEEK-END
// Cumul de toutes les répétitions des séries « push-up normal x1 » du samedi et du dimanche
// du dernier week-end (en cours ou terminé). Réglages : challenges/config/weekend.json.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Fichiers servis depuis la copie locale faute de réseau ou de réponse valide (réglages peut-être anciens)
const STALE = [];

// Télécharge un fichier du dépôt ; hors ligne, la dernière copie valide est utilisée
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  // Copie locale utilisée sans réseau ; elle est renouvelée par le script de mise à jour
  if (local.fileExists(cache)) {
    return local.readString(cache);
  }
  let text;
  try {
    const request = new Request(RAW_BASE + path + "?t=" + Date.now());
    text = await request.loadString();
    if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
  } catch (error) {
    if (!local.fileExists(cache)) throw error;
    STALE.push(path + " (" + (error.message || error) + ")");
    console.warn("Copie locale utilisée : " + STALE[STALE.length - 1]);
    return local.readString(cache);
  }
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
  card2: new Color("#21152B"),
  pink: new Color("#FF2E93"),
  pinkLight: new Color("#FF70C5"),
  pinkDark: new Color("#4A1238"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  mutedDark: new Color("#625873"),
  green: new Color("#2EE59D"),
  track: new Color("#2D2345")
};

const DAY_NAMES = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];

function normalizeName(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

async function getData() {
  const [settings, source, D, data] = await Promise.all([
    importJson("challenges/config/weekend.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/SportDates.js"),
    importRemote("shared/FitNotesData.js")
  ]);
  if (!(settings.target > 0)) throw new Error("target invalide dans challenges/config/weekend.json");
  const names = settings.names.map(normalizeName);
  const { headers, rows } = await data.load(source.bookmark);
  const idx = name => headers.findIndex(h => normalizeName(h) === normalizeName(name));
  const col = { date: idx("Date"), exercise: idx("Exercise"), reps: idx("Reps"), warmup: idx("Is Warmup") };
  if (Object.values(col).some(i => i < 0)) throw new Error("Colonnes manquantes : Date, Exercise, Reps.");

  const today = D.isoOf(new Date());
  // Week-end en cours (samedi/dimanche) ; du lundi au vendredi, le dernier week-end terminé reste affiché
  const monday = D.dayIndex(today) >= 5 ? D.mondayOf(today) : D.addDays(D.mondayOf(today), -7);
  const days = [D.addDays(monday, 5), D.addDays(monday, 6)].map(date => ({ date, reps: 0, sets: 0 }));
  for (const row of rows) {
    const date = String(row[col.date] || "").trim();
    if (date > today || (col.warmup >= 0 && ["1", "true"].includes(String(row[col.warmup]).toLowerCase()))) continue;
    const day = days.find(d => d.date === date);
    if (!day || !names.includes(normalizeName(row[col.exercise]))) continue;
    const reps = Number(String(row[col.reps]).replace(",", "."));
    if (!Number.isFinite(reps) || reps <= 0) continue;
    day.reps += Math.floor(reps);
    day.sets++;
  }
  const total = days.reduce((t, d) => t + d.reps, 0);
  const sets = days.reduce((t, d) => t + d.sets, 0);
  return { settings, days, total, sets, weekNum: D.isoWeek(monday), dayIndex: d => D.dayIndex(d) };
}

function drawBar(ratio, width, height) {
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
    ctx.setFillColor(ratio >= 1 ? C.green : C.pink);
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

function addPill(parent, value, color, bg) {
  const s = parent.addStack();
  s.backgroundColor = bg;
  s.cornerRadius = 5;
  s.setPadding(3, 7, 3, 7);
  addText(s, value, Font.boldSystemFont(8), color);
}

function buildWidget(d) {
  const { settings, days, total, sets } = d;
  const done = total >= settings.target;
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

  const header = panel.addStack();
  header.centerAlignContent();
  addText(header, "Push-Up · WEEK-END", Font.blackSystemFont(17), C.pink);
  header.addSpacer();
  addPill(header, `S${d.weekNum}`, C.muted, C.card2);

  panel.addSpacer(10);
  addText(panel, done ? "DÉFI RÉUSSI" : "TOTAL CUMULÉ", Font.boldSystemFont(7.5), done ? C.green : C.muted);
  panel.addSpacer(2);
  const line = panel.addStack();
  line.bottomAlignContent();
  addText(line, `${total}`, Font.blackSystemFont(30), done ? C.green : C.white);
  addText(line, ` / ${settings.target} REPS`, Font.boldSystemFont(13), C.muted);
  line.addSpacer();
  const rest = done ? `+${total - settings.target}` : `${settings.target - total} restantes`;
  addText(line, rest, Font.boldSystemFont(10), done ? C.green : C.pinkLight);

  panel.addSpacer(6);
  const barWidth = 280;
  const bar = panel.addImage(drawBar(total / settings.target, barWidth, 7));
  bar.imageSize = new Size(barWidth, 7);

  panel.addSpacer(8);
  const detail = panel.addStack();
  detail.centerAlignContent();
  days.forEach((day, i) => {
    if (i > 0) detail.addSpacer(10);
    addText(detail, `${DAY_NAMES[d.dayIndex(day.date)]} ${day.reps}`, Font.boldSystemFont(9), day.reps > 0 ? C.pinkLight : C.mutedDark);
  });
  detail.addSpacer();
  addText(detail, `${sets} série${sets > 1 ? "s" : ""}`, Font.boldSystemFont(9), C.muted);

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
