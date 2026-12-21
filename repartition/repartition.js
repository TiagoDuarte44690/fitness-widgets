// ============================================================
// FITNESS STATS - MUSCLE REPARTITION (v4.3 BULLETPROOF)
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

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
  track: new Color("#221B36"),
  border: new Color("#2D2345"),
  chest: new Color("#FF007F"),
  back: new Color("#2EE59D"),
  biceps: new Color("#00D2FF"),
  triceps: new Color("#FF9F43"),
  legs: new Color("#A355FF"),
  climb: new Color("#FFC312")
};

// Catégories FitNotes -> libellé et couleur (repartition/config/repartition.json)
let CATEGORY_MAP = {};
let BOOKMARK_NAME = "";

async function loadSettings() {
  const [categories, source] = await Promise.all([
    importJson("repartition/config/repartition.json"),
    importJson("shared/config/source.json")
  ]);
  CATEGORY_MAP = {};
  for (const [category, entry] of Object.entries(categories.categories)) {
    if (!COLOR[entry.color]) throw new Error(`Couleur inconnue pour ${category} : ${entry.color}`);
    CATEGORY_MAP[category] = { name: entry.name, color: COLOR[entry.color] };
  }
  BOOKMARK_NAME = source.bookmark;
}

function getWeekInfo(dateStr) {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return null;
  const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return { year: d.getFullYear(), week: weekNo, key: `${d.getFullYear()}-S${String(weekNo).padStart(2, '0')}` };
}

async function getLastWeekData() {
  await loadSettings();
  const { rows } = await (await importRemote("shared/FitNotesData.js")).load(BOOKMARK_NAME);
  if (!rows.length) return { weekNum: 0, groups: [], totalSets: 0 };

  let latestWeekKey = "";
  let latestWeekNum = 0;

  rows.forEach(cols => {
    const info = getWeekInfo(cols[0]);
    if (info && info.key > latestWeekKey) {
      latestWeekKey = info.key;
      latestWeekNum = info.week;
    }
  });

  const groups = {};
  let totalSets = 0;

  rows.forEach(cols => {
    const dateStr = cols[0];
    const category = cols[2];

    const info = getWeekInfo(dateStr);
    if (info && info.key === latestWeekKey && category) {
      const mapped = CATEGORY_MAP[category];
      if (mapped) {
        const gName = mapped.name;
        if (!groups[gName]) {
          groups[gName] = { name: gName, count: 0, color: mapped.color };
        }
        groups[gName].count += 1;
        totalSets += 1;
      }
    }
  });

  const sortedGroups = Object.values(groups).sort((a, b) => b.count - a.count);
  return { weekNum: latestWeekNum, groups: sortedGroups, totalSets };
}

// Barre empilée simple et propre
function drawStackedBar(data, total, width, height) {
  const scale = Device.screenScale();
  const w = width * scale;
  const h = height * scale;
  
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  if (total === 0) return ctx.getImage();

  const radius = h / 2;

  // Track global (fond)
  const bgPath = new Path();
  bgPath.addRoundedRect(new Rect(0, 0, w, h), radius, radius);
  ctx.setFillColor(COLOR.track);
  ctx.addPath(bgPath);
  ctx.fillPath();

  const activeSegments = data.filter(d => d.count > 0);
  let currentX = 0;

  activeSegments.forEach((item) => {
    const segWidth = (item.count / total) * w;
    if (segWidth <= 0) return;

    ctx.setFillColor(item.color);
    ctx.fillRect(new Rect(currentX, 0, segWidth, h));
    currentX += segWidth;
  });

  return ctx.getImage();
}

function buildWidget(dataObj) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(14, 16, 14, 16);

  const { weekNum, groups, totalSets } = dataObj;

  // Conteneur qui reçoit tout le contenu : le toucher ne lance plus Scriptable
  const body = widget.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  // 1. Header
  const header = body.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const titleCol = header.addStack();
  titleCol.layoutVertically();

  const title = titleCol.addText("Répartition Musculaire");
  title.font = Font.boldSystemFont(15);
  title.textColor = COLOR.white;

  titleCol.addSpacer(2);

  const sub = titleCol.addText(`${totalSets} séries ciblées`);
  sub.font = Font.semiboldSystemFont(9.5);
  sub.textColor = COLOR.muted;

  header.addSpacer();

  const badge = header.addStack();
  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);
  badge.borderColor = COLOR.border;
  badge.borderWidth = 1;

  const badgeText = badge.addText(`Semaine ${weekNum}`);
  badgeText.font = Font.boldSystemFont(9);
  badgeText.textColor = COLOR.chest;
  header.addSpacer(6);

  body.addSpacer(12);

  // 2. Barre empilée principale
  const stackedImg = drawStackedBar(groups, totalSets, 310, 8);
  const stackedEl = body.addImage(stackedImg);
  stackedEl.imageSize = new Size(310, 8);

  body.addSpacer(14);

  // 3. Grille 2 colonnes
  const grid = body.addStack();
  grid.layoutHorizontally();

  const col1 = grid.addStack();
  col1.layoutVertically();

  grid.addSpacer();

  const col2 = grid.addStack();
  col2.layoutVertically();

  const displayGroups = groups.slice(0, 6);

  displayGroups.forEach((item, idx) => {
    const targetCol = idx % 2 === 0 ? col1 : col2;

    const row = targetCol.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();

    const dot = row.addText("●");
    dot.font = Font.systemFont(10);
    dot.textColor = item.color;

    row.addSpacer(6);

    const name = row.addText(item.name);
    name.font = Font.semiboldSystemFont(11);
    name.textColor = COLOR.white;

    row.addSpacer(8);

    const pct = Math.round((item.count / totalSets) * 100);
    const val = row.addText(`${item.count}s`);
    val.font = Font.boldSystemFont(10.5);
    val.textColor = COLOR.white;

    const pctText = row.addText(` (${pct}%)`);
    pctText.font = Font.mediumSystemFont(10);
    pctText.textColor = COLOR.muted;

    if (idx < displayGroups.length - 2) targetCol.addSpacer(10);
  });

  return widget;
}

async function main() {
  if (config.runsInApp) App.close();

  try {
    const dataObj = await getLastWeekData();
    const widget = buildWidget(dataObj);

    widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * 30);

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentMedium();
    }
  } catch (error) {
    const errWidget = new ListWidget();
    errWidget.backgroundColor = COLOR.bg;
    const errText = errWidget.addText("ERREUR REPARTITION");
    errText.textColor = COLOR.chest;
    errText.font = Font.boldSystemFont(12);
    errWidget.addSpacer(4);
    const msg = errWidget.addText(error.message);
    msg.textColor = COLOR.white;
    msg.font = Font.systemFont(10);

    if (config.runsInWidget) Script.setWidget(errWidget);
    else await errWidget.presentMedium();
  }
  Script.complete();
}

await main();
