// Variables used by Scriptable.
// icon-color: green; icon-glyph: circle-notch;

// ============================================================
// FITNESS - ANNEAU DU MOIS (petit widget)
// Un segment par jour du mois : vert = jour actif, sombre = jour sans séance,
// rose transparent = séance prévue plus tard. Au centre : temps d'entraînement cumulé du mois.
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
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  track: new Color("#2D2345"),
  green: new Color("#2EE59D"),
  planned: new Color("#FF007F", 0.45)
};

const MONTHS = ["JANVIER", "FÉVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOÛT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DÉCEMBRE"];

async function getMonth() {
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
  const { sessions, planned } = history(D).build(table, cfg, today);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const prefix = today.slice(0, 7);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const inMonth = list => list.filter(s => s.date.startsWith(prefix) && (s.minutes > 0 || s.credit > 0));
  const done = inMonth(sessions);
  const activeDays = new Set(done.map(s => s.date));
  const plannedDays = new Set(inMonth(planned || []).map(s => s.date));
  const days = [];
  for (let d = 1; d <= count; d++) {
    const date = prefix + "-" + String(d).padStart(2, "0");
    days.push({
      state: activeDays.has(date) ? "active" : (plannedDays.has(date) ? "planned" : "off"),
      today: date === today
    });
  }
  return {
    days, name: MONTHS[month - 1], active: activeDays.size, count,
    minutes: done.reduce((t, s) => t + (s.minutes || 0), 0)
  };
}

// 45 -> « 45 min », 135 -> « 2h15 »
function formatMinutes(minutes) {
  const total = Math.round(minutes);
  if (total < 60) return `${total}min`;
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}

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

function drawRing(m, size) {
  const scale = Device.screenScale();
  const px = size * scale;
  const ctx = new DrawContext();
  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const c = px / 2;
  const rOut = c - 2 * scale;
  const rIn = rOut - 10 * scale;
  const slice = 360 / m.count;
  const gapDeg = Math.min(3, slice * 0.25);
  m.days.forEach((day, i) => {
    const from = i * slice + gapDeg / 2;
    const to = (i + 1) * slice - gapDeg / 2;
    ctx.setFillColor(day.state === "active" ? COLOR.green : (day.state === "planned" ? COLOR.planned : COLOR.track));
    ctx.addPath(sector(c, c, rOut, rIn, from, to));
    ctx.fillPath();
    if (day.today) {
      // Repère du jour : petit point blanc juste à l'intérieur de l'anneau
      const rad = ((from + to) / 2 - 90) * Math.PI / 180;
      const r = 2.2 * scale;
      const dx = c + (rIn - 6 * scale) * Math.cos(rad), dy = c + (rIn - 6 * scale) * Math.sin(rad);
      ctx.setFillColor(COLOR.white);
      ctx.fillEllipse(new Rect(dx - r, dy - r, r * 2, r * 2));
    }
  });

  const line = (text, font, color, y, h) => {
    ctx.setFont(font);
    ctx.setTextColor(color);
    ctx.drawTextInRect(text, new Rect(c - rIn, y, rIn * 2, h));
  };
  line(formatMinutes(m.minutes), Font.heavySystemFont(24 * scale), COLOR.white, c - 22 * scale, 28 * scale);
  line(m.name, Font.boldSystemFont(8 * scale), COLOR.muted, c + 6 * scale, 11 * scale);
  line(`${m.active}/${m.count} jours`, Font.semiboldSystemFont(8 * scale), COLOR.green, c + 16 * scale, 11 * scale);
  return ctx.getImage();
}

async function main() {
  if (config.runsInApp) App.close();
  const w = new ListWidget();
  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);
  try {
    const m = await getMonth();
    const body = w.addStack();
    body.setAction("", { id: "noop" });
    const img = body.addImage(drawRing(m, 135));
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
