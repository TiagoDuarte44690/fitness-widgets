// ============================================================
// FITNESS - RÉGULARITÉ DE LA SEMAINE
// Sept carrés (lundi -> dimanche) : plus la teinte est vive, plus ce jour de la semaine est habituellement actif.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Fichiers servis depuis la copie locale faute de réseau ou de réponse valide (réglages peut-être anciens)
const STALE = [];

// Télécharge un fichier du dépôt ; hors ligne, la dernière copie valide est utilisée
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  // Copie récente (< 15 min) : pas de réseau, le widget s'affiche plus vite
  if (local.fileExists(cache) && Date.now() - local.modificationDate(cache).getTime() < 15 * 60 * 1000) {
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

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  card: new Color("#161124"),
  border: new Color("#2D2345")
};

// Teinte du carré : du vert sombre (jamais actif) au vert vif (toujours actif)
const TILE_OFF = [20, 38, 32];
const TILE_ON = [102, 217, 165];
const WEEKS_SHOWN = 3;

function tileColor(ratio) {
  const [r, g, b] = TILE_OFF.map((v, i) => Math.round(v + (TILE_ON[i] - v) * ratio));
  return new Color("#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join(""));
}

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

// Même zone que le graphique du widget Volume (points, widget 6,1")
const CHART_SIZE = {
  small: { width: 126, height: 96 },
  medium: { width: 306, height: 94 },
  large: { width: 306, height: 284 }
};

// Pour chaque jour de la semaine : part des WEEKS_SHOWN dernières semaines (la semaine en cours incluse)
// où au moins une séance a été enregistrée ce jour-là. Les jours futurs ne comptent pas comme manqués.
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
  const active = new Set(sessions.map(s => s.date));
  const monday = D.mondayOf(today);
  const days = [];
  for (let i = 0; i < 7; i++) {
    let known = 0;
    let hits = 0;
    for (let w = 0; w < WEEKS_SHOWN; w++) {
      const date = D.addDays(monday, i - 7 * w);
      if (date > today) continue;
      known++;
      if (active.has(date)) hits++;
    }
    days.push({ ratio: known ? hits / known : 0, today: D.addDays(monday, i) === today });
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
  const labelH = 14 * scale;
  const gap = 6 * scale;
  const w = slot * 0.84;
  const h = Math.min(w * 1.05, height * scale - labelH - gap);
  const top = (height * scale - labelH - gap - h) / 2;
  days.forEach((day, i) => {
    const x = i * slot + (slot - w) / 2;
    const path = new Path();
    path.addRoundedRect(new Rect(x, top, w, h), w * 0.2, w * 0.2);
    ctx.setFillColor(tileColor(day.ratio));
    ctx.addPath(path);
    ctx.fillPath();
    ctx.setTextColor(COLOR.white);
    ctx.setFont(Font.boldSystemFont(10 * scale));
    ctx.drawTextInRect(DAYS[i], new Rect(i * slot, top + h + gap, slot, labelH));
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
  const title = titleCol.addText("RÉGULARITÉ");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  titleCol.addSpacer(2);
  const sub = titleCol.addText(`FRÉQUENCE HABITUELLE · ${WEEKS_SHOWN} SEMAINES${STALE.length ? " · COPIE LOCALE" : ""}`);
  sub.font = Font.semiboldSystemFont(9.5);
  sub.textColor = COLOR.muted;
  header.addSpacer();
  const badge = header.addStack();
  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);
  badge.borderColor = COLOR.border;
  badge.borderWidth = 1;
  const badgeText = badge.addText(`Semaine ${week.weekNum}`);
  badgeText.font = Font.boldSystemFont(9);
  badgeText.textColor = tileColor(1);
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
    errText.textColor = tileColor(1);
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
