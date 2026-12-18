// ============================================================
// FITNESS - SEMAINE PRÉCÉDENTE
// Même widget que « Objectif semaine », calculé sur la semaine écoulée (lundi -> dimanche).
// ============================================================

globalThis.OBJECTIF_PREVIOUS_WEEK = true;

const local = FileManager.local();
const cache = local.joinPath(local.libraryDirectory(), "repo-objectif_objectif.js.wrapper");
let code;
try {
  const request = new Request("https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/objectif/objectif.js?t=" + Date.now());
  code = await request.loadString();
  if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode);
  local.writeString(cache, code);
} catch (error) {
  if (!local.fileExists(cache)) throw error;
  code = local.readString(cache);
}
const AsyncFunction = (async () => {}).constructor;
await new AsyncFunction(code)();
