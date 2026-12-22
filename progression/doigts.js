// Variables used by Scriptable.
// icon-color: cyan; icon-glyph: chart-line;

// ============================================================
// FITNESS - PROGRESSION FORCE DES DOIGTS
// ============================================================
// Poutres + Plat : durée moyenne au palier actuel
// Croisés : répétitions moyennes au palier actuel
// Palier = lest ajouté au poids du corps
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// ============================================================
// CONFIGURATION
// ============================================================

const SETTINGS = {
  title: "Progression doigts",

  sets: 4,
  sessions: 12,
  dateTicks: 5,

  chartWidth: 306,
  chartHeight: 82,

  exercises: [
    {
      name: "Poutre Arqué 25mm",
      short: "25mm",
      color: "#00D2FF",
      type: "time"
    },
    {
      name: "Poutre Arqué 20mm",
      short: "20mm",
      color: "#2EE59D",
      type: "time"
    },
    {
      name: "Poutre Arqué 15mm",
      short: "15mm",
      color: "#FF2E93",
      type: "time"
    },
    {
      name: "Plat",
      short: "PLAT",
      color: "#FFB020",
      type: "time"
    },
    {
      name: "Croisés",
      short: "CROISÉS",
      color: "#B78CFF",
      type: "reps"
    }
  ]
};

// ============================================================
// COULEURS
// ============================================================

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345")
};

// ============================================================
// CHARGEMENT DU DÉPÔT
// ============================================================

async function fetchRepo(path) {
  const fm = FileManager.local();

  const cache = fm.joinPath(
    fm.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (fm.fileExists(cache)) {
    return fm.readString(cache);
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

  fm.writeString(cache, text);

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

// ============================================================
// FORMATAGE
// ============================================================

function number(v) {
  if (v === null || v === undefined || v === "") {
    return NaN;
  }

  return Number(String(v).replace(",", "."));
}

function fmt(v) {
  return String(Math.round(v * 10) / 10)
    .replace(".", ",");
}

function weightLabel(weight) {
  if (weight === null) return "–";
  if (weight === 0) return "PDC";

  return (weight > 0 ? "+" : "") + fmt(weight) + "kg";
}

function dateLabel(date) {
  return date.slice(8, 10) + "/" + date.slice(5, 7);
}

// Convertit les durées FitNotes en secondes.
// Gère les fractions de jour Excel et HH:MM:SS.
function secondsOf(value) {
  if (value === null || value === undefined || value === "") {
    return NaN;
  }

  if (typeof value === "number") {
    return value * 86400;
  }

  const text = String(value).trim();

  if (/^\d+:\d{2}:\d{2}$/.test(text)) {
    const parts = text.split(":").map(Number);

    return parts[0] * 3600 +
           parts[1] * 60 +
           parts[2];
  }

  const n = number(text);

  return Number.isFinite(n) ? n * 86400 : NaN;
}

// ============================================================
// LECTURE DES DONNÉES
// ============================================================

async function loadTable() {
  const source = JSON.parse(
    await fetchRepo("shared/config/source.json")
  );

  const data = await importRemote(
    "shared/FitNotesData.js"
  );

  return data.load(source.bookmark);
}

// ============================================================
// CALCUL DES PROGRESSIONS
// ============================================================

function getSeries(table) {
  const { headers, rows } = table;

  const col = name =>
    headers.findIndex(
      h => String(h).trim().toLowerCase() === name.toLowerCase()
    );

  const iDate = col("Date");
  const iEx = col("Exercise");
  const iWeight = col("Weight (kg)");
  const iReps = col("Reps");
  const iTime = col("Time");
  const iWarm = col("Is Warmup");

  if (
    [iDate, iEx, iWeight, iReps, iTime]
      .some(i => i < 0)
  ) {
    throw new Error("Colonnes FitNotes manquantes");
  }

  const now = new Date();

  const today =
    now.getFullYear() + "-" +
    String(now.getMonth() + 1).padStart(2, "0") + "-" +
    String(now.getDate()).padStart(2, "0");

  return SETTINGS.exercises.map(ex => {
    const byDay = {};

    for (const row of rows) {
      const name = String(row[iEx] || "").trim();

      if (name !== ex.name) continue;

      if (
        iWarm >= 0 &&
        ["1", "true", "vrai"]
          .includes(String(row[iWarm]).trim().toLowerCase())
      ) {
        continue;
      }

      const date = String(row[iDate] || "").trim();

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        date > today
      ) {
        continue;
      }

      const weight = number(row[iWeight]);

      if (!Number.isFinite(weight)) continue;

      const value = ex.type === "time"
        ? secondsOf(row[iTime])
        : number(row[iReps]);

      if (!Number.isFinite(value) || value <= 0) {
        continue;
      }

      if (!byDay[date]) byDay[date] = {};

      const key = String(weight);

      if (!byDay[date][key]) {
        byDay[date][key] = [];
      }

      byDay[date][key].push(value);
    }

    // Une séance est complète si elle possède
    // au moins 4 séries valides à la même charge.
    const sessions = [];

    for (const date of Object.keys(byDay).sort()) {
      const weights = Object.keys(byDay[date])
        .map(Number)
        .filter(w =>
          byDay[date][String(w)].length >= SETTINGS.sets
        )
        .sort((a, b) => b - a);

      if (!weights.length) continue;

      // Charge la plus élevée avec 4 séries valides
      const weight = weights[0];

      const values = byDay[date][String(weight)]
        .slice()
        .sort((a, b) => b - a)
        .slice(0, SETTINGS.sets);

      const average =
        values.reduce((sum, v) => sum + v, 0) /
        SETTINGS.sets;

      sessions.push({
        date,
        weight,
        value: average
      });
    }

    const lastSession = sessions[sessions.length - 1];

    const palier = lastSession
      ? lastSession.weight
      : null;

    // On conserve uniquement les séances
    // réalisées au palier actuel.
    const history = lastSession
      ? sessions
          .filter(s => s.weight === palier)
          .slice(-SETTINGS.sessions)
      : [];

    return {
      ...ex,
      palier,
      history,
      last: history[history.length - 1] || null
    };
  });
}

// ============================================================
// DESSIN DU GRAPHIQUE
// ============================================================

function drawChart(series) {
  const width = SETTINGS.chartWidth;
  const height = SETTINGS.chartHeight;

  const scale = Device.screenScale();

  const ctx = new DrawContext();

  ctx.size = new Size(
    width * scale,
    height * scale
  );

  ctx.opaque = false;
  ctx.respectScreenScale = false;

  // Seuls les exercices mesurés en secondes
  // apparaissent sur ce graphique.
  const curves = series.filter(
    ex => ex.type === "time"
  );

  const allPoints = curves.flatMap(
    ex => ex.history
  );

  if (!allPoints.length) {
    ctx.setTextColor(COLOR.muted);
    ctx.setFont(Font.mediumSystemFont(11 * scale));
    ctx.setTextAlignedCenter();

    ctx.drawTextInRect(
      "En attente de séances complètes",
      new Rect(
        0,
        30 * scale,
        width * scale,
        20 * scale
      )
    );

    return ctx.getImage();
  }

  const values = allPoints.map(p => p.value);

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  // Graduations en secondes
  const span = maxValue - minValue;

  const steps = [
    1, 2, 5, 10, 15, 20, 30, 60, 120, 300
  ];

  const step =
    steps.find(n => span / n <= 3) || 300;

  const lo = Math.max(
    0,
    Math.floor(minValue / step) * step
  );

  let hi = Math.ceil(maxValue / step) * step;

  if (hi <= lo) hi = lo + step;

  const dates = [...new Set(
    allPoints.map(p => p.date)
  )].sort();

  const t0 = new Date(
    dates[0] + "T12:00:00"
  ).getTime();

  const t1 = new Date(
    dates[dates.length - 1] + "T12:00:00"
  ).getTime();

  const left = 27 * scale;
  const right = 8 * scale;
  const top = 5 * scale;
  const bottom = 14 * scale;

  const W = width * scale - left - right;
  const H = height * scale - top - bottom;

  const xOf = date => {
    const t = new Date(
      date + "T12:00:00"
    ).getTime();

    return left + (
      t1 === t0
        ? W / 2
        : (t - t0) / (t1 - t0) * W
    );
  };

  const yOf = value =>
    top + H -
    (value - lo) / (hi - lo) * H;

  // ----------------------------------------------------------
  // GRILLE
  // ----------------------------------------------------------

  ctx.setFont(
    Font.semiboldSystemFont(6 * scale)
  );

  ctx.setTextColor(COLOR.muted);
  ctx.setTextAlignedRight();

  for (let v = lo; v <= hi; v += step) {
    const y = yOf(v);

    const path = new Path();

    path.move(new Point(left, y));

    path.addLine(
      new Point(left + W, y)
    );

    ctx.addPath(path);

    ctx.setStrokeColor(COLOR.border);
    ctx.setLineWidth(0.6 * scale);
    ctx.strokePath();

    ctx.drawTextInRect(
      fmt(v),
      new Rect(
        0,
        y - 4 * scale,
        left - 5 * scale,
        8 * scale
      )
    );
  }

  // ----------------------------------------------------------
  // COURBES
  // ----------------------------------------------------------

  curves.forEach(ex => {
    const color = new Color(ex.color);

    const points = ex.history.map(p =>
      new Point(
        xOf(p.date),
        yOf(p.value)
      )
    );

    if (points.length > 1) {
      const path = new Path();

      path.move(points[0]);

      for (let i = 1; i < points.length; i++) {
        path.addLine(points[i]);
      }

      ctx.addPath(path);

      ctx.setStrokeColor(color);
      ctx.setLineWidth(2 * scale);
      ctx.strokePath();
    }

    points.forEach((p, i) => {
      const last = i === points.length - 1;

      const r = (last ? 3 : 1.8) * scale;

      if (last) {
        ctx.setFillColor(COLOR.bg);

        ctx.fillEllipse(
          new Rect(
            p.x - r - scale,
            p.y - r - scale,
            (r + scale) * 2,
            (r + scale) * 2
          )
        );
      }

      ctx.setFillColor(color);

      ctx.fillEllipse(
        new Rect(
          p.x - r,
          p.y - r,
          r * 2,
          r * 2
        )
      );
    });
  });

  // ----------------------------------------------------------
  // DATES
  // ----------------------------------------------------------

  ctx.setTextColor(COLOR.muted);
  ctx.setFont(
    Font.semiboldSystemFont(6 * scale)
  );

  ctx.setTextAlignedCenter();

  const count = t1 === t0
    ? 1
    : SETTINGS.dateTicks;

  let previous = "";

  for (let i = 0; i < count; i++) {
    const t = count === 1
      ? t0
      : t0 + (t1 - t0) * i / (count - 1);

    const date = new Date(t);

    const text =
      String(date.getDate()).padStart(2, "0") +
      "/" +
      String(date.getMonth() + 1).padStart(2, "0");

    if (text === previous) continue;

    previous = text;

    const x = left + (
      t1 === t0
        ? W / 2
        : (t - t0) / (t1 - t0) * W
    );

    const boxW = 32 * scale;

    ctx.drawTextInRect(
      text,
      new Rect(
        Math.max(
          0,
          Math.min(
            width * scale - boxW,
            x - boxW / 2
          )
        ),
        height * scale - 10 * scale,
        boxW,
        9 * scale
      )
    );
  }

  return ctx.getImage();
}

// ============================================================
// WIDGET
// ============================================================

function buildWidget(series) {
  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;

  w.setPadding(10, 12, 10, 12);

  const body = w.addStack();

  body.layoutVertically();

  // Action neutre, sans ouvrir Scriptable
  body.setAction("", { id: "noop" });

  // ----------------------------------------------------------
  // TITRE
  // ----------------------------------------------------------

  const title = body.addText(SETTINGS.title);

  title.font = Font.boldSystemFont(14);
  title.textColor = COLOR.white;

  body.addSpacer(4);

  // ----------------------------------------------------------
  // LÉGENDE DES SUSPENSIONS
  // ----------------------------------------------------------

  const hangs = series.filter(
    ex => ex.type === "time"
  );

  // Deux lignes de deux exercices
  for (let row = 0; row < 2; row++) {
    const line = body.addStack();

    line.layoutHorizontally();
    line.centerAlignContent();

    hangs.slice(row * 2, row * 2 + 2)
      .forEach((ex, index) => {
        if (index > 0) {
          line.addSpacer(12);
        }

        const dot = line.addStack();

        dot.size = new Size(6, 6);
        dot.cornerRadius = 3;
        dot.backgroundColor = new Color(ex.color);

        line.addSpacer(4);

        const text = ex.last
          ? ex.short + " " +
            weightLabel(ex.palier) + " · " +
            fmt(ex.last.value) + "s"
          : ex.short + " –";

        const label = line.addText(text);

        label.font = Font.semiboldSystemFont(9);
        label.textColor = new Color(ex.color);
        label.lineLimit = 1;
        label.minimumScaleFactor = 0.75;
      });

    if (row === 0) {
      body.addSpacer(3);
    }
  }

  body.addSpacer(5);

  // ----------------------------------------------------------
  // GRAPHIQUE
  // ----------------------------------------------------------

  const image = body.addImage(
    drawChart(series)
  );

  image.imageSize = new Size(
    SETTINGS.chartWidth,
    SETTINGS.chartHeight
  );

  body.addSpacer(5);

  // ----------------------------------------------------------
  // CROISÉS
  // ----------------------------------------------------------

  const crossed = series.find(
    ex => ex.name === "Croisés"
  );

  if (crossed) {
    const line = body.addStack();

    line.centerAlignContent();

    const dot = line.addStack();

    dot.size = new Size(6, 6);
    dot.cornerRadius = 3;
    dot.backgroundColor = new Color(crossed.color);

    line.addSpacer(5);

    const text = crossed.last
      ? "CROISÉS " +
        weightLabel(crossed.palier) +
        " · " +
        fmt(crossed.last.value) +
        " reps"
      : "CROISÉS · En attente";

    const label = line.addText(text);

    label.font = Font.semiboldSystemFont(9);
    label.textColor = new Color(crossed.color);
  }

  w.refreshAfterDate = new Date(
    Date.now() + 30 * 60000
  );

  return w;
}

// ============================================================
// ERREURS
// ============================================================

function errorWidget(error) {
  const w = new ListWidget();

  w.backgroundColor = COLOR.bg;

  const title = w.addText(
    "ERREUR PROGRESSION DOIGTS"
  );

  title.font = Font.boldSystemFont(12);
  title.textColor = new Color("#FF2E48");

  const message = w.addText(
    String(error.message || error)
  );

  message.font = Font.systemFont(10);
  message.textColor = COLOR.white;

  return w;
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  if (config.runsInApp) {
    App.close();
  }

  let widget;

  try {
    const table = await loadTable();

    const series = getSeries(table);

    widget = buildWidget(series);

  } catch (error) {
    console.error(error);

    widget = errorWidget(error);
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentMedium();
  }

  Script.complete();
}

await main();