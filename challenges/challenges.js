// Variables used by Scriptable.
// icon-color: pink; icon-glyph: trophy;

// ============================================================
// FITNOTES - CHALLENGES HEBDOMADAIRES
// Tractions -> Dips -> Pompes -> Bilan
//
// Un challenge est considéré comme effectué dès qu'au moins
// une série correspondante apparaît dans le CSV FitNotes
// entre le lundi et le dimanche de la semaine en cours,
// à charge égale ou supérieure au score de référence.
//
// Objectif : +8 % de répétitions par rapport au score de
// référence, à charge égale ou supérieure.
// ============================================================

// Paramètres chargés depuis challenges/config/challenges.json (voir loadSettings)
const CONFIG = {};

// ============================================================
// COULEURS
// ============================================================

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  card2: new Color("#21152B"),
  pink: new Color("#FF2E93"),
  pinkLight: new Color("#FF70C5"),
  pinkDark: new Color("#4A1238"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  mutedDark: new Color("#625873"),
  green: new Color("#2EE59D"),
  greenDark: new Color("#12382B"),
  orange: new Color("#FFB547"),
  red: new Color("#FF5757"),
  redDark: new Color("#3D1419")
};

const fm = FileManager.iCloud();
const now = new Date();

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// Télécharge un fichier du dépôt ; hors ligne, la dernière copie valide est utilisée
async function fetchRepo(path, check) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  // Copie récente (< 15 min) : pas de réseau, le widget s'affiche plus vite
  if (local.fileExists(cache) && Date.now() - local.modificationDate(cache).getTime() < 15 * 60 * 1000) {
    return local.readString(cache);
  }
  let text;
  try {
    const request = new Request(RAW_BASE + path + "?t=" + Date.now());
    text = await request.loadString();
    if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
  } catch (error) {
    if (!local.fileExists(cache)) throw error;
    return local.readString(cache);
  }
  if (check) check(text);
  local.writeString(cache, text);
  return text;
}

async function importRemote(path) {
  const module = { exports: {} };
  new Function("module", "exports", await fetchRepo(path))(module, module.exports);
  return module.exports;
}

async function importJson(path) {
  return JSON.parse(await fetchRepo(path, text => {
    try { JSON.parse(text); } catch (error) { throw new Error("JSON invalide dans " + path + " : " + error.message); }
  }));
}

async function loadSettings() {
  const [settings, source] = await Promise.all([
    importJson("challenges/config/challenges.json"),
    importJson("shared/config/source.json")
  ]);
  Object.assign(CONFIG, settings, { bookmarkName: source.bookmark });
}

// ============================================================
// DATES
// ============================================================

function dateOnly(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function mondayOf(d) {
  const x = dateOnly(d);
  const day = x.getDay();
  x.setDate(x.getDate() - (day === 0 ? 6 : day - 1));
  return x;
}

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function getISOWeek(date) {
  const d = new Date(Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ));

  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);

  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));

  return Math.ceil(
    (((d - yearStart) / 86400000) + 1) / 7
  );
}

// ============================================================
// CSV
// ============================================================

function parseCSVLine(line) {
  const out = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      out.push(value.trim());
      value = "";
    } else {
      value += ch;
    }
  }

  out.push(value.trim());
  return out;
}

function normalizeName(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function numberOrNull(v) {
  if (
    v === null ||
    v === undefined ||
    String(v).trim() === ""
  ) {
    return null;
  }

  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// ============================================================
// LECTURE DU DERNIER CSV FITNOTES
// ============================================================

async function readLatestFitNotesCSV() {
  const { fileName, headers, rows } = await (await importRemote("shared/FitNotesData.js")).load(CONFIG.bookmarkName);

  const idx = name => headers.findIndex(
    h => normalizeName(h) === normalizeName(name)
  );

  const col = {
    date: idx("Date"),
    exercise: idx("Exercise"),
    weight: idx("Weight (kg)"),
    reps: idx("Reps")
  };

  if (Object.values(col).some(v => v < 0)) {
    throw new Error(
      "Colonnes manquantes : Date, Exercise, Weight (kg), Reps."
    );
  }

  const records = [];

  for (let i = 1; i <= rows.length; i++) {
    const cells = rows[i - 1];

    const date = (cells[col.date] || "").trim();
    const name = normalizeName(cells[col.exercise]);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }

    const exercise = CONFIG.exercises.find(
      e => e.names.includes(name)
    );

    if (!exercise) continue;

    const reps = numberOrNull(cells[col.reps]);
    const weight = numberOrNull(cells[col.weight]) ?? 0;

    if (reps === null || reps <= 0) continue;

    records.push({
      key: exercise.key,
      date: date,
      weight: weight,
      reps: Math.floor(reps),
      row: i
    });
  }

  return {
    records: records,
    fileName: fileName
  };
}

// ============================================================
// SCORE DE RÉFÉRENCE
//
// Meilleur poids enregistré avant le lundi de la semaine.
// À ce poids, on retient le plus grand nombre de répétitions.
// Seules les séries de plus de 5 répétitions sont éligibles.
// ============================================================

function getBaselineScore(records, exerciseKey, mondayISO) {
  const eligible = records.filter(r =>
    r.key === exerciseKey &&
    r.date < mondayISO &&
    r.reps > CONFIG.minRepsExclusive
  );

  if (!eligible.length) return null;

  const maxWeight = Math.max(...eligible.map(r => r.weight));

  const best = eligible
    .filter(r => r.weight === maxWeight)
    .sort((a, b) =>
      b.reps - a.reps ||
      b.date.localeCompare(a.date) ||
      b.row - a.row
    );

  return best[0] || null;
}

// ============================================================
// PERFORMANCE DE LA SEMAINE
//
// Seules les séries réalisées à une charge égale ou supérieure
// au score de référence sont prises en compte.
// ============================================================

function getWeeklyAttempt(
  records,
  exerciseKey,
  mondayISO,
  nextMondayISO,
  baselineWeight
) {
  let pool = records.filter(r =>
    r.key === exerciseKey &&
    r.date >= mondayISO &&
    r.date < nextMondayISO
  );

  if (baselineWeight !== null && baselineWeight !== undefined) {
    pool = pool.filter(r => r.weight >= baselineWeight - 0.001);
  }

  if (!pool.length) return null;

  return [...pool].sort((a, b) =>
    b.weight - a.weight ||
    b.reps - a.reps ||
    b.date.localeCompare(a.date) ||
    b.row - a.row
  )[0] || null;
}

// ============================================================
// OBJECTIFS ET CALCULS
// ============================================================

function calculateTarget(score) {
  if (!score) return null;
  return Math.ceil(score.reps * (1 + CONFIG.progression));
}

function weightLabel(weight) {
  if (Math.abs(weight) < 0.001) {
    return "POIDS DU CORPS";
  }

  return `+${Number(weight.toFixed(2))} KG`;
}

function getDiffData(baseline, attempt) {
  if (!baseline || !attempt || baseline.reps <= 0) return null;

  const diff = attempt.reps - baseline.reps;
  const pct = Math.round((diff / baseline.reps) * 100);

  return { diff, pct };
}

// ============================================================
// ÉTAT DU CYCLE HEBDOMADAIRE
// ============================================================

function getWeeklyData(records, monday) {
  const mondayISO = isoDate(monday);
  const nextMondayISO = isoDate(addDays(monday, 7));

  const challenges = CONFIG.exercises.map(exercise => {
    const score = getBaselineScore(
      records,
      exercise.key,
      mondayISO
    );

    const attempt = getWeeklyAttempt(
      records,
      exercise.key,
      mondayISO,
      nextMondayISO,
      score ? score.weight : null
    );

    const target = calculateTarget(score);

    const completed = attempt !== null;
    const success = Boolean(
      score &&
      target !== null &&
      attempt &&
      (attempt.weight > score.weight + 0.001 || attempt.reps >= target)
    );

    return {
      exercise,
      score,
      target,
      attempt,
      completed,
      success
    };
  });

  const activeIndex = challenges.findIndex(c => !c.completed);
  const allCompleted = activeIndex === -1;

  return {
    monday,
    mondayISO,
    nextMondayISO,
    challenges,
    activeIndex,
    active: allCompleted ? null : challenges[activeIndex],
    allCompleted
  };
}

// ============================================================
// AFFICHAGE - OUTILS
// ============================================================

function addText(parent, value, font, color) {
  const t = parent.addText(String(value));
  t.font = font;
  t.textColor = color;
  return t;
}

function addPill(parent, value, color, bg, fontSize = 8) {
  const s = parent.addStack();
  s.backgroundColor = bg;
  s.cornerRadius = 5;
  s.setPadding(3, 7, 3, 7);

  addText(s, value, Font.boldSystemFont(fontSize), color);
  return s;
}

function addHeader(panel, title, weekLabel) {
  const row = panel.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  addText(row, title, Font.blackSystemFont(17), C.pink);
  row.addSpacer();

  addPill(
    row,
    `+${Math.round(CONFIG.progression * 100)} %`,
    C.pinkLight,
    C.pinkDark
  );

  row.addSpacer(6);
  addPill(row, weekLabel, C.muted, C.card2);
}

function addScoreColumns(panel, challenge) {
  const score = challenge.score;
  const attempt = challenge.attempt;
  const row = panel.addStack();

  row.layoutHorizontally();
  row.centerAlignContent();

  const left = row.addStack();
  left.layoutVertically();

  addText(
    left,
    score ? "SCORE DE RÉFÉRENCE" : "RÉFÉRENCE",
    Font.boldSystemFont(7.5),
    C.muted
  );

  left.addSpacer(4);

  if (score) {
    addText(left, `${score.reps} REPS`, Font.blackSystemFont(23), C.white);
    addText(left, weightLabel(score.weight), Font.boldSystemFont(8), C.muted);
  } else {
    addText(left, "—", Font.blackSystemFont(23), C.white);
    addText(left, "PAS DE SCORE", Font.boldSystemFont(8), C.muted);
  }

  row.addSpacer();

  addText(row, "→", Font.boldSystemFont(19), C.mutedDark);
  row.addSpacer();

  const right = row.addStack();
  right.layoutVertically();

  if (attempt) {
    const color = challenge.success ? C.green : C.orange;

    addText(
      right,
      `RÉALISÉ · OBJ. ${challenge.target ?? "—"}`,
      Font.boldSystemFont(7.5),
      color
    );

    right.addSpacer(4);
    addText(right, `${attempt.reps} REPS`, Font.blackSystemFont(23), color);
    addText(right, weightLabel(attempt.weight), Font.boldSystemFont(8), C.muted);
  } else if (challenge.target !== null) {
    addText(right, "OBJECTIF", Font.boldSystemFont(7.5), C.pinkLight);
    right.addSpacer(4);
    addText(
      right,
      `${challenge.target} REPS`,
      Font.blackSystemFont(23),
      C.pinkLight
    );
    addText(right, weightLabel(score.weight), Font.boldSystemFont(8), C.muted);
  } else {
    addText(right, "À ENREGISTRER", Font.boldSystemFont(7.5), C.pinkLight);
    right.addSpacer(4);
    addText(right, "NOUVEAU", Font.blackSystemFont(19), C.pinkLight);
    addText(right, "SCORE DE DÉPART", Font.boldSystemFont(8), C.muted);
  }
}

// ============================================================
// WIDGET DU CHALLENGE ACTIF
// ============================================================

function buildActiveWidget(data) {
  const challenge = data.active;
  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);
  w.spacing = 0;

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 12;
  panel.setPadding(12, 12, 12, 12);

  addHeader(
    panel,
    challenge.exercise.title,
    `S${getISOWeek(now)}`
  );

  panel.addSpacer(12);

  // Étapes T · D · P ; remplacées par le % de progression une fois l'exo fait
  const progress = panel.addStack();
  progress.layoutHorizontally();
  progress.centerAlignContent();

  data.challenges.forEach((item, index) => {
    const done = item.completed;
    const current = index === data.activeIndex;

    const color = done
      ? (item.success ? C.green : C.orange)
      : (current ? C.pinkLight : C.mutedDark);

    let label = item.exercise.title[0];
    if (done) {
      const weightDiff = item.score
        ? Number((item.attempt.weight - item.score.weight).toFixed(2))
        : 0;
      const diff = getDiffData(item.score, item.attempt);
      if (weightDiff > 0.001) label = `+${weightDiff}kg`;
      else if (diff) label = `${diff.pct >= 0 ? "+" : ""}${diff.pct}%`;
      else label = "✓";
    }

    const step = progress.addStack();
    step.backgroundColor = done ? C.greenDark : (current ? C.pinkDark : C.card2);
    step.cornerRadius = 5;
    step.setPadding(4, 8, 4, 8);

    addText(step, label, Font.boldSystemFont(9), color);

    if (index < data.challenges.length - 1) {
      progress.addSpacer(5);
      addText(progress, "—", Font.systemFont(9), C.mutedDark);
      progress.addSpacer(5);
    }
  });

  panel.addSpacer(12);

  addScoreColumns(panel, challenge);

  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);

  return w;
}

// ============================================================
// BILAN D'UN EXERCICE
// ============================================================

function addSummaryExercise(panel, challenge) {
  const row = panel.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  const left = row.addStack();
  left.layoutVertically();

  addText(
    left,
    challenge.exercise.title,
    Font.boldSystemFont(10.5),
    C.white
  );

  left.addSpacer(1);

  if (!challenge.attempt) {
    addText(left, "Aucune série trouvée", Font.systemFont(9), C.muted);
    row.addSpacer();
    addPill(row, "MANQUANT", C.orange, C.card2, 9);
    return;
  }

  const attempt = challenge.attempt;
  const baseline = challenge.score;

  if (!baseline) {
    addText(
      left,
      `${attempt.reps} reps · ${weightLabel(attempt.weight)}`,
      Font.systemFont(9),
      C.muted
    );

    row.addSpacer();
    addPill(row, "RÉFÉRENCE CRÉÉE", C.orange, C.card2, 9);
    return;
  }

  const weightDiff = Number((attempt.weight - baseline.weight).toFixed(2));

  if (weightDiff > 0.001) {
    addText(
      left,
      `${attempt.reps} reps · ${weightLabel(attempt.weight)}`,
      Font.systemFont(9),
      C.muted
    );

    row.addSpacer();
    addPill(row, `CHARGE +${weightDiff} KG`, C.green, C.greenDark, 9);
    return;
  }

  const diff = getDiffData(baseline, attempt);

  addText(
    left,
    `${baseline.reps} → ${attempt.reps} reps · ${weightLabel(attempt.weight)}`,
    Font.systemFont(9),
    C.muted
  );

  row.addSpacer();

  const good = diff.diff >= 0;
  const color = good ? C.green : C.red;
  const bg = good ? C.greenDark : C.redDark;
  const sign = diff.diff > 0 ? "+" : "";

  addPill(
    row,
    `${sign}${diff.diff} · ${diff.pct > 0 ? "+" : ""}${diff.pct} %`,
    color,
    bg,
    9
  );
}

// ============================================================
// WIDGET BILAN FINAL
// ============================================================

function buildSummaryWidget(data) {
  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);
  w.spacing = 0;

  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });

  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 12;
  panel.setPadding(12, 12, 12, 12);

  addHeader(panel, "BILAN HEBDOMADAIRE", `S${getISOWeek(now)}`);

  panel.addSpacer(10);

  data.challenges.forEach((challenge, index) => {
    addSummaryExercise(panel, challenge);

    if (index < data.challenges.length - 1) {
      panel.addSpacer(8);
    }
  });

  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);

  return w;
}

// ============================================================
// ERREUR
// ============================================================

function buildError(error) {
  const w = new ListWidget();

  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);

  addText(w, "FITNOTES · ERREUR", Font.boldSystemFont(12), C.red);
  w.addSpacer(7);

  addText(
    w,
    error.message || String(error),
    Font.systemFont(9),
    C.white
  );

  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);

  return w;
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  // Ferme Scriptable si le widget vient d'être touché
  if (config.runsInApp) App.close();

  let widget;

  try {
    await loadSettings();
    const { records, fileName } = await readLatestFitNotesCSV();

    const monday = mondayOf(now);
    const data = getWeeklyData(records, monday);

    widget = data.allCompleted
      ? buildSummaryWidget(data)
      : buildActiveWidget(data);

    console.log(`CSV utilisé : ${fileName}`);
    console.log(`Semaine : ${data.mondayISO}`);

  } catch (e) {
    console.error(e);
    widget = buildError(e);
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    Script.setWidget(widget);
    await widget.presentMedium();
  }

  Script.complete();
}

await main();
