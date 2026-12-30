// ============================================================
// FITNESS - TABLEAU DE BORD (refonte de "Objectif semaine")
// Interface uniquement : tous les calculs sont dans les moteurs shared/Sport*.js
// et tous les paramètres dans objectif/config/, volume/config/ et shared/config/.
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
const MONTHS = ["JAN", "FÉV", "MAR", "AVR", "MAI", "JUN", "JUL", "AOÛ", "SEP", "OCT", "NOV", "DÉC"];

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

async function loadEngine() {
  const [build, detection, objectif, volume, source, history, quotas, recovery, recommend, dates, data] = await Promise.all([
    importRemote("shared/SportConfig.js"),
    importJson("shared/config/detection.json"),
    importJson("objectif/config/objectif.json"),
    importJson("volume/config/volume.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/SportHistory.js"),
    importRemote("shared/SportQuotas.js"),
    importRemote("shared/SportRecovery.js"),
    importRemote("shared/SportRecommend.js"),
    importRemote("shared/SportDates.js"),
    importRemote("shared/FitNotesData.js")
  ]);
  const D = dates;
  return {
    cfg: build({ detection, objectif, volume }), D, bookmark: source.bookmark,
    H: history(D), Q: quotas(D), R: recovery(D), K: recommend(), data
  };
}

const COLOR = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  track: new Color("#221B36"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  pink: new Color("#FF007F"),
  pinkLight: new Color("#FF66C4"),
  cyan: new Color("#00D2FF"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9800"),
  red: new Color("#FF2E2E"),
  purple: new Color("#A355FF")
};
const PRIORITY_COLOR = { 0: COLOR.pink, 1: COLOR.pink, 2: COLOR.cyan, 3: COLOR.muted };

// Largeurs fixes, alignées sur les autres widgets
const CONTENT_W = 310;
const GRID_GAP = 8;
const TILE_W = (CONTENT_W - GRID_GAP) / 2;
const TILE_BAR_W = TILE_W - 14;

const fmt = n => Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1).replace(".", ",");

// 45 -> « 45 min », 135 -> « 2h15 »
function formatMinutes(minutes) {
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}

function roundedBar(ctx, x, y, w, h, color) {
  const path = new Path();
  path.addRoundedRect(new Rect(x, y, w, h), Math.min(h / 2, w / 2), Math.min(h / 2, w / 2));
  ctx.setFillColor(color);
  ctx.addPath(path);
  ctx.fillPath();
}

function newContext(width, height) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  return { ctx, scale };
}

// Barre de progression arrondie
function drawBar(ratio, color, width, height, plannedRatio = 0) {
  const { ctx, scale } = newContext(width, height);
  const w = width * scale, h = height * scale;
  roundedBar(ctx, 0, 0, w, h, COLOR.track);
  // Séances prévues (jours à venir) : même couleur, transparente, derrière la part déjà faite
  const planned = w * Math.min(Math.max(ratio + plannedRatio, 0), 1);
  if (plannedRatio > 0 && planned > 0) roundedBar(ctx, 0, 0, Math.max(planned, h), h, new Color(color.hex, 0.4));
  const fill = w * Math.min(Math.max(ratio, 0), 1);
  if (fill > 0) roundedBar(ctx, 0, 0, Math.max(fill, h), h, color);
  return ctx.getImage();
}

function paceColor(s) {
  if (s.remaining <= 0) return COLOR.green;
  if (s.lag <= 0) return COLOR.cyan;
  return s.lag <= 1 ? COLOR.orange : COLOR.red;
}

function addLabel(widget, text) {
  const t = widget.addText(text.toUpperCase());
  t.font = Font.boldSystemFont(8);
  t.textColor = COLOR.muted;
}

const COL_W = (CONTENT_W - GRID_GAP) / 2;

function addMiniRow(col, title, titleColor, right, rightColor, border) {
  const row = col.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.size = new Size(COL_W, 0);
  row.backgroundColor = COLOR.card;
  row.cornerRadius = 8;
  row.borderColor = border || COLOR.track;
  row.borderWidth = 1;
  row.setPadding(6, 8, 6, 8);
  const name = row.addText(title);
  name.font = Font.boldSystemFont(11);
  name.textColor = titleColor;
  name.lineLimit = 1;
  row.addSpacer();
  const value = row.addText(right);
  value.font = Font.semiboldSystemFont(9.5);
  value.textColor = rightColor;
  value.lineLimit = 1;
}

function addTopRow(col, rank, item) {
  addMiniRow(col, `${rank}. ${item.short || item.label}`, COLOR.white, `${item.duration} min`,
    PRIORITY_COLOR[item.priority], rank === 1 && item.tier === 0 ? COLOR.pink : COLOR.track);
}

function relativeDay(D, date, today) {
  const n = D.diffDays(today, date);
  return n <= 0 ? "auj." : n === 1 ? "hier" : `${n} j`;
}

function addRecentRow(col, E, session, today) {
  const info = E.cfg.activities[session.key] || E.cfg.timed.find(t => t.key === session.key) || {};
  const name = info.short || info.label || session.key;
  addMiniRow(col, name, COLOR.white,
    `${relativeDay(E.D, session.date, today)} · ${Math.round(session.minutes)} min`, COLOR.muted);
}

function addQuotaTile(col, s) {
  const color = paceColor(s);
  const tile = col.addStack();
  tile.layoutVertically();
  tile.size = new Size(TILE_W, 0);
  tile.backgroundColor = COLOR.card;
  tile.cornerRadius = 7;
  tile.setPadding(5, 8, 5, 8);
  const top = tile.addStack();
  top.layoutHorizontally();
  const name = top.addText(s.short);
  name.font = Font.boldSystemFont(10.5);
  name.textColor = COLOR.white;
  name.lineLimit = 1;
  top.addSpacer();
  // Temps fait cette semaine, discret (« ~ » = durée estimée faute de temps saisi dans FitNotes)
  if (s.showMinutes && s.minutes > 0) {
    const time = top.addText(`${s.minutesEstimated ? "~" : ""}${formatMinutes(s.minutes)}`);
    time.font = Font.systemFont(8);
    time.textColor = COLOR.muted;
    time.lineLimit = 1;
    top.addSpacer(5);
  }
  if (s.planned > 0) {
    const plan = top.addText(`+${fmt(s.planned)}`);
    plan.font = Font.systemFont(8);
    plan.textColor = color;
    plan.lineLimit = 1;
    top.addSpacer(4);
  }
  const val = top.addText(`${fmt(s.done)}/${fmt(s.quota)}`);
  val.font = Font.boldSystemFont(10.5);
  val.textColor = color;
  tile.addSpacer(4);
  const bar = tile.addImage(drawBar(s.done / s.quota, color, TILE_BAR_W, 4, (s.planned || 0) / s.quota));
  bar.imageSize = new Size(TILE_BAR_W, 4);
}

function buildWidget(model) {
  const { E, today, states, top, recent, week, family } = model;
  const monday = E.D.addDays(today, -E.D.dayIndex(today));
  const sunday = E.D.addDays(monday, 6);
  const day = iso => Number(iso.slice(8));
  const month = iso => MONTHS[Number(iso.slice(5, 7)) - 1];
  const range = `du ${day(monday)} au ${day(sunday)} ${month(sunday)}`;

  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(family === "large" ? 12 : 10, 16, family === "large" ? 12 : 10, 16);

  if (family === "small") {
    const t = widget.addText("À FAIRE");
    t.font = Font.boldSystemFont(9);
    t.textColor = COLOR.muted;
    widget.addSpacer(4);
    const first = top[0];
    const name = widget.addText(first.label);
    name.font = Font.boldSystemFont(15);
    name.textColor = COLOR.white;
    widget.addSpacer(2);
    const info = widget.addText(`${fmt(first.done)}/${fmt(first.quota)} · ${first.duration} min`);
    info.font = Font.semiboldSystemFont(10);
    info.textColor = PRIORITY_COLOR[first.priority];
    widget.addSpacer(2);
    const state = widget.addText(first.complete ? "Quota atteint" : first.recovery.label);
    state.font = Font.boldSystemFont(10);
    state.textColor = first.recovery.available ? COLOR.green : COLOR.orange;
    return widget;
  }

  // Tout le contenu est dans un bloc unique : le clic sur le widget lance une action sans effet, sans ouvrir Scriptable
  const body = widget.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const header = body.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText(globalThis.OBJECTIF_PREVIOUS_WEEK ? "Semaine précédente" : "Objectif semaine");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  const sub = titleCol.addText(`S${E.D.isoWeek(today)} · ${range}${STALE.length ? " · copie locale" : ""}`);
  sub.font = Font.semiboldSystemFont(9);
  sub.textColor = COLOR.muted;
  header.addSpacer();
  const badge = header.addStack();
  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 5;
  badge.setPadding(2, 6, 2, 6);
  const badgeText = badge.addText(`${day(today)} ${month(today)}`);
  badgeText.font = Font.boldSystemFont(9.5);
  badgeText.textColor = COLOR.pinkLight;
  header.addSpacer(6);
  body.addSpacer(6);

  const topCols = body.addStack();
  const left = topCols.addStack();
  left.layoutVertically();
  topCols.addSpacer(GRID_GAP);
  const right = topCols.addStack();
  right.layoutVertically();
  addLabel(left, "Dernières séances");
  left.addSpacer(2);
  addLabel(right, "À faire");
  right.addSpacer(2);
  recent.forEach((session, i) => {
    addRecentRow(left, E, session, today);
    if (i < recent.length - 1) left.addSpacer(5);
  });
  top.forEach((item, i) => {
    addTopRow(right, i + 1, item);
    if (i < top.length - 1) right.addSpacer(5);
  });

  if (family === "large") {
    body.addSpacer(10);
    const quotaHeader = body.addStack();
    quotaHeader.centerAlignContent();
    addLabel(quotaHeader, "Quotas de la semaine");
    quotaHeader.addSpacer();
    const weekTotal = quotaHeader.addText(`${fmt(week.count)} séance${week.count > 1 ? "s" : ""} · ${formatMinutes(week.minutes)}`);
    weekTotal.font = Font.boldSystemFont(8);
    weekTotal.textColor = COLOR.pinkLight;
    body.addSpacer(2);
    const grid = body.addStack();
    grid.layoutHorizontally();
    const col1 = grid.addStack();
    col1.layoutVertically();
    grid.addSpacer(GRID_GAP);
    const col2 = grid.addStack();
    col2.layoutVertically();
    const cols = [col1, col2];
    states.forEach((s, i) => {
      addQuotaTile(cols[i % 2], s);
      if (i < states.length - 2) cols[i % 2].addSpacer(4);
    });
  }
  return widget;
}

async function main() {
  if (config.runsInApp) App.close();
  try {
    const E = await loadEngine();
    // Semaine précédente (objectif/objectif-precedente.js) : tout est calculé au dimanche écoulé
    const realToday = E.D.isoOf(new Date());
    const today = globalThis.OBJECTIF_PREVIOUS_WEEK ? E.D.addDays(E.D.mondayOf(realToday), -1) : realToday;
    const table = await E.data.load(E.bookmark);
    const { sessions, planned } = E.H.build(table, E.cfg, today);
    const states = E.Q.compute(E.cfg, sessions, today);
    // Séances notées après aujourd'hui : part « prévue » de chaque quota de la semaine
    const plannedStates = E.Q.compute(E.cfg, planned || [], today);
    states.forEach((s, i) => { s.planned = plannedStates[i].done; });
    const recoveries = {};
    states.forEach(s => { recoveries[s.key] = E.R.status(E.cfg.activities[s.key], s.lastDate, today); });
    const { top } = E.K.rank(E.cfg, states, recoveries);
    const family = config.runsInWidget ? (config.widgetFamily || "large") : "large";
    const recent = sessions.filter(x => x.minutes > 0).slice(-3).reverse();
    const monday = E.D.mondayOf(today);
    const weekSessions = sessions.filter(x => x.date >= monday && x.date <= E.D.addDays(monday, 6));
    const week = {
      count: weekSessions.reduce((t, x) => t + x.credit, 0),
      minutes: weekSessions.reduce((t, x) => t + x.minutes, 0)
    };
    const widget = buildWidget({ E, today, states, top, recent, week, family });
    widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * 30);
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentLarge();
  } catch (error) {
    const errWidget = new ListWidget();
    errWidget.backgroundColor = COLOR.bg;
    const errText = errWidget.addText("ERREUR OBJECTIF");
    errText.textColor = COLOR.pink;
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
