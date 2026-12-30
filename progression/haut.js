// Variables used by Scriptable.
// icon-color: pink; icon-glyph: chart-line;

// ============================================================
// FITNOTES - PROGRESSION HAUT DU CORPS PAR PALIER
// Légende : palier actuel (lest) · répétitions moyennes de la dernière séance à ce palier.
// Courbes : moyenne des 4 meilleures séries de chaque séance au palier actuel.
// Pompes : séries normales et larges regroupées.
// Le moteur est dans shared/SportProgress.js
// ============================================================

const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

// ---------- RÉGLAGES ----------
const SETTINGS = {
  title: "Progression haut du corps",
  sets: 4,         // séries moyennées (les meilleures de la séance, à la même charge)
  sessions: 12,    // séances affichées
  dateTicks: 6,    // nombre de dates affichées en abscisse
  prefix: "+",     // lest ajouté (ex. +20kg) ; « PDC » si poids du corps seul
  exercises: [
    { short: "PULL-UP",  regex: /^pull-?up( x(?!1$)\d+)?$/i,                   color: "#00CFFF", line: 2 },
    { short: "DIPS",   regex: /^dips?( x(?!1$)\d+)?$/i,                      color: "#FF2E93", line: 2 },
    { short: "PUSH-UP", regex: /^push-?up (normal|large)( x(?!1$)\d+)?$/i,    color: "#FFB020", line: 2 }
  ]
};

// ---------- CHARGEMENT (même principe que tes autres widgets) ----------
async function fetchRepo(path) {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  if (local.fileExists(cache)) return local.readString(cache);
  const request = new Request(RAW_BASE + path + "?t=" + Date.now());
  const text = await request.loadString();
  if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
  local.writeString(cache, text);
  return text;
}

async function importRemote(path) {
  const module = { exports: {} };
  new Function("module", "exports", await fetchRepo(path))(module, module.exports);
  return module.exports;
}

async function loadTable() {
  const source = JSON.parse(await fetchRepo("shared/config/source.json"));
  const data = await importRemote("shared/FitNotesData.js");
  return data.load(source.bookmark);
}

const progress = await importRemote("shared/SportProgress.js");
await progress.run(SETTINGS, loadTable, { config, Script, App, console });