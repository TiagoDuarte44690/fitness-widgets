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
  legsDim: new Color("#6A3FA6"),
  chestDim: new Color("#A8286F"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9F1C"),
  cyan: new Color("#00D2FF")
};

const DEFAULT_SPORT_GROUPS = ["Souplesse", "Escalade", "Pole dance", "Badminton"];

// Semaines [{ weekNum, volume (unités de charge), sessions }], la dernière étant la semaine en cours
async function getWeeks() {
  const [build, detection, objectif, volume, source, D, history, load, data, muscleEngine, muscleConfig] = await Promise.all([
    importRemote("shared/SportConfig.js"),
    importJson("shared/config/detection.json"),
    importJson("objectif/config/objectif.json"),
    importJson("volume/config/volume.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/SportDates.js"),
    importRemote("shared/SportHistory.js"),
    importRemote("shared/SportLoad.js"),
    importRemote("shared/FitNotesData.js"),
    importRemote("shared/SportMuscles.js"),
    importJson("shared/config/muscles.json")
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
  const progression = muscleEngine.weeklyProgress(table, muscleConfig, today, weeksShown);
  // Catégorie « Sport » = groupes listés dans volume.json > categories.sport ; le reste est du renforcement
  const sportGroups = new Set((volume.categories && volume.categories.sport) || DEFAULT_SPORT_GROUPS);
  return load(D).weekly(cfg, sessions, today, weeksShown, planned).map(w => {
    const sport = Object.entries(w.byGroup).reduce((t, [group, v]) => sportGroups.has(group) ? t + v : t, 0);
    return {
      weekNum: w.weekNum, monday: w.monday, volume: w.total, minutes: w.minutes, plannedMinutes: w.plannedMinutes || 0, sessions: w.count, planned: w.planned,
      sport, strength: w.total - sport, progression: progression[w.monday]
    };
  });
}

// Taille du graphique selon le format du widget (en points, widget 6,1")
const CHART_SIZE = {
  small: { width: 126, height: 96 },
  medium: { width: 306, height: 94 },
  large: { width: 306, height: 284 }
};

// Hauteur réservée aux numéros de semaine (en points)
const LABEL_HEIGHT = 9;

function drawBars(weeks, width, height) {
  const scale = Device.screenScale();
  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const max = Math.max(...weeks.map(w => w.volume + (w.planned || 0)), 1);
  const axisW = 20 * scale;    // colonne de l'échelle de temps à gauche
  const slot = (width * scale - axisW) / weeks.length;
  const barW = slot * 0.82;    // barres rapprochées
  const labelH = LABEL_HEIGHT * scale;
  const gap = 3 * scale;
  const chartTop = gap;
  const chartBottom = height * scale - labelH - gap;
  const maxH = chartBottom - chartTop;

  // Échelle de temps (heures) : 0h sur la même ligne de base que les barres
  const maxMin = Math.max(...weeks.map(w => (w.minutes || 0) + (w.plannedMinutes || 0)), 1);
  const step = [1, 2, 5, 10, 20, 50].find(n => Math.ceil(maxMin / 60 / n) <= 3) || 50;
  const topHours = Math.ceil(maxMin / 60 / step) * step;
  const yOf = minutes => chartBottom - (minutes / (topHours * 60)) * maxH;
  ctx.setFont(Font.semiboldSystemFont(6 * scale));
  ctx.setTextAlignedRight();
  ctx.setTextColor(COLOR.orange);
  for (let h = 0; h <= topHours; h += step) {
    const y = yOf(h * 60);
    const grid = new Path();
    for (let x = axisW; x < width * scale; x += 5 * scale) {
      grid.move(new Point(x, y));
      grid.addLine(new Point(Math.min(x + 2 * scale, width * scale), y));
    }
    ctx.setStrokeColor(h === 0 ? COLOR.muted : COLOR.border);
    ctx.setLineWidth(0.6 * scale);
    ctx.addPath(grid);
    ctx.strokePath();
    ctx.drawTextInRect(h + "h", new Rect(0, y - 4 * scale, axisW - 4 * scale, 8 * scale));
  }
  ctx.setTextAlignedCenter();

  weeks.forEach((w, i) => {
    const isCur = i === weeks.length - 1;
    const h = Math.max((w.volume / max) * maxH, w.volume > 0 ? 2 * scale : 0);
    // Séances planifiées (notées après aujourd'hui) : barre plus claire au-dessus de la charge réalisée
    const hPlan = w.planned > 0 ? Math.max((w.planned / max) * maxH, 2 * scale) : 0;
    const x = axisW + i * slot + (slot - barW) / 2;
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
      // Segments du bas vers le haut : renforcement (violet) puis sport (rose)
      const hStrength = w.volume > 0 ? h * (w.strength / w.volume) : 0;
      const segments = [
        { top: y + h - hStrength, height: hStrength, color: isCur ? COLOR.legs : COLOR.legsDim },
        { top: y, height: h - hStrength, color: isCur ? COLOR.chest : COLOR.chestDim }
      ].filter(seg => seg.height > 0);
      const radius = Math.min(3 * scale, h / 2, barW / 2);
      // Coins arrondis seulement aux extrémités de la barre : chaque segment est arrondi puis ses jonctions sont comblées
      segments.forEach((seg, k) => {
        const r = Math.min(radius, seg.height / 2);
        const path = new Path();
        path.addRoundedRect(new Rect(x, seg.top, barW, seg.height), r, r);
        ctx.setFillColor(seg.color);
        ctx.addPath(path);
        ctx.fillPath();
        if (segments.length > 1) {
          const flat = Math.min(r, seg.height);
          const flatTop = k === 0 ? seg.top : seg.top + seg.height - flat;
          ctx.setFillColor(seg.color);
          ctx.fillRect(new Rect(x, flatTop, barW, flat));
        }
      });
    }

    // Numéro de semaine discret : petit, gris (blanc pour la semaine en cours)
    ctx.setTextColor(isCur ? COLOR.white : COLOR.muted);
    ctx.setFont(Font.semiboldSystemFont(6 * scale));
    const label = "S" + String(w.weekNum).padStart(2, "0");
    ctx.drawTextInRect(label, new Rect(axisW + i * slot - slot / 2, chartBottom + gap, slot * 2, labelH));
  });
  // Courbe du temps : pointillés orange cerclés de sombre pour rester lisibles sur les barres
  const points = weeks.map((w, i) => new Point(axisW + i * slot + slot / 2, yOf(w.minutes || 0)));
  // Séances prévues (après aujourd'hui) : la courbe monte jusqu'au temps présumé de la semaine
  const last = weeks[weeks.length - 1];
  const projected = last.plannedMinutes > 0
    ? new Point(points[points.length - 1].x, yOf(last.minutes + last.plannedMinutes)) : null;
  const linePoints = projected ? points.slice(0, -1).concat([projected]) : points;
  const dash = 3.5 * scale, hole = 2.5 * scale;
  const dashed = [];
  for (let i = 1; i < linePoints.length; i++) {
    const a = linePoints[i - 1], b = linePoints[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    for (let d = 0; d < len; d += dash + hole) {
      const e = Math.min(d + dash, len);
      const seg = new Path();
      seg.move(new Point(a.x + ux * d, a.y + uy * d));
      seg.addLine(new Point(a.x + ux * e, a.y + uy * e));
      dashed.push(seg);
    }
  }
  [[COLOR.bg, 3.4], [COLOR.orange, 1.5]].forEach(([color, widthPt]) => {
    ctx.setStrokeColor(color);
    ctx.setLineWidth(widthPt * scale);
    dashed.forEach(seg => { ctx.addPath(seg); ctx.strokePath(); });
  });
  if (projected) {
    // Point rose creux = temps de la semaine (fait + prévu) ; il suit les ajouts et suppressions de séances
    const r = 2.8 * scale;
    ctx.setFillColor(COLOR.bg);
    ctx.fillEllipse(new Rect(projected.x - r - scale, projected.y - r - scale, (r + scale) * 2, (r + scale) * 2));
    ctx.setStrokeColor(COLOR.chest);
    ctx.setLineWidth(1.4 * scale);
    ctx.strokeEllipse(new Rect(projected.x - r, projected.y - r, r * 2, r * 2));
  }
  // Courbe de progression : indice base 100, exercices comparés à charge identique.
  const progressPoints = weeks.map((w, i) => ({x: axisW + i * slot + slot / 2, value: w.progression})).filter(p => p.value !== null && p.value !== undefined);
  const progressY = value => chartTop + maxH - (Math.max(80, Math.min(120, value)) - 80) / 40 * maxH;
  const baseY = progressY(100);
  const baseLine = new Path(); baseLine.move(new Point(axisW, baseY)); baseLine.addLine(new Point(width * scale, baseY));
  ctx.setStrokeColor(COLOR.cyan); ctx.setLineWidth(0.65 * scale); ctx.addPath(baseLine); ctx.strokePath();
  for (let i = 1; i < progressPoints.length; i++) {
    const a=progressPoints[i-1], b=progressPoints[i];
    const path=new Path(); path.move(new Point(a.x,progressY(a.value))); path.addLine(new Point(b.x,progressY(b.value)));
    ctx.setStrokeColor(COLOR.bg); ctx.setLineWidth(3.2*scale); ctx.addPath(path); ctx.strokePath();
    ctx.setStrokeColor(COLOR.cyan); ctx.setLineWidth(1.7*scale); ctx.addPath(path); ctx.strokePath();
  }
  progressPoints.forEach((p,i)=>{const r=(i===progressPoints.length-1?2.8:1.9)*scale;ctx.setFillColor(COLOR.bg);ctx.fillEllipse(new Rect(p.x-r-scale,progressY(p.value)-r-scale,(r+scale)*2,(r+scale)*2));ctx.setFillColor(COLOR.cyan);ctx.fillEllipse(new Rect(p.x-r,progressY(p.value)-r,r*2,r*2));});
  points.forEach((point, i) => {
    if (projected && i === points.length - 1) return;  // un seul point pour la semaine en cours
    const r = (i === weeks.length - 1 ? 2.8 : 2) * scale;
    ctx.setFillColor(COLOR.bg);
    ctx.fillEllipse(new Rect(point.x - r - scale, point.y - r - scale, (r + scale) * 2, (r + scale) * 2));
    ctx.setFillColor(COLOR.orange);
    ctx.fillEllipse(new Rect(point.x - r, point.y - r, r * 2, r * 2));
  });
  return ctx.getImage();
}

function buildWidget(weeks, family) {
  const widget = new ListWidget();
  widget.backgroundColor = COLOR.bg;
  widget.setPadding(12, 16, 12, 16);

  // Conteneur qui reçoit tout le contenu : le toucher ne lance plus Scriptable
  const body = widget.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const cur = weeks[weeks.length - 1];
  const header = body.addStack();
  header.centerAlignContent();
  const titleCol = header.addStack();
  titleCol.layoutVertically();
  const title = titleCol.addText("Volume d'entraînement");
  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;
  titleCol.addSpacer(2);
  const legend = titleCol.addStack();
  legend.centerAlignContent();
  [["RENF.", COLOR.legs], ["SPORT", COLOR.chest], ["TEMPS", COLOR.orange], ["PROG. 100", COLOR.cyan]].forEach(([text, color], i) => {
    if (i > 0) legend.addSpacer(8);
    const dot = legend.addStack();
    dot.size = new Size(6, 6);
    dot.cornerRadius = 3;
    dot.backgroundColor = color;
    legend.addSpacer(4);
    const label = legend.addText(text);
    label.font = Font.semiboldSystemFont(8.5);
    label.textColor = color;
  });
  if (STALE.length) {
    legend.addSpacer(8);
    const offline = legend.addText("copie locale");
    offline.font = Font.semiboldSystemFont(9.5);
    offline.textColor = COLOR.muted;
  }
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
  header.addSpacer(6);

  // Le graphique occupe tout l'espace sous l'en-tête
  const size = CHART_SIZE[family] || CHART_SIZE.medium;
  body.addSpacer(8);
  const img = body.addImage(drawBars(weeks, size.width, size.height));
  img.imageSize = new Size(size.width, size.height);
  return widget;
}

async function main() {
  if (config.runsInApp) App.close();
  try {
    const weeks = await getWeeks();
    const family = config.runsInWidget ? (config.widgetFamily || "medium") : "medium";
    const widget = buildWidget(weeks, family);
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
