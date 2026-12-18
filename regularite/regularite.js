// ============================================================
// FITNESS - RÉGULARITÉ DE LA SEMAINE
// Sept voyants (lundi -> dimanche) : allumé si au moins une séance est enregistrée ce jour-là.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Fichiers servis depuis la copie locale faute de réseau ou de réponse valide (réglages peut-être anciens)
const STALE = [];

// Télécharge un fichier du dépôt ; hors ligne, la dernière copie valide est utilisée
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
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

const COLOR = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345"),
  green: new Color("#2EE59D"),
  greenGlow: new Color("#2EE59D", 0.25),
  off: new Color("#1B2A27")
};

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

// Même zone que le graphique du widget Volume (points, widget 6,1")
const CHART_SIZE = {
  small: { width: 126, height: 96 },
  medium: { width: 306, height: 94 },
  large: { width: 306, height: 284 }
};

// { weekNum, days: [{ date, active, future }] } pour la semaine en cours
async function getWeek() {
  const [build, detection, objectif, volume, source, D, history, data] = await Promise.all([
    importRemote("shared/SportConfig.js"),
    importJson("shared/config/detection.json"),
    importJson("objectif/config/objectif.json"),
    importJson("volume/config/volume.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/SportDates.js"),
    importRemote("shared/SportHistory.js"),
    importRemote("shared/FitNotesData.js")
  ]);
  const cfg = build({ detection, objectif, volume });
  const today = D.isoOf(new Date());
  const table = await data.load(source.bookmark);
  const { sessions } = history(D).build(table, cfg, today);
  const monday = D.mondayOf(today);
  // Séances comptées par jour (une journée d'escalade bloc + voie ne compte que pour une)
  const counts = {};
  for (const s of sessions) if (s.credit > 0) counts[s.date] = (counts[s.date] || 0) + 1;
  const active = new Set(sessions.map(s => s.date));
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = D.addDays(monday, i);
    days.push({ date, active: active.has(date), count: Math.max(counts[date] || 0, active.has(date) ? 1 : 0), future: date > today, today: date === today });
  }
  return { weekNum: D.isoWeek(monday), days };
}

function drawLights(days, width, height) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const slot = (width * scale) / 7;
  const labelH = 12 * scale;
  const dMax = Math.min(slot * 0.72, (height * scale - labelH) * 0.7, 30 * scale);
  const cy = (height * scale - labelH) / 2;
  days.forEach((day, i) => {
    // Halo et voyant éteint : taille fixe. Le cœur vert grandit avec le nombre de séances du jour (1 : 55 %, 2 : 70 %, 3 : 85 %, 4 et + : 100 %)
    const d = day.active ? dMax * Math.min(1, 0.4 + 0.15 * day.count) : dMax;
    const cx = i * slot + slot / 2;
    if (day.active) {
      ctx.setFillColor(COLOR.greenGlow);
      ctx.fillEllipse(new Rect(cx - dMax * 0.68, cy - dMax * 0.68, dMax * 1.36, dMax * 1.36));
    }
    ctx.setFillColor(day.active ? COLOR.green : COLOR.off);
    ctx.fillEllipse(new Rect(cx - d / 2, cy - d / 2, d, d));
    ctx.setTextColor(day.today ? COLOR.white : COLOR.muted);
    ctx.setFont(Font.semiboldSystemFont(8 * scale));
    ctx.drawTextInRect(DAYS[i], new Rect(i * slot, height * scale - labelH, slot, labelH));
  });
  return ctx.getImage();
}

function buildWidget(week, family) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(12, 16, 12, 16);

  const body = widget.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const header = body.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText("Régularité de la semaine");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  titleCol.addSpacer(2);
  const activeCount = week.days.filter(d => d.active).length;
  const sub = titleCol.addText(`${activeCount} / 7 JOURS ACTIFS${STALE.length ? " · COPIE LOCALE" : ""}`);
  sub.font = Font.semiboldSystemFont(9.5);
  sub.textColor = COLOR.green;
  header.addSpacer();
  const badge = header.addStack();
  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);
  badge.borderColor = COLOR.border;
  badge.borderWidth = 1;
  const badgeText = badge.addText(`Semaine ${week.weekNum}`);
  badgeText.font = Font.boldSystemFont(9);
  badgeText.textColor = COLOR.green;
  header.addSpacer(6);

  const size = CHART_SIZE[family] || CHART_SIZE.medium;
  body.addSpacer(8);
  const img = body.addImage(drawLights(week.days, size.width, size.height));
  img.imageSize = new Size(size.width, size.height);
  return widget;
}

async function main() {
  if (config.runsInApp) App.close();
  try {
    const week = await getWeek();
    const family = config.runsInWidget ? (config.widgetFamily || "medium") : "medium";
    const widget = buildWidget(week, family);
    widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * 30);
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentMedium();
  } catch (error) {
    const errWidget = new ListWidget();
    errWidget.backgroundColor = COLOR.bg;
    const errText = errWidget.addText("ERREUR RÉGULARITÉ");
    errText.textColor = COLOR.green;
    errText.font = Font.boldSystemFont(12);
    const msg = errWidget.addText(String(error.message || error));
    msg.textColor = COLOR.white;
    msg.font = Font.systemFont(10);
    if (config.runsInWidget) Script.setWidget(errWidget);
    else await errWidget.presentMedium();
  }
  Script.complete();
}

await main();
