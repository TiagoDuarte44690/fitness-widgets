// Variables used by Scriptable.
// icon-color: green; icon-glyph: tachometer-alt;

// ============================================================
// FITNESS - CHARGE (petit widget)
// Ratio charge des 7 derniers jours / moyenne hebdomadaire des 28 derniers jours.
// Anneau coloré selon la zone ; la part transparente ajoute les séances prévues dans les 7 jours à venir.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Télécharge un fichier du dépôt ; copie locale utilisée sans réseau (renouvelée par le script Update)
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  if (local.fileExists(cache)) return local.readString(cache);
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

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  track: new Color("#2D2345")
};

// Zones du ratio : sous 0,8 sous-entraîné, jusqu'à 1,3 optimal, jusqu'à 1,5 attention, au-delà risque
const zoneColor = r => r < 0.8 ? "#00D2FF" : r <= 1.3 ? "#2EE59D" : r <= 1.5 ? "#FF9800" : "#FF2E2E";
const MAX_RATIO = 2;

async function getLoad() {
  const [build, detection, objectif, volume, source, D, history, load, data] = await Promise.all([
    importRemote("shared/SportConfig.js"),
    importJson("shared/config/detection.json"),
    importJson("objectif/config/objectif.json"),
    importJson("volume/config/volume.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/SportDates.js"),
    importRemote("shared/SportHistory.js"),
    importRemote("shared/SportLoad.js"),
    importRemote("shared/FitNotesData.js")
  ]);
  const cfg = build({ detection, objectif, volume });
  const today = D.isoOf(new Date());
  const table = await data.load(source.bookmark);
  const { sessions, planned } = history(D).build(table, cfg, today);
  const { acute, chronicWeekly, ratio } = load(D).acuteChronic(cfg, sessions, today);
  const end = D.addDays(today, cfg.load.acuteDays);
  const ahead = (planned || []).filter(s => s.date <= end).reduce((t, s) => t + s.load, 0);
  return {
    ratio, chronicWeekly,
    projected: chronicWeekly > 0 ? (acute + ahead) / chronicWeekly : null,
    hasPlanned: ahead > 0
  };
}

const fmtRatio = r => (Math.round(r * 100) / 100).toFixed(2).replace(".", ",");

// Secteur d'anneau en polygone (Path n'a pas d'arc) ; angles en degrés, 0 = haut, sens horaire
function sector(cx, cy, rOut, rIn, from, to) {
  const steps = Math.max(3, Math.ceil((to - from) / 2));
  const at = (r, deg) => {
    const rad = (deg - 90) * Math.PI / 180;
    return new Point(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
  };
  const points = [];
  for (let i = 0; i <= steps; i++) points.push(at(rOut, from + (to - from) * i / steps));
  for (let i = steps; i >= 0; i--) points.push(at(rIn, from + (to - from) * i / steps));
  const path = new Path();
  path.addLines(points);
  path.closeSubpath();
  return path;
}

function drawRing(d, size) {
  const scale = Device.screenScale();
  const px = size * scale;
  const ctx = new DrawContext();
  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();
  const c = px / 2;
  const rOut = c - 2 * scale;
  const rIn = rOut - 12 * scale;
  // Anneau de 270° (ouvert en bas), de 225° à 495°
  const START = 225, SPAN = 270;
  const angle = r => START + SPAN * Math.min(Math.max(r, 0), MAX_RATIO) / MAX_RATIO;
  const fill = (from, to, color) => {
    if (to - from < 0.5) return;
    ctx.setFillColor(color);
    ctx.addPath(sector(c, c, rOut, rIn, from, to));
    ctx.fillPath();
  };
  fill(START, START + SPAN, COLOR.track);
  if (d.ratio === null) return ctx.getImage();
  const color = new Color(zoneColor(d.ratio));
  if (d.hasPlanned && d.projected !== null) {
    fill(angle(d.ratio), angle(d.projected), new Color(zoneColor(d.projected), 0.4));
  }
  fill(START, angle(d.ratio), color);
  // Repère de la limite optimale (1,3)
  const mark = angle(1.3);
  fill(mark - 0.8, mark + 0.8, COLOR.white);

  ctx.setFont(Font.heavySystemFont(26 * scale));
  ctx.setTextColor(color);
  ctx.drawTextInRect(fmtRatio(d.ratio), new Rect(c - rIn, c - 18 * scale, rIn * 2, 30 * scale));
  ctx.setFont(Font.boldSystemFont(8 * scale));
  ctx.setTextColor(COLOR.muted);
  ctx.drawTextInRect("CHARGE", new Rect(c - rIn, c + 14 * scale, rIn * 2, 11 * scale));
  return ctx.getImage();
}

async function main() {
  if (config.runsInApp) App.close();
  const w = new ListWidget();
  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);
  try {
    const d = await getLoad();
    const body = w.addStack();
    body.setAction("", { id: "noop" });
    const img = body.addImage(drawRing(d, 135));
    img.imageSize = new Size(135, 135);
    w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  } catch (error) {
    const t = w.addText("ERREUR\n" + String(error.message || error));
    t.font = Font.systemFont(9);
    t.textColor = COLOR.white;
  }
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentSmall();
  Script.complete();
}

await main();
