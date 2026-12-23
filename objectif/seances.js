// Variables used by Scriptable.
// icon-color: pink; icon-glyph: calendar-check;

// ============================================================
// FITNESS — SÉANCE DU JOUR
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
// CHARGEMENT LOCAL DES MODULES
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
    "module", "exports", await loadFile(path)
  )(module, module.exports);

  return module.exports;
}

async function jsonLoad(path) {
  return JSON.parse(await loadFile(path));
}

// ============================================================
// TEXTE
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

  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

function dateLabel(date) {
  const f = new DateFormatter();
  f.locale = "fr_FR";
  f.dateFormat = "d MMM";
  return f.string(date).toUpperCase();
}

// ============================================================
// PASTILLE COLORÉE
// ============================================================

function dot(parent, color) {
  const d = parent.addStack();
  d.size = new Size(7, 7);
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

  dot(row, colors[index % colors.length]);
  row.addSpacer(5);

  txt(
    row,
    `${index + 1}. ${session.name}`,
    Font.boldSystemFont(12),
    C.white
  );

  row.addSpacer(3);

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

function footer(parent, count) {
  const bar = parent.addStack();
  bar.layoutHorizontally();
  bar.centerAlignContent();
  bar.backgroundColor = C.card;
  bar.cornerRadius = 9;
  bar.setPadding(6, 8, 6, 8);

  txt(
    bar,
    count > 0 ? `${count} à valider` : "Repos",
    Font.semiboldSystemFont(10),
    C.muted
  );

  bar.addSpacer();

  const symbol = SFSymbol.named("play.circle");
  const img = bar.addImage(symbol.image);
  img.imageSize = new Size(14, 14);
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
    table, cfg, today
  );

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
    (sum, s) => sum + (s.minutes || 0), 0
  );

  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);

  // ==========================================================
  // EN-TÊTE : TITRE + DATE
  // ==========================================================

  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const title = header.addStack();
  title.layoutVertically();

  txt(
    title, "SÉANCE",
    Font.heavySystemFont(14), C.white
  );

  txt(
    title, "DU JOUR",
    Font.heavySystemFont(14), C.white
  );

  header.addSpacer(4);

  const date = header.addStack();
  date.backgroundColor = C.card;
  date.cornerRadius = 6;
  date.setPadding(3, 5, 3, 5);

  txt(
    date,
    dateLabel(new Date()),
    Font.boldSystemFont(9),
    C.muted
  );

  w.addSpacer(8);

  // ==========================================================
  // NOMBRE DE SÉANCES ET DURÉE
  // ==========================================================

  txt(
    w,
    `${count} SÉANCE${count > 1 ? "S" : ""} · ${duration(total).toUpperCase()}`,
    Font.boldSystemFont(10),
    C.green
  );

  w.addSpacer(8);

  // ==========================================================
  // LISTE DES SÉANCES
  // ==========================================================

  if (count === 0) {

    w.addSpacer();

    txt(
      w, "Repos",
      Font.heavySystemFont(20),
      C.green
    );

    w.addSpacer(3);

    txt(
      w, "Aucune séance prévue",
      Font.mediumSystemFont(10),
      C.muted
    );

  } else {

    const max = 3;
    const visible = sessions.slice(0, max);

    visible.forEach((s, i) => {
      sessionRow(w, s, i);

      if (i < visible.length - 1) {
        w.addSpacer(6);
      }
    });

    if (count > max) {
      w.addSpacer(3);

      txt(
        w,
        `+ ${count - max} autre(s)`,
        Font.mediumSystemFont(9),
        C.muted
      );
    }
  }

  // ==========================================================
  // PIED DU WIDGET
  // ==========================================================

  w.addSpacer();

  footer(w, count);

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
    w, "ERREUR",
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