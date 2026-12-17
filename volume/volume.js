// ============================================================
// FITNESS - VOLUME D'ENTRAÎNEMENT PAR SEMAINE
// Calcul : charge = durée × coefficient d'intensité (volume/config/volume.json),
// et non plus le tonnage. Escalade et pole dance sont comptées avec leur durée.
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
  chest: new Color("#FF007F"),
  chestLight: new Color("#FF007F", 0.35),
  pinkLight: new Color("#FF66C4"),
  legs: new Color("#A355FF"),
  green: new Color("#2EE59D")
};

// Semaines [{ weekNum, volume (unités de charge), sessions }], la dernière étant la semaine en cours
async function getWeeks() {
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
  // Nombre de mois affiché (volume/config/volume.json > load.monthsShown), converti en semaines.
  // Absent (ancienne copie du fichier) : 4 mois par défaut.
  const months = cfg.load.monthsShown === undefined ? 4 : cfg.load.monthsShown;
  if (typeof months !== "number" || !(months >= 1)) {
    throw new Error("Valeur invalide (load.monthsShown) dans volume/config/volume.json : " + JSON.stringify(months));
  }
  const weeksShown = Math.round(months * 52 / 12);
  return load(D).weekly(cfg, sessions, today, weeksShown, planned)
    .map(w => ({ weekNum: w.weekNum, monday: w.monday, volume: w.total, sessions: w.count, planned: w.planned }));
}

const formatLoad = v => `${Math.round(v)} u`;

// Taille du graphique selon le format du widget (en points, widget 6,1")
const CHART_SIZE = {
  small: { width: 126, height: 96 },
  medium: { width: 306, height: 94 },
  large: { width: 306, height: 284 }
};

// Hauteur réservée aux numéros de semaine tournés (en points)
const LABEL_HEIGHT = 20;

function drawBars(weeks, width, height, labels) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const max = Math.max(...weeks.map(w => w.volume + (w.planned || 0)), 1);
  const slot = (width * scale) / weeks.length;
  const barW = slot * 0.82;    // barres rapprochées
  const labelH = LABEL_HEIGHT * scale;
  const gap = 3 * scale;
  const chartTop = gap;
  const chartBottom = height * scale - labelH - gap;
  const maxH = chartBottom - chartTop;

  weeks.forEach((w, i) => {
    const isCur = i === weeks.length - 1;
    const h = Math.max((w.volume / max) * maxH, w.volume > 0 ? 2 * scale : 0);
    // Séances planifiées (notées après aujourd'hui) : barre plus claire au-dessus de la charge réalisée
    const hPlan = w.planned > 0 ? Math.max((w.planned / max) * maxH, 2 * scale) : 0;
    const x = i * slot + (slot - barW) / 2;
    const y = chartBottom - h;
    const yTop = y - hPlan;

    if (hPlan > 0) {
      const radius = Math.min(3 * scale, (h + hPlan) / 2, barW / 2);
      const path = new Path();
      path.addRoundedRect(new Rect(x, yTop, barW, h + hPlan), radius, radius);
      ctx.setFillColor(COLOR.chestLight);
      ctx.addPath(path);
      ctx.fillPath();
    }

    if (h > 0) {
      const radius = Math.min(3 * scale, h / 2, barW / 2);
      const path = new Path();
      path.addRoundedRect(new Rect(x, y, barW, h), radius, radius);
      ctx.setFillColor(isCur ? COLOR.chest : COLOR.legs);
      ctx.addPath(path);
      ctx.fillPath();
    }
  });
  // Numéros de semaine tournés à 90° (image préparée par rotatedLabels)
  if (labels) {
    ctx.drawImageInRect(labels, new Rect(0, chartBottom + gap, width * scale, labelH));
  }
  return ctx.getImage();
}

// Numéros de semaine « S43 » tournés de 90° : Scriptable ne sait pas pivoter du texte, on les
// dessine donc sur un canvas HTML (WebView) puis on les colle sous le graphique. Sans effet visible
// si le WebView échoue : le graphique reste affiché sans étiquettes.
async function rotatedLabels(weeks, width, scale) {
  try {
    const texts = weeks.map(w => "S" + String(w.weekNum).padStart(2, "0"));
    const web = new WebView();
    await web.loadHTML("<html><head><meta charset=\"utf-8\"></head><body></body></html>");
    const base64 = await web.evaluateJavaScript(`
      const labels = ${JSON.stringify(texts)};
      const c = document.createElement("canvas");
      c.width = ${Math.round(width * scale)};
      c.height = ${Math.round(LABEL_HEIGHT * scale)};
      const g = c.getContext("2d");
      const slot = c.width / labels.length;
      g.font = "600 ${Math.round(8 * scale)}px -apple-system, Helvetica, Arial, sans-serif";
      g.textBaseline = "middle";
      g.textAlign = "right";
      labels.forEach((t, i) => {
        g.save();
        g.translate(slot * i + slot / 2, 0);
        g.rotate(-Math.PI / 2);
        g.fillStyle = i === labels.length - 1 ? "#FFFFFF" : "#988FB2";
        g.fillText(t, 0, 0);
        g.restore();
      });
      completion(c.toDataURL("image/png").split(",")[1]);
      null;
    `, true);
    return Image.fromData(Data.fromBase64String(base64));
  } catch (error) {
    console.warn("Étiquettes de semaine indisponibles : " + (error.message || error));
    return null;
  }
}

async function buildWidget(weeks, family) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(12, 16, 12, 16);

  const cur = weeks[weeks.length - 1];
  const header = widget.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText("Volume d'entraînement");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  titleCol.addSpacer(2);
  const projected = cur.planned > 0 ? ` · ${formatLoad(cur.volume + cur.planned)} prévus` : "";
  const offline = STALE.length ? " · copie locale" : "";
  const sub = titleCol.addText(`${formatLoad(cur.volume)} cette semaine${projected}${offline}`);
  sub.font = Font.semiboldSystemFont(9.5);
  sub.textColor = COLOR.muted;
  header.addSpacer();
  const badge = header.addStack();
  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);
  badge.borderColor = COLOR.border;
  badge.borderWidth = 1;
  const badgeText = badge.addText(`Semaine ${cur.weekNum}`);
  badgeText.font = Font.boldSystemFont(9);
  badgeText.textColor = COLOR.chest;

  // Le graphique occupe tout l'espace sous l'en-tête
  const size = CHART_SIZE[family] || CHART_SIZE.medium;
  widget.addSpacer(8);
  const labels = await rotatedLabels(weeks, size.width, Device.screenScale());
  const img = widget.addImage(drawBars(weeks, size.width, size.height, labels));
  img.imageSize = new Size(size.width, size.height);
  return widget;
}

async function main() {
  if (config.runsInApp) App.close();
  try {
    const weeks = await getWeeks();
    const family = config.runsInWidget ? (config.widgetFamily || "medium") : "medium";
    const widget = await buildWidget(weeks, family);
    widget.url = `scriptable:///run/${encodeURIComponent(Script.name())}`;
    widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * 30);
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentMedium();
  } catch (error) {
    const errWidget = new ListWidget();
    errWidget.backgroundColor = COLOR.bg;
    const errText = errWidget.addText("ERREUR VOLUME");
    errText.textColor = COLOR.chest;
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
