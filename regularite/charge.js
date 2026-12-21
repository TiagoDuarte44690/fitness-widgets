// Variables used by Scriptable.
// icon-color: green; icon-glyph: tachometer-alt;

// ============================================================
// FITNESS - CHARGE
// Anneau segmenté de charge d'entraînement
// ============================================================

const DEBUG = false;

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// ============================================================
// DEBUG
// ============================================================

let currentStep = "Initialisation";

function debug(message, data) {
  if (!DEBUG) return;

  console.log("[CHARGE] " + message);

  if (data !== undefined) {
    console.log(JSON.stringify(data, null, 2));
  }
}

function step(name) {
  currentStep = name;
  debug("▶ " + name);
}

// ============================================================
// CACHE GITHUB
// ============================================================

async function fetchRepo(path, check) {
  const local = FileManager.local();

  const cache = local.joinPath(
    local.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (local.fileExists(cache)) {
    const text = local.readString(cache);

    if (check) check(text);

    debug("Cache : " + path);

    return text;
  }

  debug("Téléchargement : " + path);

  const request = new Request(
    RAW_BASE + path + "?t=" + Date.now()
  );

  request.timeoutInterval = 30;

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

  const code = await fetchRepo(path);

  new Function("module", "exports", code)(
    module,
    module.exports
  );

  return module.exports;
}

async function importJson(path) {
  const text = await fetchRepo(path, text => {
    try {
      JSON.parse(text);
    } catch (error) {
      throw new Error("JSON invalide : " + path);
    }
  });

  return JSON.parse(text);
}

// ============================================================
// DESIGN
// ============================================================

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  track: new Color("#2D2345")
};

const MAX_RATIO = 2;

const SEGMENTS = 40;

const START = 135;
const SPAN = 270;

const RING_WIDTH = 11;
const GAP = 1.7;

// Intensité des segments non atteints
const INACTIVE_ALPHA = 0.22;

// Intensité des séances prévues
const PLANNED_ALPHA = 0.55;

// ============================================================
// ZONES DE CHARGE
// ============================================================

const ZONES = [
  {
    max: 0.8,
    hex: "#00D2FF",
    label: "FAIBLE"
  },
  {
    max: 1.1,
    hex: "#2EE59D",
    label: "NORMALE"
  },
  {
    max: 1.3,
    hex: "#E8D34D",
    label: "SOUTENUE"
  },
  {
    max: 1.5,
    hex: "#FF9800",
    label: "IMPORTANTE"
  },
  {
    max: Infinity,
    hex: "#FF404C",
    label: "ÉLEVÉE"
  }
];

function getZone(ratio) {
  return ZONES.find(z => ratio < z.max)
    || ZONES[ZONES.length - 1];
}

// ============================================================
// RÉCUPÉRATION DES DONNÉES
// ============================================================

async function getLoad() {
  step("Import des modules");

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

  step("Configuration");

  const cfg = build({
    detection,
    objectif,
    volume
  });

  const today = D.isoOf(new Date());

  step("Chargement FitNotes");

  const table = await data.load(source.bookmark);

  step("Historique");

  const {
    sessions,
    planned
  } = history(D).build(table, cfg, today);

  step("Calcul de charge");

  const {
    acute,
    chronicWeekly,
    ratio
  } = load(D).acuteChronic(cfg, sessions, today);

  const end = D.addDays(today, cfg.load.acuteDays);

  const ahead = (planned || [])
    .filter(s => s.date > today && s.date <= end)
    .reduce((t, s) => t + (s.load || 0), 0);

  const valid =
    chronicWeekly > 0 &&
    ratio !== null &&
    Number.isFinite(ratio);

  const result = {
    ratio: valid ? ratio : null,

    acute,
    chronicWeekly,

    projected: valid
      ? (acute + ahead) / chronicWeekly
      : null,

    hasPlanned: ahead > 0
  };

  debug("Résultat", result);

  return result;
}

// ============================================================
// FORMATAGE
// ============================================================

function formatDelta(ratio) {
  const delta = Math.round((ratio - 1) * 100);

  if (delta === 0) return "Stable";

  return (delta > 0 ? "+" : "") + delta + " %";
}

function angle(ratio) {
  return START + SPAN *
    Math.min(
      Math.max(ratio, 0),
      MAX_RATIO
    ) / MAX_RATIO;
}

// ============================================================
// GÉOMÉTRIE
// ============================================================

function pointAt(cx, cy, radius, deg) {
  const rad = deg * Math.PI / 180;

  return new Point(
    cx + radius * Math.cos(rad),
    cy + radius * Math.sin(rad)
  );
}

function sector(cx, cy, rOut, rIn, from, to) {
  const steps = 5;
  const points = [];

  // Bord extérieur
  for (let i = 0; i <= steps; i++) {
    points.push(
      pointAt(
        cx, cy, rOut,
        from + (to - from) * i / steps
      )
    );
  }

  // Bord intérieur
  for (let i = steps; i >= 0; i--) {
    points.push(
      pointAt(
        cx, cy, rIn,
        from + (to - from) * i / steps
      )
    );
  }

  const path = new Path();

  path.addLines(points);
  path.closeSubpath();

  return path;
}

// ============================================================
// DESSIN DU CADRAN
// ============================================================

function drawRing(d, size) {
  step("Initialisation du cadran");

  const scale = Device.screenScale();
  const px = size * scale;

  const ctx = new DrawContext();

  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  ctx.setTextAlignedCenter();

  const c = px / 2;

  const rOut = c - 2 * scale;
  const rIn = rOut - RING_WIDTH * scale;

  const slice = SPAN / SEGMENTS;

  const valid =
    d.ratio !== null &&
    Number.isFinite(d.ratio);

  const currentAngle = valid
    ? angle(d.ratio)
    : START;

  const projectedAngle =
    valid &&
    d.hasPlanned &&
    Number.isFinite(d.projected)
      ? angle(d.projected)
      : currentAngle;

  // ==========================================================
  // ANNEAU MULTICOLORE
  // ==========================================================

  step("Dessin des segments");

  for (let i = 0; i < SEGMENTS; i++) {
    const from = START + i * slice + GAP / 2;

    const to = START + (i + 1) * slice - GAP / 2;

    const middle = (from + to) / 2;

    const ratio =
      (middle - START) / SPAN * MAX_RATIO;

    const zone = getZone(ratio);

    let color;

    if (!valid) {
      // Aucune référence disponible
      color = COLOR.track;

    } else if (middle <= currentAngle) {
      // Charge réalisée : couleur vive
      color = new Color(zone.hex);

    } else if (middle <= projectedAngle) {
      // Charge prévue : couleur intermédiaire
      color = new Color(
        zone.hex,
        PLANNED_ALPHA
      );

    } else {
      // Zone non atteinte : couleur assombrie
      color = new Color(
        zone.hex,
        INACTIVE_ALPHA
      );
    }

    ctx.setFillColor(color);

    ctx.addPath(
      sector(c, c, rOut, rIn, from, to)
    );

    ctx.fillPath();
  }

  // ==========================================================
  // POINT BLANC SUR LE SEGMENT ACTUEL
  // ==========================================================

  step("Repère de charge");

  if (valid) {
    // Centre du segment correspondant
    const index = Math.min(
      SEGMENTS - 1,
      Math.max(
        0,
        Math.floor((currentAngle - START) / slice)
      )
    );

    const markerAngle =
      START + (index + 0.5) * slice;

    // Position au milieu de l'épaisseur de l'anneau
    const radius = (rOut + rIn) / 2;

    const p = pointAt(
      c,
      c,
      radius,
      markerAngle
    );

    // Petit contour sombre pour le contraste
    const outer = 4.2 * scale;

    ctx.setFillColor(
      new Color("#0B0813", 0.9)
    );

    ctx.fillEllipse(
      new Rect(
        p.x - outer,
        p.y - outer,
        outer * 2,
        outer * 2
      )
    );

    // Point blanc
    const r = 3 * scale;

    ctx.setFillColor(COLOR.white);

    ctx.fillEllipse(
      new Rect(
        p.x - r,
        p.y - r,
        r * 2,
        r * 2
      )
    );
  }

  // ==========================================================
  // TEXTE CENTRAL
  // ==========================================================

  step("Texte central");

  function line(text, font, color, y, h) {
    ctx.setFont(font);
    ctx.setTextColor(color);

    ctx.drawTextInRect(
      String(text),
      new Rect(
        c - rIn,
        y,
        rIn * 2,
        h
      )
    );
  }

  if (valid) {
    const zone = getZone(d.ratio);

    // Niveau de charge
    line(
      zone.label,
      Font.heavySystemFont(16 * scale),
      new Color(zone.hex),
      c - 25 * scale,
      22 * scale
    );

    // Écart par rapport à la charge habituelle
    line(
      formatDelta(d.ratio),
      Font.heavySystemFont(24 * scale),
      COLOR.white,
      c - 4 * scale,
      29 * scale
    );

    line(
      "VS HABITUELLE",
      Font.boldSystemFont(7 * scale),
      COLOR.muted,
      c + 23 * scale,
      10 * scale
    );

  } else {
    line(
      "—",
      Font.heavySystemFont(28 * scale),
      COLOR.muted,
      c - 20 * scale,
      35 * scale
    );

    line(
      "SANS RÉFÉRENCE",
      Font.boldSystemFont(8 * scale),
      COLOR.muted,
      c + 12 * scale,
      12 * scale
    );
  }

  step("Export image");

  return ctx.getImage();
}

// ============================================================
// WIDGET
// ============================================================

async function main() {
  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);

  try {
    const d = await getLoad();

    step("Création du widget");

    const image = drawRing(d, 135);

    const body = w.addStack();

    const img = body.addImage(image);

    img.imageSize = new Size(135, 135);

    w.refreshAfterDate = new Date(
      Date.now() + 30 * 60000
    );

    debug("✓ Widget terminé");

  } catch (error) {
    console.error("ÉTAPE : " + currentStep);
    console.error(String(error));
    console.error(String(error.stack || ""));

    const t = w.addText(
      "ERREUR\n" +
      currentStep + "\n\n" +
      String(error.message || error)
    );

    t.font = Font.systemFont(10);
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