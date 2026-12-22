// Variables used by Scriptable.
// icon-color: pink; icon-glyph: chart-line;

// ============================================================
// FITNOTES - PROGRESSION HAUT DU CORPS
// Moyenne de 4 séries : tractions, dips, pompes.
// Comparaison à charge constante.
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

async function fetchRepo(path) {
  const local = FileManager.local();
  const cache = local.joinPath(
    local.libraryDirectory(),
    "repo-" + path.replace(/\//g, "_")
  );

  if (local.fileExists(cache)) {
    return local.readString(cache);
  }

  const request = new Request(RAW_BASE + path);
  const text = await request.loadString();

  if (request.response.statusCode !== 200) {
    throw new Error("HTTP " + request.response.statusCode);
  }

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
  return JSON.parse(await fetchRepo(path));
}

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  green: new Color("#2EE59D"),
  red: new Color("#FF5555"),
  border: new Color("#2D2345")
};

function number(value) {
  return Number(String(value).replace(",", "."));
}

function format(value) {
  return value.toFixed(1).replace(".", ",");
}

// ============================================================
// DONNÉES
// ============================================================

async function getData() {
  const [settings, source, data] = await Promise.all([
    importJson("progression/config/haut.json"),
    importJson("shared/config/source.json"),
    importRemote("shared/FitNotesData.js")
  ]);

  const table = await data.load(source.bookmark);
  const headers = table.headers;
  const rows = table.rows;

  const idx = name => headers.indexOf(name);

  const col = {
    date: idx("Date"),
    exercise: idx("Exercise"),
    weight: idx("Weight (kg)"),
    reps: idx("Reps"),
    warmup: idx("Is Warmup")
  };

  if (
    [col.date, col.exercise, col.weight, col.reps]
      .some(i => i < 0)
  ) {
    throw new Error("Colonnes FitNotes manquantes");
  }

  const today = new Date();
  const todayISO =
    today.getFullYear() + "-" +
    String(today.getMonth() + 1).padStart(2, "0") + "-" +
    String(today.getDate()).padStart(2, "0");

  const exercises = settings.exercises.map(ex => {
    const regex = new RegExp(ex.exercise, "i");
    const byDay = new Map();

    for (const row of rows) {
      const name = String(row[col.exercise] || "").trim();

      if (!regex.test(name)) continue;

      const date = String(row[col.date] || "").trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (date > todayISO) continue;

      if (
        col.warmup >= 0 &&
        ["1", "true"].includes(
          String(row[col.warmup]).toLowerCase()
        )
      ) continue;

      const weight = number(row[col.weight]);
      const reps = number(row[col.reps]);

      if (!Number.isFinite(weight)) continue;
      if (!Number.isFinite(reps) || reps <= 0) continue;

      if (Math.abs(weight - settings.weightKg) > 0.01) {
        continue;
      }

      if (!byDay.has(date)) byDay.set(date, []);

      byDay.get(date).push(reps);
    }

    const history = [...byDay.entries()]
      .filter(([date, reps]) => reps.length === settings.sets)
      .map(([date, reps]) => ({
        date,
        avg: reps.reduce((a, b) => a + b, 0) / settings.sets
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-settings.sessionsShown);

    const first = history[0];
    const last = history[history.length - 1];

    return {
      title: ex.title,
      color: new Color(ex.color),
      history,
      current: last ? last.avg : null,
      delta: first && last ? last.avg - first.avg : null
    };
  });

  return { settings, exercises };
}

// ============================================================
// GRAPHIQUE
// ============================================================

function drawChart(exercises, width, height) {
  const scale = Device.screenScale();

  const ctx = new DrawContext();
  ctx.size = new Size(width * scale, height * scale);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  const all = exercises.flatMap(e => e.history.map(h => h.avg));

  if (!all.length) return ctx.getImage();

  const dates = [...new Set(
    exercises.flatMap(e => e.history.map(h => h.date))
  )].sort();

  if (!dates.length) return ctx.getImage();

  const min = Math.max(0, Math.floor(Math.min(...all) - 3));
  const max = Math.ceil(Math.max(...all) + 3);
  const range = Math.max(1, max - min);

  const left = 26 * scale;
  const right = 8 * scale;
  const top = 8 * scale;
  const bottom = 18 * scale;

  const chartW = width * scale - left - right;
  const chartH = height * scale - top - bottom;

  const xOf = date => {
    const i = dates.indexOf(date);
    return left + (dates.length === 1
      ? chartW / 2
      : i / (dates.length - 1) * chartW);
  };

  const yOf = value =>
    top + chartH - ((value - min) / range) * chartH;

  // Grille
  for (let i = 0; i <= 4; i++) {
    const value = min + range * i / 4;
    const y = yOf(value);

    const path = new Path();
    path.move(new Point(left, y));
    path.addLine(new Point(left + chartW, y));

    ctx.addPath(path);
    ctx.setStrokeColor(C.border);
    ctx.setLineWidth(0.6 * scale);
    ctx.strokePath();

    ctx.setFont(Font.systemFont(7 * scale));
    ctx.setTextColor(C.muted);
    ctx.setTextAlignedRight();

    ctx.drawTextInRect(
      String(Math.round(value)),
      new Rect(0, y - 5 * scale, left - 5 * scale, 10 * scale)
    );
  }

  // Courbes
  exercises.forEach(ex => {
    const points = ex.history.map(h =>
      new Point(xOf(h.date), yOf(h.avg))
    );

    if (!points.length) return;

    if (points.length > 1) {
      const path = new Path();
      path.move(points[0]);

      for (let i = 1; i < points.length; i++) {
        path.addLine(points[i]);
      }

      ctx.addPath(path);
      ctx.setStrokeColor(ex.color);
      ctx.setLineWidth(2 * scale);
      ctx.strokePath();
    }

    points.forEach((point, i) => {
      const radius = i === points.length - 1
        ? 3 * scale
        : 1.5 * scale;

      ctx.setFillColor(ex.color);
      ctx.fillEllipse(
        new Rect(
          point.x - radius,
          point.y - radius,
          radius * 2,
          radius * 2
        )
      );
    });
  });

  // Dates
  ctx.setTextAlignedCenter();
  ctx.setTextColor(C.muted);
  ctx.setFont(Font.systemFont(7 * scale));

  const label = date => date.slice(8, 10) + "/" + date.slice(5, 7);

  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];

  ctx.drawTextInRect(
    label(firstDate),
    new Rect(left, height * scale - 12 * scale, 40 * scale, 10 * scale)
  );

  if (dates.length > 1) {
    ctx.drawTextInRect(
      label(lastDate),
      new Rect(
        width * scale - 48 * scale,
        height * scale - 12 * scale,
        40 * scale,
        10 * scale
      )
    );
  }

  return ctx.getImage();
}

// ============================================================
// WIDGET
// ============================================================

function addText(stack, text, size, color, bold = false) {
  const t = stack.addText(String(text));
  t.font = bold
    ? Font.boldSystemFont(size)
    : Font.systemFont(size);
  t.textColor = color;
  return t;
}

function buildWidget(data) {
  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const header = body.addStack();
  header.centerAlignContent();

  addText(header, data.settings.title, 14, C.white, true);

  header.addSpacer();

  addText(
    header,
    "+" + data.settings.weightKg + " kg",
    10,
    new Color("#FF70C5"),
    true
  );

  body.addSpacer(8);

  const chart = body.addImage(
    drawChart(data.exercises, 306, 110)
  );
  chart.imageSize = new Size(306, 110);

  body.addSpacer(8);

  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 10;
  panel.setPadding(8, 10, 8, 10);

  data.exercises.forEach((ex, i) => {
    if (i > 0) panel.addSpacer(5);

    const row = panel.addStack();
    row.centerAlignContent();

    addText(row, ex.title, 10, ex.color, true);

    row.addSpacer();

    if (ex.current === null) {
      addText(row, "Aucune séance complète", 9, C.muted);
      return;
    }

    addText(row, format(ex.current) + " reps", 10, C.white, true);

    row.addSpacer(8);

    const delta = ex.delta || 0;
    const sign = delta > 0 ? "+" : "";

    addText(
      row,
      sign + format(delta),
      10,
      delta > 0 ? C.green : delta < 0 ? C.red : C.muted,
      true
    );
  });

  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);

  return w;
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  let widget;

  try {
    widget = buildWidget(await getData());
  } catch (error) {
    console.error(error);

    widget = new ListWidget();
    widget.backgroundColor = C.bg;

    addText(widget, "ERREUR PROGRESSION", 12, C.red, true);
    widget.addSpacer(8);
    addText(widget, error.message || String(error), 10, C.white);
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentLarge();
  }

  Script.complete();
}

await main();