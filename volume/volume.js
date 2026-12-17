// ============================================================
// FITNESS - VOLUME D'ENTRAÎNEMENT PAR SEMAINE
// Calcul : charge = durée × coefficient d'intensité (volume/config/volume.json),
// et non plus le tonnage. Escalade et pole dance sont comptées avec leur durée.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
const MONTHS = ["JAN", "FÉV", "MAR", "AVR", "MAI", "JUN", "JUL", "AOÛ", "SEP", "OCT", "NOV", "DÉC"];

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
  // Nombre de mois affiché (volume/config/volume.json > load.monthsShown), converti en semaines
  const months = cfg.load.monthsShown;
  if (typeof months !== "number" || !(months >= 1)) {
    throw new Error("Valeur invalide (load.monthsShown) dans volume/config/volume.json : " + JSON.stringify(months));
  }
  const weeksShown = Math.round(months * 52 / 12);
  return load(D).weekly(cfg, sessions, today, weeksShown, planned)
    .map(w => ({ weekNum: w.weekNum, monday: w.monday, volume: w.total, sessions: w.count, planned: w.planned }));
}

const formatLoad = v => `${Math.round(v)} u`;

function drawBars(weeks, width, height) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const max = Math.max(...weeks.map(w => w.volume + (w.planned || 0)), 1);
  const slot = (width * scale) / weeks.length;
  const barW = slot * 0.82;    // barres rapprochées
  const labelH = 11 * scale;   // étiquettes de mois sous les barres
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

    ctx.setTextColor(isCur ? COLOR.white : COLOR.muted);
    ctx.setFont(Font.semiboldSystemFont(8 * scale));
    // Étiquette de mois sous la première barre de chaque mois ; la semaine en cours reste en blanc
    const month = Number(w.monday.slice(5, 7)) - 1;
    const newMonth = i === 0 || month !== Number(weeks[i - 1].monday.slice(5, 7)) - 1;
    if (newMonth) {
      ctx.drawTextInRect(MONTHS[month], new Rect(Math.max(i * slot - slot / 2, 0), chartBottom + gap, slot * 2, labelH));
    }
  });
  return ctx.getImage();
}

function buildWidget(weeks) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(12, 16, 12, 16);

  const cur = weeks[weeks.length - 1];
  const prev = weeks[weeks.length - 2];
  const average = weeks.reduce((a, w) => a + w.volume, 0) / weeks.length;
  const delta = prev && prev.volume > 0 ? Math.round(((cur.volume - prev.volume) / prev.volume) * 100) : null;

  const header = widget.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText("Volume d'entraînement");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  titleCol.addSpacer(2);
  const projected = cur.planned > 0 ? ` · ${formatLoad(cur.volume + cur.planned)} prévus` : "";
  const sub = titleCol.addText(`${formatLoad(cur.volume)} cette semaine${projected}`);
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

  widget.addSpacer(8);
  const img = widget.addImage(drawBars(weeks, 310, 72));
  img.imageSize = new Size(310, 72);
  widget.addSpacer(8);

  const deltaColor = delta === null ? COLOR.white : (delta < 0 ? COLOR.chest : COLOR.green);
  const stats = [
    { name: "Cette sem.", val: formatLoad(cur.volume), dot: COLOR.chest, valColor: COLOR.white },
    { name: "Séances", val: `${cur.sessions}`, dot: COLOR.chest, valColor: COLOR.white },
    { name: `Moy. ${weeks.length} sem.`, val: formatLoad(average), dot: COLOR.legs, valColor: COLOR.white },
    { name: "vs S-1", val: delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta}%`, dot: COLOR.legs, valColor: deltaColor }
  ];

  // Grille 2 colonnes, comme le widget Répartition
  const grid = widget.addStack();
  grid.layoutHorizontally();
  const col1 = grid.addStack();
  col1.layoutVertically();
  grid.addSpacer(24);
  const col2 = grid.addStack();
  col2.layoutVertically();

  stats.forEach((s, idx) => {
    const targetCol = idx % 2 === 0 ? col1 : col2;
    if (idx >= 2) targetCol.addSpacer(7);

    const row = targetCol.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();

    const dot = row.addText("●");
    dot.font = Font.systemFont(10);
    dot.textColor = s.dot;

    row.addSpacer(6);

    const name = row.addText(s.name);
    name.font = Font.semiboldSystemFont(11);
    name.textColor = COLOR.white;

    row.addSpacer();

    const v = row.addText(s.val);
    v.font = Font.boldSystemFont(10.5);
    v.textColor = s.valColor;
  });
  return widget;
}

async function main() {
  if (config.runsInApp) App.close();
  try {
    const weeks = await getWeeks();
    const widget = buildWidget(weeks);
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
