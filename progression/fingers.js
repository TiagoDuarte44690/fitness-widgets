// Variables used by Scriptable.
// icon-color: cyan; icon-glyph: chart-line;

// ============================================================
// FITNESS - FINGER STRENGTH PROGRESSION
// ============================================================
// DEBUG VERSION
//
// 25mm / 20mm / 15mm / Flat:
// Average hanging duration at current added-weight level.
//
// Crossed:
// Average repetitions at current added-weight level.
//
// Weight = additional weight above bodyweight.
// 0 kg = bodyweight.
//
// DEBUG:
// Detailed diagnostics in Scriptable console.
// ============================================================


// ============================================================
// CONFIGURATION
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

const SETTINGS = {
  title: "Finger Progression",

  sets: 4,
  sessions: 12,
  dateTicks: 5,

  chartWidth: 306,
  chartHeight: 82,

  debug: true,

  // Maximum number of rejected-row examples per exercise
  debugExamples: 12,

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
      short: "FLAT",
      color: "#FFB020",
      type: "time"
    },
    {
      name: "Croisés",
      short: "CROSSED",
      color: "#B78CFF",
      type: "reps"
    }
  ]
};


// ============================================================
// COLORS
// ============================================================

const COLOR = {
  bg: new Color("#0B0813"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  border: new Color("#2D2345"),
  green: new Color("#2EE59D"),
  pink: new Color("#FF2E93")
};


// ============================================================
// DEBUG UTILITIES
// ============================================================

function log(message, value) {
  if (!SETTINGS.debug) return;

  if (value === undefined) {
    console.log("[FINGERS] " + message);
  } else {
    let output;

    try {
      output = JSON.stringify(value);
    } catch (error) {
      output = String(value);
    }

    console.log("[FINGERS] " + message + " : " + output);
  }
}

function section(title) {
  log("");
  log("========================================");
  log(title);
  log("========================================");
}

function describe(value) {
  return {
    value: String(value),
    type: typeof value,
    isDate: value instanceof Date,
    isArray: Array.isArray(value),
    isNull: value === null,
    isUndefined: value === undefined
  };
}

function debugError(message, data) {
  log("ERROR - " + message, data);
}

function debugWarning(message, data) {
  log("WARNING - " + message, data);
}


// ============================================================
// REMOTE FILE LOADING
// ============================================================

async function fetchRepo(path) {
  const fm = FileManager.local();

  const cache = fm.joinPath(
    fm.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (fm.fileExists(cache)) {
    log("Repository cache HIT", path);

    const text = fm.readString(cache);

    log("Cached file size", {
      path,
      characters: text.length
    });

    return text;
  }

  log("Repository cache MISS", path);

  const url =
    RAW_BASE + path + "?t=" + Date.now();

  const request = new Request(url);

  const text = await request.loadString();

  const status = request.response
    ? request.response.statusCode
    : null;

  log("Repository HTTP response", {
    path,
    status,
    characters: text.length
  });

  if (status !== 200) {
    throw new Error(
      "HTTP " + status + " : " + path
    );
  }

  fm.writeString(cache, text);

  return text;
}

async function importRemote(path) {
  const module = {
    exports: {}
  };

  new Function(
    "module",
    "exports",
    await fetchRepo(path)
  )(module, module.exports);

  return module.exports;
}


// ============================================================
// VALUE HELPERS
// ============================================================

function number(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return NaN;
  }

  return Number(
    String(value).trim().replace(",", ".")
  );
}

function fmt(value) {
  return String(
    Math.round(value * 10) / 10
  ).replace(".", ",");
}

function weightLabel(weight) {
  if (weight === null) return "–";

  if (weight === 0) return "BW";

  return (
    (weight > 0 ? "+" : "") +
    fmt(weight) +
    "kg"
  );
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}


// ============================================================
// TIME CONVERSION
// ============================================================
//
// Supports:
// - Excel day fractions
// - HH:MM:SS
// - MM:SS
//
// Diagnostic version keeps the existing Excel
// numeric interpretation.
//
// Example:
// 0.0001157407 Excel days = approximately 10 sec.
// ============================================================

function secondsOf(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return NaN;
  }

  if (typeof value === "number") {
    return value * 86400;
  }

  const text = String(value).trim();

  if (/^\d+:\d{2}:\d{2}$/.test(text)) {
    const parts = text.split(":").map(Number);

    return (
      parts[0] * 3600 +
      parts[1] * 60 +
      parts[2]
    );
  }

  if (/^\d+:\d{2}$/.test(text)) {
    const parts = text.split(":").map(Number);

    return (
      parts[0] * 60 +
      parts[1]
    );
  }

  const n = number(text);

  return Number.isFinite(n)
    ? n * 86400
    : NaN;
}


// ============================================================
// FITNOTES LOADING
// ============================================================

async function loadTable() {
  section("STEP 1 - LOADING CONFIGURATION");

  const sourceText = await fetchRepo(
    "shared/config/source.json"
  );

  const source = JSON.parse(sourceText);

  log("Source configuration keys", Object.keys(source));

  log("Bookmark configured", {
    exists: !!source.bookmark,
    type: typeof source.bookmark,
    length: String(source.bookmark || "").length
  });

  section("STEP 2 - LOADING FITNOTES MODULE");

  const data = await importRemote(
    "shared/FitNotesData.js"
  );

  log("FitNotes module exports", Object.keys(data));

  if (typeof data.load !== "function") {
    throw new Error(
      "FitNotesData.js does not export load()"
    );
  }

  section("STEP 3 - READING FITNOTES FILE");

  const table = await data.load(
    source.bookmark
  );

  if (!table) {
    throw new Error(
      "FitNotesData.load() returned nothing"
    );
  }

  log("Table object keys", Object.keys(table));

  if (
    !Array.isArray(table.headers) ||
    !Array.isArray(table.rows)
  ) {
    throw new Error(
      "Unexpected FitNotes table structure"
    );
  }

  log("Total rows", table.rows.length);

  log("Headers", table.headers);

  log(
    "First 3 raw rows",
    table.rows.slice(0, 3)
  );

  return table;
}


// ============================================================
// COLUMN DETECTION
// ============================================================

function detectColumns(headers) {
  section("STEP 4 - COLUMN DETECTION");

  const col = name =>
    headers.findIndex(
      h =>
        String(h).trim().toLowerCase() ===
        name.toLowerCase()
    );

  const columns = {
    date: col("Date"),
    exercise: col("Exercise"),
    weight: col("Weight (kg)"),
    reps: col("Reps"),
    time: col("Time"),
    warmup: col("Is Warmup")
  };

  log("Detected column indexes", columns);

  const required = [
    "date",
    "exercise",
    "weight",
    "reps",
    "time"
  ];

  const missing = required.filter(
    name => columns[name] < 0
  );

  if (missing.length) {
    debugError("Missing columns", missing);

    throw new Error(
      "Missing FitNotes columns: " +
      missing.join(", ")
    );
  }

  return columns;
}


// ============================================================
// GLOBAL DATA INSPECTION
// ============================================================

function inspectData(table, columns) {
  section("STEP 5 - GLOBAL DATA INSPECTION");

  const names = new Map();

  for (const row of table.rows) {
    const name = String(
      row[columns.exercise] || ""
    ).trim();

    names.set(
      name,
      (names.get(name) || 0) + 1
    );
  }

  log(
    "All exercise names containing finger-related keywords",
    [...names.entries()].filter(
      ([name]) =>
        /poutre|arqu|plat|crois|finger|hang/i.test(
          normalizeName(name)
        )
    )
  );

  const sampleRows = table.rows.filter(row => {
    const name = String(
      row[columns.exercise] || ""
    );

    return /poutre|arqu|plat|crois/i.test(
      normalizeName(name)
    );
  });

  log(
    "Finger-related raw rows found",
    sampleRows.length
  );

  log(
    "First 8 finger-related raw rows",
    sampleRows.slice(0, 8)
  );

  if (sampleRows.length) {
    const row = sampleRows[0];

    log("First finger row field types", {
      date: describe(row[columns.date]),
      exercise: describe(row[columns.exercise]),
      weight: describe(row[columns.weight]),
      reps: describe(row[columns.reps]),
      time: describe(row[columns.time]),
      warmup:
        columns.warmup >= 0
          ? describe(row[columns.warmup])
          : "COLUMN ABSENT"
    });

    log("First finger row time conversion", {
      raw: row[columns.time],
      seconds: secondsOf(row[columns.time])
    });
  }
}


// ============================================================
// PROGRESSION CALCULATION
// ============================================================

function getSeries(table) {
  const { headers, rows } = table;

  const columns = detectColumns(headers);

  inspectData(table, columns);

  const now = new Date();

  const today =
    now.getFullYear() + "-" +
    String(now.getMonth() + 1).padStart(2, "0") + "-" +
    String(now.getDate()).padStart(2, "0");

  log("Device date", today);

  const results = SETTINGS.exercises.map(ex => {
    section("EXERCISE - " + ex.name);

    const byDay = {};

    const stats = {
      totalRows: rows.length,
      nameMatches: 0,
      rejectedName: 0,
      rejectedWarmup: 0,
      rejectedDateFormat: 0,
      rejectedFuture: 0,
      rejectedWeight: 0,
      rejectedValue: 0,
      acceptedSets: 0,
      completeSessions: 0
    };

    const rejected = [];

    function reject(reason, row, details) {
      if (
        rejected.length <
        SETTINGS.debugExamples
      ) {
        rejected.push({
          reason,
          exercise: row[columns.exercise],
          date: row[columns.date],
          weight: row[columns.weight],
          reps: row[columns.reps],
          time: row[columns.time],
          details
        });
      }
    }

    for (const row of rows) {
      const name = String(
        row[columns.exercise] || ""
      ).trim();

      if (name !== ex.name) {
        stats.rejectedName++;
        continue;
      }

      stats.nameMatches++;

      // --------------------------------------------
      // WARMUP
      // --------------------------------------------

      if (
        columns.warmup >= 0 &&
        ["1", "true", "vrai"].includes(
          String(
            row[columns.warmup]
          ).trim().toLowerCase()
        )
      ) {
        stats.rejectedWarmup++;

        reject("WARMUP", row);

        continue;
      }

      // --------------------------------------------
      // DATE
      // --------------------------------------------

      const date = String(
        row[columns.date] || ""
      ).trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        stats.rejectedDateFormat++;

        reject(
          "INVALID_DATE_FORMAT",
          row,
          describe(row[columns.date])
        );

        continue;
      }

      if (date > today) {
        stats.rejectedFuture++;

        reject(
          "FUTURE_DATE",
          row,
          { today }
        );

        continue;
      }

      // --------------------------------------------
      // WEIGHT
      // --------------------------------------------

      const weight = number(
        row[columns.weight]
      );

      if (!Number.isFinite(weight)) {
        stats.rejectedWeight++;

        reject(
          "INVALID_WEIGHT",
          row,
          describe(row[columns.weight])
        );

        continue;
      }

      // --------------------------------------------
      // VALUE
      // --------------------------------------------

      const rawValue =
        ex.type === "time"
          ? row[columns.time]
          : row[columns.reps];

      const value =
        ex.type === "time"
          ? secondsOf(rawValue)
          : number(rawValue);

      if (
        !Number.isFinite(value) ||
        value <= 0
      ) {
        stats.rejectedValue++;

        reject(
          "INVALID_VALUE",
          row,
          {
            raw: describe(rawValue),
            converted: String(value),
            measurement: ex.type
          }
        );

        continue;
      }

      // --------------------------------------------
      // ACCEPTED SET
      // --------------------------------------------

      if (!byDay[date]) {
        byDay[date] = {};
      }

      const key = String(weight);

      if (!byDay[date][key]) {
        byDay[date][key] = [];
      }

      byDay[date][key].push(value);

      stats.acceptedSets++;
    }

    log("Filtering statistics", stats);

    log("Rejected row examples", rejected);

    log("Accepted sets grouped by date and weight", byDay);

    // --------------------------------------------
    // COMPLETE SESSIONS
    // --------------------------------------------

    const sessions = [];

    for (
      const date of Object.keys(byDay).sort()
    ) {
      const weights = Object.keys(byDay[date])
        .map(Number)
        .filter(weight =>
          byDay[date][String(weight)].length >=
          SETTINGS.sets
        )
        .sort((a, b) => b - a);

      if (!weights.length) {
        debugWarning(
          "No complete session for date",
          {
            exercise: ex.name,
            date,
            weights: byDay[date]
          }
        );

        continue;
      }

      const weight = weights[0];

      const values = byDay[date][String(weight)]
        .slice()
        .sort((a, b) => b - a)
        .slice(0, SETTINGS.sets);

      const average =
        values.reduce(
          (sum, value) => sum + value,
          0
        ) / SETTINGS.sets;

      sessions.push({
        date,
        weight,
        value: average
      });
    }

    stats.completeSessions = sessions.length;

    log("Complete sessions", sessions);

    // --------------------------------------------
    // CURRENT WEIGHT LEVEL
    // --------------------------------------------

    const lastSession =
      sessions[sessions.length - 1];

    const palier = lastSession
      ? lastSession.weight
      : null;

    const history = lastSession
      ? sessions
          .filter(
            session =>
              session.weight === palier
          )
          .slice(-SETTINGS.sessions)
      : [];

    log("Current weight level", palier);

    log("Chart history", history);

    log("FINAL EXERCISE SUMMARY", {
      exercise: ex.name,
      matchedRows: stats.nameMatches,
      acceptedSets: stats.acceptedSets,
      completeSessions: sessions.length,
      currentWeight: palier,
      chartPoints: history.length,
      lastAverage:
        history.length
          ? history[history.length - 1].value
          : null
    });

    return {
      ...ex,
      palier,
      history,
      last:
        history[history.length - 1] ||
        null,
      debug: stats
    };
  });

  section("STEP 6 - FINAL CHART DIAGNOSTIC");

  const timeSeries = results.filter(
    ex => ex.type === "time"
  );

  const chartPoints = timeSeries.flatMap(
    ex => ex.history
  );

  log("Total hanging chart points", chartPoints.length);

  log(
    "Points per exercise",
    results.map(ex => ({
      exercise: ex.name,
      points: ex.history.length,
      last: ex.last
    }))
  );

  if (!chartPoints.length) {
    debugError(
      "CHART EMPTY - NO COMPLETE HANGING SESSIONS",
      {
        explanation:
          "All hanging exercise histories are empty. Check the filtering statistics and rejected rows above."
      }
    );
  } else {
    log(
      "CHART READY",
      chartPoints
    );
  }

  return results;
}


// ============================================================
// CHART DRAWING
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

  const curves = series.filter(
    ex => ex.type === "time"
  );

  const allPoints = curves.flatMap(
    ex => ex.history
  );

  if (!allPoints.length) {
    ctx.setTextColor(COLOR.muted);

    ctx.setFont(
      Font.mediumSystemFont(11 * scale)
    );

    ctx.setTextAlignedCenter();

    ctx.drawTextInRect(
      "Waiting for complete sessions",
      new Rect(
        0,
        30 * scale,
        width * scale,
        20 * scale
      )
    );

    return ctx.getImage();
  }

  const values = allPoints.map(
    point => point.value
  );

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  const span = maxValue - minValue;

  const steps = [
    1, 2, 5, 10, 15, 20,
    30, 60, 120, 300
  ];

  const step =
    steps.find(n => span / n <= 3) ||
    300;

  const lo = Math.max(
    0,
    Math.floor(minValue / step) * step
  );

  let hi =
    Math.ceil(maxValue / step) * step;

  if (hi <= lo) {
    hi = lo + step;
  }

  const dates = [...new Set(
    allPoints.map(point => point.date)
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

  const W =
    width * scale - left - right;

  const H =
    height * scale - top - bottom;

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
  // GRID
  // ----------------------------------------------------------

  ctx.setFont(
    Font.semiboldSystemFont(6 * scale)
  );

  ctx.setTextColor(COLOR.muted);
  ctx.setTextAlignedRight();

  for (
    let value = lo;
    value <= hi;
    value += step
  ) {
    const y = yOf(value);

    const path = new Path();

    path.move(
      new Point(left, y)
    );

    path.addLine(
      new Point(left + W, y)
    );

    ctx.addPath(path);

    ctx.setStrokeColor(
      COLOR.border
    );

    ctx.setLineWidth(
      0.6 * scale
    );

    ctx.strokePath();

    ctx.drawTextInRect(
      fmt(value),
      new Rect(
        0,
        y - 4 * scale,
        left - 5 * scale,
        8 * scale
      )
    );
  }

  // ----------------------------------------------------------
  // CURVES
  // ----------------------------------------------------------

  curves.forEach(ex => {
    const color = new Color(
      ex.color
    );

    const points = ex.history.map(
      point =>
        new Point(
          xOf(point.date),
          yOf(point.value)
        )
    );

    if (points.length > 1) {
      const path = new Path();

      path.move(points[0]);

      for (
        let i = 1;
        i < points.length;
        i++
      ) {
        path.addLine(
          points[i]
        );
      }

      ctx.addPath(path);

      ctx.setStrokeColor(color);

      ctx.setLineWidth(
        2 * scale
      );

      ctx.strokePath();
    }

    points.forEach((point, i) => {
      const last =
        i === points.length - 1;

      const r =
        (last ? 3 : 1.8) * scale;

      if (last) {
        ctx.setFillColor(
          COLOR.bg
        );

        ctx.fillEllipse(
          new Rect(
            point.x - r - scale,
            point.y - r - scale,
            (r + scale) * 2,
            (r + scale) * 2
          )
        );
      }

      ctx.setFillColor(color);

      ctx.fillEllipse(
        new Rect(
          point.x - r,
          point.y - r,
          r * 2,
          r * 2
        )
      );
    });
  });

  // ----------------------------------------------------------
  // DATE LABELS
  // ----------------------------------------------------------

  ctx.setTextColor(
    COLOR.muted
  );

  ctx.setFont(
    Font.semiboldSystemFont(6 * scale)
  );

  ctx.setTextAlignedCenter();

  const count =
    t1 === t0
      ? 1
      : SETTINGS.dateTicks;

  let previous = "";

  for (
    let i = 0;
    i < count;
    i++
  ) {
    const t =
      count === 1
        ? t0
        : t0 +
          (t1 - t0) *
          i / (count - 1);

    const date = new Date(t);

    const text =
      String(
        date.getDate()
      ).padStart(2, "0") +
      "/" +
      String(
        date.getMonth() + 1
      ).padStart(2, "0");

    if (text === previous) {
      continue;
    }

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
        height * scale -
          10 * scale,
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

  w.backgroundColor =
    COLOR.bg;

  w.setPadding(
    10, 12, 10, 12
  );

  const body = w.addStack();

  body.layoutVertically();

  body.setAction(
    "",
    { id: "noop" }
  );

  // ----------------------------------------------------------
  // TITLE
  // ----------------------------------------------------------

  const title = body.addText(
    SETTINGS.title
  );

  title.font =
    Font.boldSystemFont(14);

  title.textColor =
    COLOR.white;

  body.addSpacer(4);

  // ----------------------------------------------------------
  // HANGING LEGEND
  // ----------------------------------------------------------

  const hangs = series.filter(
    ex => ex.type === "time"
  );

  for (
    let row = 0;
    row < 2;
    row++
  ) {
    const line = body.addStack();

    line.layoutHorizontally();
    line.centerAlignContent();

    hangs
      .slice(
        row * 2,
        row * 2 + 2
      )
      .forEach((ex, index) => {
        if (index > 0) {
          line.addSpacer(12);
        }

        const dot = line.addStack();

        dot.size =
          new Size(6, 6);

        dot.cornerRadius = 3;

        dot.backgroundColor =
          new Color(ex.color);

        line.addSpacer(4);

        const text = ex.last
          ? ex.short + " " +
            weightLabel(ex.palier) +
            " · " +
            fmt(ex.last.value) +
            "s"
          : ex.short + " –";

        const label =
          line.addText(text);

        label.font =
          Font.semiboldSystemFont(9);

        label.textColor =
          new Color(ex.color);

        label.lineLimit = 1;

        label.minimumScaleFactor =
          0.75;
      });

    if (row === 0) {
      body.addSpacer(3);
    }
  }

  body.addSpacer(5);

  // ----------------------------------------------------------
  // CHART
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
  // CROSSED
  // ----------------------------------------------------------

  const crossed = series.find(
    ex => ex.name === "Croisés"
  );

  if (crossed) {
    const line = body.addStack();

    line.centerAlignContent();

    const dot = line.addStack();

    dot.size =
      new Size(6, 6);

    dot.cornerRadius = 3;

    dot.backgroundColor =
      new Color(crossed.color);

    line.addSpacer(5);

    const text = crossed.last
      ? "CROSSED " +
        weightLabel(crossed.palier) +
        " · " +
        fmt(crossed.last.value) +
        " reps"
      : "CROSSED · Waiting";

    const label =
      line.addText(text);

    label.font =
      Font.semiboldSystemFont(9);

    label.textColor =
      new Color(crossed.color);
  }

  w.refreshAfterDate = new Date(
    Date.now() + 30 * 60000
  );

  return w;
}


// ============================================================
// ERROR WIDGET
// ============================================================

function errorWidget(error) {
  const w = new ListWidget();

  w.backgroundColor =
    COLOR.bg;

  w.setPadding(
    12, 12, 12, 12
  );

  const title = w.addText(
    "FINGER PROGRESSION ERROR"
  );

  title.font =
    Font.boldSystemFont(12);

  title.textColor =
    COLOR.pink;

  w.addSpacer(7);

  const message = w.addText(
    String(
      error.message || error
    )
  );

  message.font =
    Font.systemFont(9);

  message.textColor =
    COLOR.white;

  return w;
}


// ============================================================
// MAIN
// ============================================================

async function main() {
  if (config.runsInApp) {
    App.close();
  }

  section("FINGER PROGRESSION DEBUG START");

  log(
    "Script execution timestamp",
    new Date().toISOString()
  );

  let widget;

  try {
    const table =
      await loadTable();

    const series =
      getSeries(table);

    widget =
      buildWidget(series);

    section("WIDGET BUILD SUCCESS");

  } catch (error) {
    debugError(
      "FATAL ERROR",
      {
        message:
          error.message ||
          String(error),

        stack:
          error.stack ||
          "No stack available"
      }
    );

    widget =
      errorWidget(error);
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentMedium();
  }

  section("FINGER PROGRESSION DEBUG END");

  Script.complete();
}

await main();