// Variables used by Scriptable.
// icon-color: green; icon-glyph: tachometer-alt;

// ============================================================
// FITNESS - CHARGE D'ENTRAÎNEMENT
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// ============================================================
// CHARGEMENT DU DÉPÔT
// ============================================================

async function fetchRepo(path, check) {
  const local = FileManager.local();

  const cache = local.joinPath(
    local.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (local.fileExists(cache)) {
    return local.readString(cache);
  }

  const request = new Request(
    RAW_BASE + path + "?t=" + Date.now()
  );

  const text = await request.loadString();

  if (request.response.statusCode !== 200) {
    throw new Error(
      "HTTP " + request.response.statusCode + " : " + path
    );
  }

  if (check) check(text);

  local.writeString(cache, text);

  return text;
}

async function importRemote(path) {
  const module = { exports: {} };

  new Function(
    "module",
    "exports",
    await fetchRepo(path)
  )(module, module.exports);

  return module.exports;
}

async function importJson(path) {
  const text = await fetchRepo(path, value => {
    JSON.parse(value);
  });

  return JSON.parse(text);
}

// ============================================================
// COULEURS
// ============================================================

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  track: new Color("#2D2345"),

  cyan: new Color("#00D2FF"),
  green: new Color("#2EE59D"),
  yellow: new Color("#E6E84A"),
  orange: new Color("#FF9800"),
  red: new Color("#FF2E48")
};

// ============================================================
// PARAMÈTRES DE LA JAUGE
// ============================================================

const RING = {
  size: 135,
  segments: 48,

  start: 225,
  span: 270,
  maxRatio: 2,

  gap: 1.5,
  thickness: 11,
  margin: 3,

  dotRadius: 2.2,
  dotOffset: 6
};

// ============================================================
// RÉCUPÉRATION DE LA CHARGE
// ============================================================

async function getLoad() {
  const [
    build,
    detection,
    objectif,
    volume,
    source,
    D,
    history,
    load,
    data
  ] = await Promise.all([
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

  const cfg = build({
    detection,
    objectif,
    volume
  });

  const today = D.isoOf(new Date());

  const table = await data.load(source.bookmark);

  const { sessions, planned } =
    history(D).build(table, cfg, today);

  // Semaines calendaires complètes précédentes : ne pas inclure la semaine en cours.
  const weeks = Math.max(1, Math.round(cfg.load.chronicDays / 7));
  const rows = load(D).weekly(cfg, sessions, today, weeks + 1, planned);
  const current = rows[rows.length - 1];
  const previous = rows.slice(0, -1);
  const baseline = previous.reduce((sum, w) => sum + w.total, 0) / weeks;
  const actual = current.total;
  const forecast = actual + current.planned;

  return {
    acute: actual,
    chronicWeekly: baseline,
    ratio: baseline > 0 ? actual / baseline : null,
    projected: baseline > 0 ? forecast / baseline : null,
    hasPlanned: current.planned > 0
  };
}

// ============================================================
// COULEURS ET STATUTS
// ============================================================

// Base 100 = moyenne des quatre semaines complètes précédentes.
// Les mêmes seuils servent aux segments, au statut et au prévisionnel.
function zone(ratio) {
  if (ratio < 0.8) return { label: "FAIBLE", hex: "#00D2FF" };
  if (ratio < 1.2) return { label: "NORMALE", hex: "#2EE59D" };
  if (ratio < 1.3) return { label: "SOUTENUE", hex: "#E6E84A" };
  if (ratio < 1.5) return { label: "ÉLEVÉE", hex: "#FF9800" };
  return { label: "TRÈS ÉLEVÉE", hex: "#FF2E48" };
}

function segmentColor(ratio, alpha = 1) {
  return new Color(zone(ratio).hex, alpha);
}

function statusColor(ratio) {
  return segmentColor(ratio);
}

function statusLabel(ratio) {
  return zone(ratio).label;
}

function formatPercent(ratio) {
  return Math.round(Math.max(0, ratio) * 100) + "%";
}

// ============================================================
// GÉOMÉTRIE
// ============================================================

function pointAt(cx, cy, radius, angle) {
  const rad = (angle - 90) * Math.PI / 180;

  return new Point(
    cx + radius * Math.cos(rad),
    cy + radius * Math.sin(rad)
  );
}

function sector(cx, cy, rOut, rIn, from, to) {
  const steps = Math.max(
    3,
    Math.ceil((to - from) / 2)
  );

  const points = [];

  for (let i = 0; i <= steps; i++) {
    const angle = from + (to - from) * i / steps;

    points.push(pointAt(cx, cy, rOut, angle));
  }

  for (let i = steps; i >= 0; i--) {
    const angle = from + (to - from) * i / steps;

    points.push(pointAt(cx, cy, rIn, angle));
  }

  const path = new Path();

  path.addLines(points);
  path.closeSubpath();

  return path;
}

// ============================================================
// DESSIN DE LA JAUGE
// ============================================================

function drawRing(d, size) {
  const scale = Device.screenScale();
  const px = size * scale;

  const ctx = new DrawContext();

  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = false;
  ctx.setTextAlignedCenter();

  const c = px / 2;

  const rOut = c - RING.margin * scale;
  const rIn = rOut - RING.thickness * scale;

  const step = RING.span / RING.segments;

  // ----------------------------------------------------------
  // Aucun historique disponible
  // ----------------------------------------------------------

  if (d.ratio === null) {
    ctx.setFont(Font.boldSystemFont(16 * scale));
    ctx.setTextColor(COLOR.muted);

    ctx.drawTextInRect(
      "N/D",
      new Rect(
        0,
        c - 12 * scale,
        px,
        26 * scale
      )
    );

    return ctx.getImage();
  }

  // Deux couches : prévision en teinte claire, réalisé en couleur pleine.
  const ratio = Math.max(0, d.ratio);
  const projected = Math.max(ratio, d.projected ?? ratio);
  const count = value => Math.min(RING.segments,
    Math.ceil(Math.max(0, value) / RING.maxRatio * RING.segments));
  const filled = count(ratio);
  const forecastFilled = count(projected);

  for (let i = 0; i < RING.segments; i++) {
    const from = RING.start + i * step + RING.gap / 2;
    const to = RING.start + (i + 1) * step - RING.gap / 2;
    const segmentRatio = ((i + 0.5) / RING.segments) * RING.maxRatio;
    const color = segmentColor(segmentRatio);
    if (i < filled) ctx.setFillColor(color);
    else if (i < forecastFilled) {
      // Mélange avec le fond : même code couleur, moins saturé visuellement.
      ctx.setFillColor(segmentColor(segmentRatio, 0.38));
    } else ctx.setFillColor(COLOR.track);
    ctx.addPath(sector(c, c, rOut, rIn, from, to));
    ctx.fillPath();
  }

  // Repère fixe à 100 % : la charge hebdomadaire habituelle.
  const referenceAngle = RING.start + RING.span / RING.maxRatio;
  ctx.setFillColor(new Color("#FFFFFF", 0.85));
  ctx.addPath(sector(c, c, rOut + scale, rIn - scale,
    referenceAngle - 0.8, referenceAngle + 0.8));
  ctx.fillPath();

  // ----------------------------------------------------------
  // Point blanc intérieur
  // ----------------------------------------------------------

  if (filled > 0) {
    const lastIndex = filled - 1;

    const angle =
      RING.start + (lastIndex + 0.5) * step;

    const dotRadius = RING.dotRadius * scale;

    const dotDistance =
      rIn - RING.dotOffset * scale;

    const p = pointAt(
      c,
      c,
      dotDistance,
      angle
    );

    ctx.setFillColor(COLOR.white);

    ctx.fillEllipse(
      new Rect(
        p.x - dotRadius,
        p.y - dotRadius,
        dotRadius * 2,
        dotRadius * 2
      )
    );
  }

  // ----------------------------------------------------------
  // Informations centrales
  // ----------------------------------------------------------

  const color = statusColor(ratio);
  const label = statusLabel(ratio);
  const percent = formatPercent(ratio);

  function line(text, font, color, y, h, width) {
    ctx.setFont(font);
    ctx.setTextColor(color);

    ctx.drawTextInRect(
      text,
      new Rect(
        c - width / 2,
        y,
        width,
        h
      )
    );
  }

  // Taille adaptée à la longueur du statut
  const labelSize =
    label.length > 9 ? 10 :
    label.length > 7 ? 12 : 14;

  // Statut
  line(
    label,
    Font.heavySystemFont(labelSize * scale),
    color,
    c - 27 * scale,
    16 * scale,
    94 * scale
  );

  // Pourcentage
  const percentSize =
    percent.length > 4 ? 25 : 30;

  line(
    percent,
    Font.heavySystemFont(percentSize * 0.75 * scale),
    COLOR.white,
    c - 10 * scale,
    35 * scale,
    100 * scale
  );

  // Légende
  line(
    d.hasPlanned ? "PRÉV. " + formatPercent(d.projected) : "VS HABITUELLE",
    Font.boldSystemFont(9 * scale),
    d.hasPlanned ? statusColor(d.projected) : COLOR.muted,
    c + 26 * scale,
    13 * scale,
    100 * scale
  );

  return ctx.getImage();
}

// ============================================================
// WIDGET
// ============================================================

async function main() {
  if (config.runsInApp) {
    App.close();
  }

  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);

  try {
    const d = await getLoad();

    const body = w.addStack();

    body.layoutVertically();
    body.centerAlignContent();

    // Même méthode que tes autres widgets : le toucher n'ouvre rien
    body.setAction("", { id: "noop" });

    const img = body.addImage(
      drawRing(d, RING.size)
    );

    img.imageSize = new Size(
      RING.size,
      RING.size
    );

    img.centerAlignImage();

    w.refreshAfterDate = new Date(
      Date.now() + 30 * 60000
    );

  } catch (error) {
    const t = w.addText(
      "ERREUR\n" + String(error.message || error)
    );

    t.font = Font.systemFont(9);
    t.textColor = COLOR.white;
  }

  if (config.runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentSmall();
  }

  Script.complete();
}

await main();