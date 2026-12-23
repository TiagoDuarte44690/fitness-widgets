// ============================================================
// FITNESS - VOLUME D'ENTRAÎNEMENT ANNUEL
// 12 mois glissants · 1 barre par mois
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

const STALE = [];

// ============================================================
// CHARGEMENT DU DÉPÔT
// ============================================================

async function fetchRepo(path, check) {
  const local = FileManager.local();

  const cache = local.joinPath(
    local.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  // Copie locale maintenue par le script de mise à jour
  if (local.fileExists(cache)) {
    return local.readString(cache);
  }

  let text;

  try {
    const request = new Request(
      RAW_BASE + path + "?t=" + Date.now()
    );

    text = await request.loadString();

    if (request.response.statusCode !== 200) {
      throw new Error(
        "HTTP " + request.response.statusCode + " : " + path
      );
    }
  } catch (error) {
    if (!local.fileExists(cache)) throw error;

    STALE.push(path);
    return local.readString(cache);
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
          "JSON invalide dans " + path
        );
      }
    })
  );
}

// ============================================================
// COULEURS
// ============================================================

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
  orange: new Color("#FF9F1C")
};

const DEFAULT_SPORT_GROUPS = [
  "Souplesse",
  "Escalade",
  "Pole dance",
  "Badminton"
];

// ============================================================
// MOIS
// ============================================================

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre"
];

const MONTH_LETTERS = [
  "J", "F", "M", "A", "M", "J",
  "J", "A", "S", "O", "N", "D"
];

function monthKey(date) {
  return (
    date.getFullYear() +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0")
  );
}

// 12 mois glissants, mois actuel inclus
function createMonths() {
  const now = new Date();
  const months = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    months.push({
      key: monthKey(date),
      month: date.getMonth(),
      year: date.getFullYear(),

      volume: 0,
      strength: 0,
      sport: 0,
      minutes: 0,

      planned: 0,
      plannedMinutes: 0,
      sessions: 0,

      current: i === 0
    });
  }

  return months;
}

// ============================================================
// CHARGEMENT DES DONNÉES
// ============================================================

async function getMonths() {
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

  const {
    sessions,
    planned
  } = history(D).build(table, cfg, today);

  // 60 semaines pour couvrir les 12 mois glissants
  const weeksShown = 60;

  const sportGroups = new Set(
    (volume.categories && volume.categories.sport)
    || DEFAULT_SPORT_GROUPS
  );

  const weeks = load(D).weekly(
    cfg,
    sessions,
    today,
    weeksShown,
    planned
  );

  const months = createMonths();

  const byMonth = new Map(
    months.map(m => [m.key, m])
  );

  for (const w of weeks) {
    // Le mois est déterminé par le lundi de la semaine
    const key = String(w.monday).slice(0, 7);
    const m = byMonth.get(key);

    if (!m) continue;

    const sport = Object.entries(
      w.byGroup || {}
    ).reduce((total, [group, value]) => {
      return sportGroups.has(group)
        ? total + value
        : total;
    }, 0);

    const total = w.total || 0;

    // Cumul mensuel
    m.volume += total;
    m.sport += sport;
    m.strength += total - sport;

    m.minutes += w.minutes || 0;
    m.sessions += w.count || 0;

    m.planned += w.planned || 0;
    m.plannedMinutes += w.plannedMinutes || 0;
  }

  return months;
}

// ============================================================
// DIMENSIONS DU GRAPHIQUE
// ============================================================

const CHART_SIZE = {
  small: { width: 126, height: 96 },
  medium: { width: 306, height: 94 },
  large: { width: 306, height: 284 }
};

const LABEL_HEIGHT = 10;

// ============================================================
// GRAPHIQUE ANNUEL
// ============================================================

function drawBars(months, width, height) {
  const scale = Device.screenScale();

  const ctx = new DrawContext();

  ctx.size = new Size(
    width * scale,
    height * scale
  );

  ctx.opaque = false;
  ctx.respectScreenScale = false;

  ctx.setTextAlignedCenter();

  const W = width * scale;
  const H = height * scale;

  const axisW = 23 * scale;
  const labelH = LABEL_HEIGHT * scale;
  const gap = 3 * scale;

  const chartTop = gap;
  const chartBottom = H - labelH - gap;
  const maxH = chartBottom - chartTop;

  const slot = (W - axisW) / months.length;
  const barW = slot * 0.72;

  // ==========================================================
  // ÉCHELLE DU TEMPS
  // ==========================================================

  const maxMin = Math.max(
    ...months.map(m =>
      m.minutes + m.plannedMinutes
    ),
    1
  );

  const steps = [
    1, 2, 5, 10, 20, 50, 100, 200
  ];

  const step = steps.find(n =>
    Math.ceil(maxMin / 60 / n) <= 3
  ) || 200;

  const topHours = Math.max(
    step,
    Math.ceil(maxMin / 60 / step) * step
  );

  const yTime = minutes =>
    chartBottom -
    (minutes / (topHours * 60)) * maxH;

  // Échelle distincte pour la charge d'entraînement
  const maxVolume = Math.max(
    ...months.map(m =>
      m.volume + m.planned
    ),
    1
  );

  const yVolume = value =>
    chartBottom -
    (value / maxVolume) * maxH;

  // ==========================================================
  // GRILLE HORIZONTALE
  // ==========================================================

  ctx.setFont(
    Font.semiboldSystemFont(6 * scale)
  );

  ctx.setTextAlignedRight();
  ctx.setTextColor(COLOR.orange);

  for (let h = 0; h <= topHours; h += step) {
    const y = yTime(h * 60);

    const grid = new Path();

    for (let x = axisW; x < W; x += 5 * scale) {
      grid.move(new Point(x, y));

      grid.addLine(
        new Point(
          Math.min(x + 2 * scale, W),
          y
        )
      );
    }

    ctx.setStrokeColor(
      h === 0 ? COLOR.muted : COLOR.border
    );

    ctx.setLineWidth(0.6 * scale);
    ctx.addPath(grid);
    ctx.strokePath();

    ctx.drawTextInRect(
      h + "h",
      new Rect(
        0,
        y - 4 * scale,
        axisW - 4 * scale,
        8 * scale
      )
    );
  }

  // ==========================================================
  // BARRES MENSUELLES
  // ==========================================================

  ctx.setTextAlignedCenter();

  months.forEach((m, i) => {
    const isCur = m.current;

    const x =
      axisW +
      i * slot +
      (slot - barW) / 2;

    const hStrength =
      (m.strength / maxVolume) * maxH;

    const hSport =
      (m.sport / maxVolume) * maxH;

    const h = hStrength + hSport;

    const hPlan =
      (m.planned / maxVolume) * maxH;

    const y = chartBottom - h;

    // --------------------------------------------------------
    // Séances prévues
    // --------------------------------------------------------

    if (hPlan > 0) {
      const path = new Path();

      const radius = Math.min(
        3 * scale,
        hPlan / 2,
        barW / 2
      );

      path.addRoundedRect(
        new Rect(
          x,
          y - hPlan,
          barW,
          hPlan
        ),
        radius,
        radius
      );

      ctx.setFillColor(COLOR.chestLight);
      ctx.addPath(path);
      ctx.fillPath();
    }

    // --------------------------------------------------------
    // Renforcement : partie basse
    // --------------------------------------------------------

    if (hStrength > 0) {
      const top = chartBottom - hStrength;

      const radius = Math.min(
        3 * scale,
        hStrength / 2,
        barW / 2
      );

      const path = new Path();

      path.addRoundedRect(
        new Rect(
          x,
          top,
          barW,
          hStrength
        ),
        radius,
        radius
      );

      ctx.setFillColor(
        isCur ? COLOR.legs : COLOR.legsDim
      );

      ctx.addPath(path);
      ctx.fillPath();

      // Jonction plate avec le sport
      if (hSport > 0) {
        ctx.fillRect(
          new Rect(
            x,
            top,
            barW,
            Math.min(radius, hStrength)
          )
        );
      }
    }

    // --------------------------------------------------------
    // Sport : partie haute
    // --------------------------------------------------------

    if (hSport > 0) {
      const radius = Math.min(
        3 * scale,
        hSport / 2,
        barW / 2
      );

      const path = new Path();

      path.addRoundedRect(
        new Rect(
          x,
          y,
          barW,
          hSport
        ),
        radius,
        radius
      );

      ctx.setFillColor(
        isCur ? COLOR.chest : COLOR.chestDim
      );

      ctx.addPath(path);
      ctx.fillPath();

      // Jonction plate avec le renforcement
      if (hStrength > 0) {
        ctx.fillRect(
          new Rect(
            x,
            y + hSport - radius,
            barW,
            radius
          )
        );
      }
    }

    // --------------------------------------------------------
    // Lettre du mois
    // --------------------------------------------------------

    ctx.setTextColor(
      isCur ? COLOR.white : COLOR.muted
    );

    ctx.setFont(
      isCur
        ? Font.boldSystemFont(8 * scale)
        : Font.semiboldSystemFont(7 * scale)
    );

    ctx.drawTextInRect(
      MONTH_LETTERS[m.month],
      new Rect(
        axisW + i * slot,
        chartBottom + gap,
        slot,
        labelH
      )
    );
  });

  // ==========================================================
  // COURBE DU TEMPS
  // ==========================================================

  const points = months.map((m, i) =>
    new Point(
      axisW + i * slot + slot / 2,
      yTime(m.minutes)
    )
  );

  const last = months[months.length - 1];

  // Projection du mois actuel
  const projected =
    last.plannedMinutes > 0
      ? new Point(
          points[points.length - 1].x,
          yTime(
            last.minutes + last.plannedMinutes
          )
        )
      : null;

  const linePoints = projected
    ? points.slice(0, -1).concat([projected])
    : points;

  // ==========================================================
  // POINTILLÉS ORANGE
  // ==========================================================

  const dash = 3.5 * scale;
  const hole = 2.5 * scale;

  const dashed = [];

  for (let i = 1; i < linePoints.length; i++) {
    const a = linePoints[i - 1];
    const b = linePoints[i];

    const len = Math.hypot(
      b.x - a.x,
      b.y - a.y
    );

    if (len === 0) continue;

    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;

    for (let d = 0; d < len; d += dash + hole) {
      const e = Math.min(d + dash, len);

      const seg = new Path();

      seg.move(
        new Point(
          a.x + ux * d,
          a.y + uy * d
        )
      );

      seg.addLine(
        new Point(
          a.x + ux * e,
          a.y + uy * e
        )
      );

      dashed.push(seg);
    }
  }

  // Contour sombre puis trait orange
  [
    [COLOR.bg, 3.4],
    [COLOR.orange, 1.5]
  ].forEach(([color, widthPt]) => {
    ctx.setStrokeColor(color);
    ctx.setLineWidth(widthPt * scale);

    dashed.forEach(seg => {
      ctx.addPath(seg);
      ctx.strokePath();
    });
  });

  // ==========================================================
  // POINT DE PROJECTION
  // ==========================================================

  if (projected) {
    const r = 2.8 * scale;

    ctx.setFillColor(COLOR.bg);

    ctx.fillEllipse(
      new Rect(
        projected.x - r - scale,
        projected.y - r - scale,
        (r + scale) * 2,
        (r + scale) * 2
      )
    );

    ctx.setStrokeColor(COLOR.chest);
    ctx.setLineWidth(1.4 * scale);

    ctx.strokeEllipse(
      new Rect(
        projected.x - r,
        projected.y - r,
        r * 2,
        r * 2
      )
    );
  }

  // ==========================================================
  // POINTS DE LA COURBE
  // ==========================================================

  points.forEach((point, i) => {
    if (projected && i === points.length - 1) {
      return;
    }

    const r = (
      i === points.length - 1 ? 2.8 : 2
    ) * scale;

    ctx.setFillColor(COLOR.bg);

    ctx.fillEllipse(
      new Rect(
        point.x - r - scale,
        point.y - r - scale,
        (r + scale) * 2,
        (r + scale) * 2
      )
    );

    ctx.setFillColor(COLOR.orange);

    ctx.fillEllipse(
      new Rect(
        point.x - r,
        point.y - r,
        r * 2,
        r * 2
      )
    );
  });

  return ctx.getImage();
}

// ============================================================
// CONSTRUCTION DU WIDGET
// ============================================================

function buildWidget(months, family) {
  const widget = new ListWidget();

  widget.backgroundColor = COLOR.bg;
  widget.setPadding(12, 16, 12, 16);

  const body = widget.addStack();
  body.layoutVertically();

  body.setAction("", { id: "noop" });

  const cur = months[months.length - 1];

  // ==========================================================
  // EN-TÊTE
  // ==========================================================

  const header = body.addStack();
  header.centerAlignContent();

  const titleCol = header.addStack();
  titleCol.layoutVertically();

  const title = titleCol.addText(
    "Volume d'entraînement"
  );

  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;

  titleCol.addSpacer(2);

  // ==========================================================
  // LÉGENDE
  // ==========================================================

  const legend = titleCol.addStack();
  legend.centerAlignContent();

  [
    ["RENFORCEMENT", COLOR.legs],
    ["SPORT", COLOR.chest],
    ["TEMPS", COLOR.orange]
  ].forEach(([text, color], i) => {
    if (i > 0) legend.addSpacer(8);

    const dot = legend.addStack();

    dot.size = new Size(6, 6);
    dot.cornerRadius = 3;
    dot.backgroundColor = color;

    legend.addSpacer(4);

    const label = legend.addText(text);

    label.font = Font.semiboldSystemFont(9.5);
    label.textColor = color;
  });

  if (STALE.length) {
    legend.addSpacer(8);

    const offline = legend.addText("copie locale");

    offline.font = Font.semiboldSystemFont(9.5);
    offline.textColor = COLOR.muted;
  }

  // ==========================================================
  // BADGE DU MOIS ACTUEL
  // ==========================================================

  header.addSpacer();

  const badge = header.addStack();

  badge.backgroundColor = COLOR.card;
  badge.cornerRadius = 6;
  badge.setPadding(3, 8, 3, 8);

  badge.borderColor = COLOR.border;
  badge.borderWidth = 1;

  const badgeText = badge.addText(
    MONTHS[cur.month]
  );

  badgeText.font = Font.boldSystemFont(9);
  badgeText.textColor = COLOR.chest;

  header.addSpacer(6);

  // ==========================================================
  // AFFICHAGE DU GRAPHIQUE
  // ==========================================================

  const size =
    CHART_SIZE[family] || CHART_SIZE.medium;

  body.addSpacer(8);

  const img = body.addImage(
    drawBars(months, size.width, size.height)
  );

  img.imageSize = new Size(
    size.width,
    size.height
  );

  return widget;
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  if (config.runsInApp) App.close();

  try {
    const months = await getMonths();

    const family = config.runsInWidget
      ? (config.widgetFamily || "medium")
      : "medium";

    const widget = buildWidget(months, family);

    widget.refreshAfterDate = new Date(
      Date.now() + 1000 * 60 * 30
    );

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentMedium();
    }

  } catch (error) {
    const errWidget = new ListWidget();

    errWidget.backgroundColor = COLOR.bg;

    const errText = errWidget.addText(
      "ERREUR VOLUME"
    );

    errText.textColor = COLOR.chest;
    errText.font = Font.boldSystemFont(12);

    const msg = errWidget.addText(
      String(error.message || error)
    );

    msg.textColor = COLOR.white;
    msg.font = Font.systemFont(10);

    if (config.runsInWidget) {
      Script.setWidget(errWidget);
    } else {
      await errWidget.presentMedium();
    }
  }

  Script.complete();
}

await main();