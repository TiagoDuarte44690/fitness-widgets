// Variables used by Scriptable.
// icon-color: pink; icon-glyph: calendar-check;

// ============================================================
// FITNESS — SÉANCES DU JOUR
// Formats : petit, moyen et grand
// Données locales uniquement si le cache est disponible.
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
  pink: new Color("#FF2E93"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9800")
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

function text(parent, value, font, color) {
  const t = parent.addText(String(value));
  t.font = font;
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

function duration(minutes) {
  const m = Math.round(minutes);

  if (m < 60) return `${m} min`;

  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

function dateLabel(date) {
  const f = new DateFormatter();
  f.locale = "fr_FR";
  f.dateFormat = "d MMM";
  return f.string(date).toUpperCase();
}

// ============================================================
// CARTE D'UNE SÉANCE
// ============================================================

function sessionRow(parent, session, small) {
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  row.backgroundColor = C.card;
  row.cornerRadius = 8;
  row.setPadding(6, 8, 6, 8);

  text(
    row,
    session.name,
    Font.boldSystemFont(small ? 11 : 13),
    C.white
  );

  row.addSpacer();

  text(
    row,
    duration(session.minutes),
    Font.semiboldSystemFont(small ? 9 : 11),
    C.cyan
  );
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
    table, cfg, today
  );

  // Le moteur classe actuellement les séances du jour
  // dans "sessions", même si elles ne sont pas terminées.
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

  const total = sessions.reduce(
    (sum, s) => sum + s.minutes, 0
  );

  const family = config.runsInWidget
    ? config.widgetFamily
    : "medium";

  const small = family === "small";
  const large = family === "large";

  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(10, 12, 10, 12);

  // ==========================================================
  // EN-TÊTE
  // ==========================================================

  const header = w.addStack();
  header.centerAlignContent();

  text(
    header,
    small ? "Séances du jour" : "Séances du jour",
    Font.boldSystemFont(small ? 12 : 16),
    C.white
  );

  if (!small) {
    header.addSpacer();
    text(
      header,
      dateLabel(new Date()),
      Font.boldSystemFont(10),
      C.pink
    );
  }

  w.addSpacer(3);

  // ==========================================================
  // RÉSUMÉ
  // ==========================================================

  const count = sessions.length;

  text(
    w,
    `${count} séance${count > 1 ? "s" : ""} · ${duration(total)}`,
    Font.semiboldSystemFont(small ? 9 : 10),
    C.muted
  );

  w.addSpacer(8);

  // ==========================================================
  // AUCUNE SÉANCE
  // ==========================================================

  if (!count) {
    w.addSpacer();

    text(
      w,
      "Repos",
      Font.boldSystemFont(20),
      C.green
    );

    w.addSpacer(3);

    text(
      w,
      "Aucune séance prévue",
      Font.systemFont(10),
      C.muted
    );

    w.addSpacer();
    return w;
  }

  // ==========================================================
  // LISTE DES SÉANCES
  // ==========================================================

  const max = small ? 3 : large ? 8 : 4;
  const visible = sessions.slice(0, max);

  visible.forEach((s, i) => {
    sessionRow(w, s, small);

    if (i < visible.length - 1) {
      w.addSpacer(4);
    }
  });

  if (count > max) {
    w.addSpacer(3);

    text(
      w,
      `+ ${count - max} autre(s)`,
      Font.semiboldSystemFont(9),
      C.muted
    );
  }

  w.addSpacer();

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
    await w.presentMedium();
  }

} catch (error) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;

  text(
    w,
    "ERREUR SÉANCES",
    Font.boldSystemFont(12),
    C.pink
  );

  w.addSpacer(5);

  text(
    w,
    error.message || error,
    Font.systemFont(10),
    C.white
  );

  if (config.runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentMedium();
  }
}

Script.complete();