// Variables used by Scriptable.
// icon-color: green; icon-glyph: tachometer-alt;

// ============================================================
// FITNESS - CHARGE V3 DEBUG
// ============================================================

const DEBUG = true;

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

function success(name) {
  debug("✓ " + name);
}

function logError(error) {
  console.error("================================");
  console.error("ERREUR FITNESS CHARGE");
  console.error("ÉTAPE : " + currentStep);
  console.error("MESSAGE : " + String(error));
  console.error("STACK : " + String(error.stack || "N/A"));
  console.error("================================");
}

// ============================================================
// CACHE
// ============================================================

async function fetchRepo(path, check) {
  debug("Chargement : " + path);

  const local = FileManager.local();

  const cache = local.joinPath(
    local.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (local.fileExists(cache)) {
    debug("Cache local : " + path);

    const text = local.readString(cache);

    if (check) check(text);

    return text;
  }

  debug("Téléchargement GitHub : " + path);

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

  success("Téléchargé : " + path);

  return text;
}

// ============================================================
// IMPORT MODULES
// ============================================================

async function importRemote(path) {
  debug("Import module : " + path);

  const module = { exports: {} };

  const code = await fetchRepo(path);

  new Function("module", "exports", code)(
    module,
    module.exports
  );

  success("Module importé : " + path);

  return module.exports;
}

async function importJson(path) {
  const text = await fetchRepo(path, text => {
    JSON.parse(text);
  });

  return JSON.parse(text);
}

// ============================================================
// CONFIGURATION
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
// DONNÉES SPORTIVES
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

  success("Tous les modules importés");

  step("Construction configuration");

  const cfg = build({
    detection,
    objectif,
    volume
  });

  const today = D.isoOf(new Date());

  debug("Date : " + today);

  step("Chargement FitNotes");

  const table = await data.load(source.bookmark);

  success("FitNotes chargé");

  step("Construction historique");

  const {
    sessions,
    planned
  } = history(D).build(table, cfg, today);

  debug("Séances réalisées : " + sessions.length);
  debug("Séances prévues : " + (planned || []).length);

  step("Calcul charge aiguë et chronique");

  const {
    acute,
    chronicWeekly,
    ratio
  } = load(D).acuteChronic(cfg, sessions, today);

  debug("Résultats", {
    acute,
    chronicWeekly,
    ratio
  });

  step("Calcul prévisionnel");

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

  debug("Résultat final", result);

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
    Math.min(Math.max(ratio, 0), MAX_RATIO)
    / MAX_RATIO;
}

// ============================================================
// GÉOMÉTRIE
// ============================================================

function sector(cx, cy, rOut, rIn, from, to) {
  const steps = 4;

  const at = (r, deg) => {
    const rad = deg * Math.PI / 180;

    return new Point(
      cx + r * Math.cos(rad),
      cy + r * Math.sin(rad)
    );
  };

  const points = [];

  for (let i = 0; i <= steps; i++) {
    points.push(
      at(rOut, from + (to - from) * i / steps)
    );
  }

  for (let i = steps; i >= 0; i--) {
    points.push(
      at(rIn, from + (to - from) * i / steps)
    );
  }

  const path = new Path();

  path.addLines(points);
  path.closeSubpath();

  return path;
}

// ============================================================
// DESSIN
// ============================================================

function drawRing(d, size) {
  step("Initialisation DrawContext");

  const scale = Device.screenScale();
  const px = size * scale;

  debug("Dimensions", { size, scale, px });

  const ctx = new DrawContext();

  ctx.size = new Size(px, px);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  ctx.setTextAlignedCenter();

  const c = px / 2;

  const rOut = c - 2 * scale;
  const rIn = rOut - 11 * scale;

  const slice = SPAN / SEGMENTS;
  const gap = 1.7;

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

  debug("Angles", {
    currentAngle,
    projectedAngle
  });

  // ==========================================================
  // SEGMENTS
  // ==========================================================

  step("Dessin des segments");

  for (let i = 0; i < SEGMENTS; i++) {
    const from = START + i * slice + gap / 2;
    const to = START + (i + 1) * slice - gap / 2;

    const middle = (from + to) / 2;

    const ratio = (middle - START) / SPAN * MAX_RATIO;

    const zone = getZone(ratio);

    let color = COLOR.track;

    if (valid && middle <= currentAngle) {
      color = new Color(zone.hex);
    } else if (valid && middle <= projectedAngle) {
      color = new Color(zone.hex, 0.35);
    }

    try {
      const path = sector(
        c, c, rOut, rIn, from, to
      );

      ctx.setFillColor(color);
      ctx.addPath(path);
      ctx.fillPath();

    } catch (error) {
      throw new Error(
        "Segment " + i + " : " + String(error)
      );
    }
  }

  success("Segments dessinés");

  // ==========================================================
  // REPÈRE
  // ==========================================================

  step("Dessin du repère blanc");

  if (valid) {
    const rad = currentAngle * Math.PI / 180;

    const r = 2.2 * scale;
    const radius = rIn - 5 * scale;

    const x = c + radius * Math.cos(rad);
    const y = c + radius * Math.sin(rad);

    ctx.setFillColor(COLOR.white);

    const rect = new Rect(
      x - r,
      y - r,
      r * 2,
      r * 2
    );

    ctx.fillEllipse(rect);
  }

  // ==========================================================
  // TEXTE
  // ==========================================================

  step("Dessin du texte central");

  function line(text, font, color, y, h) {
    ctx.setFont(font);
    ctx.setTextColor(color);

    const rect = new Rect(
      c - rIn,
      y,
      rIn * 2,
      h
    );

    ctx.drawTextInRect(String(text), rect);
  }

  if (valid) {
    const zone = getZone(d.ratio);

    line(
      zone.label,
      Font.heavySystemFont(16 * scale),
      new Color(zone.hex),
      c - 25 * scale,
      22 * scale
    );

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

  const image = ctx.getImage();

  success("Image générée");

  return image;
}

// ============================================================
// WIDGET
// ============================================================

async function main() {
  console.log("================================");
  console.log("FITNESS CHARGE — DEBUG V3");
  console.log("================================");

  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;
  w.setPadding(10, 10, 10, 10);

  try {
    step("Récupération des données");

    const d = await getLoad();

    step("Création du widget");

    const image = drawRing(d, 135);

    step("Insertion image");

    const body = w.addStack();

    const img = body.addImage(image);

    img.imageSize = new Size(135, 135);

    w.refreshAfterDate = new Date(
      Date.now() + 30 * 60000
    );

    success("Widget terminé");

  } catch (error) {
    logError(error);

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