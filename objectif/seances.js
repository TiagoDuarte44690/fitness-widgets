// Variables used by Scriptable.
// icon-color: pink; icon-glyph: calendar-check;

// ============================================================
// FITNESS — SÉANCES DU JOUR
// Format : petit widget carré
// ============================================================

const RAW_BASE =
  "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  track: new Color("#221B36"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  cyan: new Color("#00D2FF"),
  blue: new Color("#4385FF"),
  pink: new Color("#FF2E93"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9F1C")
};

const local = FileManager.local();
const dir = local.libraryDirectory();

// ============================================================
// CHARGEMENT DES MODULES
// ============================================================

async function loadFile(path) {
  const cache = local.joinPath(
    dir, "repo-" + path.replace(/\//g, "_")
  );

  if (local.fileExists(cache)) {
    return local.readString(cache);
  }

  const req = new Request(RAW_BASE + path);
  req.timeoutInterval = 15;

  const content = await req.loadString();

  if (req.response.statusCode !== 200) {
    throw new Error("Chargement impossible : " + path);
  }

  local.writeString(cache, content);
  return content;
}

async function moduleLoad(path) {
  const module = { exports: {} };

  new Function(
    "module",
    "exports",
    await loadFile(path)
  )(module, module.exports);

  return module.exports;
}

async function jsonLoad(path) {
  return JSON.parse(await loadFile(path));
}

// ============================================================
// OUTILS
// ============================================================

function txt(parent, value, font, color) {
  const t = parent.addText(String(value));

  t.font = font;
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.65;

  return t;
}

function duration(minutes) {
  const m = Math.round(minutes || 0);

  if (m < 60) return `${m} min`;

  const h = Math.floor(m / 60);
  const rest = m % 60;

  return rest
    ? `${h}h${String(rest).padStart(2, "0")}`
    : `${h}h`;
}

// ============================================================
// PASTILLE COLORÉE
// ============================================================

function dot(parent, color) {
  const d = parent.addStack();

  d.size = new Size(8, 8);
  d.cornerRadius = 4;
  d.backgroundColor = color;
}

// ============================================================
// LIGNE D'UNE SÉANCE
// ============================================================

function sessionRow(parent, session, index) {
  const colors = [
    C.cyan,
    C.blue,
    C.pink,
    C.orange,
    C.green
  ];

  const row = parent.addStack();

  row.layoutHorizontally();
  row.centerAlignContent();

  // Pastille
  dot(row, colors[index % colors.length]);

  row.addSpacer(6);

  // Nom de la séance
  txt(
    row,
    session.name,
    Font.boldSystemFont(13),
    C.white
  );

  row.addSpacer(4);

  // Durée
  txt(
    row,
    duration(session.minutes),
    Font.semiboldSystemFont(11),
    C.cyan
  );
}

// ============================================================
// BARRE DU BAS
// ============================================================

function footer(parent) {
  const bar = parent.addStack();

  bar.layoutHorizontally();
  bar.centerAlignContent();

  bar.backgroundColor = C.card;
  bar.cornerRadius = 9;
  bar.setPadding(7, 9, 7, 9);

  txt(
    bar,
    "À réaliser",
    Font.semiboldSystemFont(10),
    C.muted
  );

  bar.addSpacer();

  const symbol = SFSymbol.named("play.circle");
  const img = bar.addImage(symbol.image);

  img.imageSize = new Size(15, 15);
  img.tintColor = C.muted;
}

// ============================================================
// CONSTRUCTION DU WIDGET
// ============================================================

async function buildWidget() {

  const [
    dates,
    history,
    configBuilder,
    data,
    detection,
    objectif,
    volume,
    source
  ] = await Promise.all([
    moduleLoad("shared/SportDates.js"),
    moduleLoad("shared/SportHistory.js"),
    moduleLoad("shared/SportConfig.js"),
    moduleLoad("shared/FitNotesData.js"),
    jsonLoad("shared/config/detection.json"),
    jsonLoad("objectif/config/objectif.json"),
    jsonLoad("volume/config/volume.json"),
    jsonLoad("shared/config/source.json")
  ]);

  const cfg = configBuilder({
    detection,
    objectif,
    volume
  });

  const today = dates.isoOf(new Date());

  const table = await data.load(source.bookmark);

  const result = history(dates).build(
    table,
    cfg,
    today
  );

  // ==========================================================
  // SÉANCES DU JOUR
  // ==========================================================

  const sessions = result.sessions
    .filter(s => s.date === today)
    .map(s => {

      const info =
        cfg.activities[s.key] ||
        cfg.timed.find(t => t.key === s.key) ||
        {};

      return {
        ...s,
        name: info.short || info.label || s.key
      };
    });

  const count = sessions.length;

  const total = sessions.reduce(
    (sum, s) => sum + (s.minutes || 0),
    0
  );

  // ==========================================================
  // WIDGET
  // ==========================================================

  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);

  // ==========================================================
  // EN-TÊTE : SÉANCES + DURÉE TOTALE
  // ==========================================================

  const header = w.addStack();

  header.layoutHorizontally();
  header.centerAlignContent();

  txt(
    header,
    "SÉANCES",
    Font.heavySystemFont(16),
    C.white
  );

  header.addSpacer();

  txt(
    header,
    duration(total),
    Font.boldSystemFont(13),
    C.green
  );

  w.addSpacer(12);

  // ==========================================================
  // AUCUNE SÉANCE
  // ==========================================================

  if (count === 0) {

    w.addSpacer();

    txt(
      w,
      "Repos",
      Font.heavySystemFont(22),
      C.green
    );

    w.addSpacer(4);

    txt(
      w,
      "Aucune séance prévue",
      Font.mediumSystemFont(10),
      C.muted
    );

    w.addSpacer();

  } else {

    // ========================================================
    // LISTE DES SÉANCES
    // ========================================================

    const max = 4;
    const visible = sessions.slice(0, max);

    visible.forEach((s, i) => {

      sessionRow(w, s, i);

      if (i < visible.length - 1) {
        w.addSpacer(7);
      }

    });

    if (count > max) {

      w.addSpacer(4);

      txt(
        w,
        `+ ${count - max} autre(s)`,
        Font.mediumSystemFont(9),
        C.muted
      );
    }

    // ========================================================
    // PIED DU WIDGET
    // ========================================================

    w.addSpacer();

    footer(w);
  }

  w.refreshAfterDate = new Date(
    Date.now() + 15 * 60000
  );

  return w;
}

// ============================================================
// EXÉCUTION
// ============================================================

try {

  const w = await buildWidget();

  if (config.runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentSmall();
  }

} catch (error) {

  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);

  txt(
    w,
    "ERREUR",
    Font.boldSystemFont(13),
    C.pink
  );

  w.addSpacer(5);

  txt(
    w,
    String(error.message || error),
    Font.systemFont(10),
    C.white
  );

  if (config.runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentSmall();
  }
}

Script.complete();