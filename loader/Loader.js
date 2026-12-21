// ============================================================
// CHARGEUR - à coller dans Scriptable, un script par widget.
// Seule la ligne SCRIPT change :
//   "objectif/objectif.js", "volume/volume.js",
//   "repartition/repartition.js", "challenges/challenges.js",
//   "regularite/regularite.js", "objectif/objectif-precedente.js",
//   "challenges/weekend.js", "challenges/palier.js",
//   "challenges/maximum.js", "regularite/mois.js", "regularite/charge.js"
// Aucun téléchargement si une copie existe : lance le script « Mise à jour » après un commit.
// Hors ligne, la dernière version téléchargée est utilisée.
// ============================================================

const SCRIPT = "objectif/objectif.js";
const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";

try {
  const local = FileManager.local();
  const cache = local.joinPath(local.libraryDirectory(), "loader-" + SCRIPT.replace(/\//g, "_"));
  let code;
  if (local.fileExists(cache)) {
    code = local.readString(cache);
  }
  if (code === undefined) try {
    const request = new Request(RAW_BASE + SCRIPT + "?t=" + Date.now());
    code = await request.loadString();
    if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode);
    local.writeString(cache, code);
  } catch (error) {
    if (!local.fileExists(cache)) throw error;
    code = local.readString(cache);
  }
  const AsyncFunction = (async () => {}).constructor;
  await new AsyncFunction(code)();
} catch (error) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#0B0813");
  w.addText("ERREUR CHARGEUR " + SCRIPT).textColor = new Color("#FF007F");
  const msg = w.addText(String(error.message || error));
  msg.textColor = new Color("#FFFFFF");
  msg.font = Font.systemFont(10);
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}
