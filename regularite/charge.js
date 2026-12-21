// Variables used by Scriptable.
// icon-color: green; icon-glyph: tachometer-alt;

// ============================================================
// FITNESS - CHARGE (petit widget)
// Ratio : charge des 7 derniers jours / moyenne hebdomadaire
// des 28 derniers jours.
//
// Anneau segmenté :
// - Cyan : charge faible
// - Vert : charge optimale
// - Jaune : vigilance
// - Orange : charge élevée
// - Rouge : charge très élevée
//
// Centre : écart en % par rapport à la charge habituelle.
// Point blanc : dernier segment coloré.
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
  return JSON.parse(
    await fetchRepo(path, text => {
      try {
        JSON.parse(text);
      } catch (error) {
        throw new Error(
          "JSON invalide dans " + path + " : " + error.message
        );
      }
    })
  );
}

// ============================================================
// DESIGN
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
// PARAMÈTRES DE L'ANNEAU
// ============================================================

const RING = {
  size: 135,
  segments: 48,

  start: 225,
  span: 270,

  maxRatio: 2,

  gap: 1.5,
  thickness: 12,
  margin: 3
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

  const {
    acute,
    chronicWeekly,
    ratio
  } = load(D).acuteChronic(cfg, sessions, today);

  const end = D.addDays(today, cfg.load.acuteDays);

  const ahead = (planned || [])
    .filter(s => s.date > today && s.date <= end)
    .reduce((total, s) => total + (s.load || 0), 0);

  return {
    acute,
    chronicWeekly,

    ratio:
      Number.isFinite(ratio) && chronicWeekly > 0
        ? ratio
        : null,

    projected:
      chronicWeekly > 0
        ? (acute + ahead) / chronicWeekly
        : null,

    hasPlanned: ahead > 0
  };
}

// ============================================================
// COULEURS ET STATUTS
// ============================================================

function segmentColor(ratio) {
  if (ratio < 0.8) return COLOR.cyan;
  if (ratio < 1.15) return COLOR.green;
  if (ratio < 1.3) return COLOR.yellow;
  if (ratio < 1.5) return COLOR.orange;

  return COLOR.red;
}

function statusColor(ratio) {
  if (ratio < 0.8) return COLOR.cyan;
  if (ratio <= 1.3) return COLOR.green;
  if (ratio <= 1.5) return COLOR.orange;

  return COLOR.red;
}

function statusLabel(ratio) {
  if (ratio < 0.8) return "FAIBLE";
  if (ratio <= 1.3) return "OPTIMALE";
  if (ratio <= 1.5) return "ÉLEVÉE";

  return "TRÈS ÉLEVÉE";
}

function formatPercent(ratio) {
  const percent = Math.round((ratio - 1) * 100);

  if (percent > 0) return `+${percent}%`;

  if (percent < 0) return `${percent}%`;

  return "0%";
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

    points.push(
      pointAt(cx, cy, rOut, angle)
    );
  }

  for (let i = steps; i >= 0; i--) {
    const angle = from + (to - from) * i / steps;

    points.push(
      pointAt(cx, cy, rIn, angle)
    );
  }

  const path = new Path();

  path.addLines(points);
  path.closeSubpath();

  return path;
}

// ============================================================
// DESSIN DU WIDGET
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
  const gap = RING.gap;

  // ----------------------------------------------------------
  // Aucun historique disponible
  // ----------------------------------------------------------

  if (d.ratio === null) {
    ctx.setFont(Font.boldSystemFont(14 * scale));
    ctx.setTextColor(COLOR.muted);

    ctx.drawTextInRect(
      "N/D",
      new Rect(
        0,
        c - 10 * scale,
        px,
        22 * scale
      )
    );

    return ctx.getImage();
  }

  // ----------------------------------------------------------
  // Nombre de segments remplis
  // ----------------------------------------------------------

  const ratio = Math.max(0, d.ratio);

  const progress = Math.min(
    ratio / RING.maxRatio,
    1
  );

  const filled = ratio > 0
    ? Math.max(
        1,
        Math.ceil(progress * RING.segments)
      )
    : 0;

  // ----------------------------------------------------------
  // Anneau segmenté
  // ----------------------------------------------------------

  for (let i = 0; i < RING.segments; i++) {
    const from =
      RING.start + i * step + gap / 2;

    const to =
      RING.start + (i + 1) * step - gap / 2;

    const segmentRatio =
      ((i + 0.5) / RING.segments) * RING.maxRatio;

    const color = i < filled
      ? segmentColor(segmentRatio)
      : COLOR.track;

    ctx.setFillColor(color);

    ctx.addPath(
      sector(c, c, rOut, rIn, from, to)
    );

    ctx.fillPath();
  }

  // ----------------------------------------------------------
  // Point blanc à l'intérieur de l'anneau
  // Aligné exactement sur le dernier segment coloré
  // ----------------------------------------------------------

  if (filled > 0) {
    const lastIndex = filled - 1;

    const angle =
      RING.start + (lastIndex + 0.5) * step;

    const dotRadius = 2.4 * scale;

    const dotDistance =
      rIn - 4.5 * scale;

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

  const line = (text, font, color, y, h) => {
    ctx.setFont(font);
    ctx.setTextColor(color);

    ctx.drawTextInRect(
      text,
      new Rect(
        8 * scale,
        y,
        px - 16 * scale,
        h
      )
    );
  };

  // Statut de la charge

  line(
    label,
    Font.heavySystemFont(14 * scale),
    color,
    c - 28 * scale,
    19 * scale
  );

  // Écart par rapport à la charge habituelle

  line(
    percent,
    Font.heavySystemFont(29 * scale),
    COLOR.white,
    c - 10 * scale,
    36 * scale
  );

  // Légende

  line(
    "VS HABITUELLE",
    Font.boldSystemFont(8 * scale),
    COLOR.muted,
    c + 22 * scale,
    12 * scale
  );

  return ctx.getImage();
}

// ============================================================
// WIDGET
// ============================================================

async function main() {
  if (config.runsInApp) App.close();

  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);

  try {
    const d = await getLoad();

    // Stack couvrant la zone du widget

    const body = w.addStack();

    body.layoutVertically();
    body.centerAlignContent();

    // Action invisible : ne pas ouvrir le script

    if (typeof body.setAction === "function") {
      body.setAction("", { id: "noop" });
    }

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

  if (config runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentSmall();
  }

  Script.complete();
}

await main();