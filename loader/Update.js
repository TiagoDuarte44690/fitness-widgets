// ============================================================
// MISE À JOUR - à coller dans Scriptable (nom conseillé : Update).
// Télécharge tous les .js et .json du dépôt dans le cache local.
// Les widgets ne téléchargent plus rien : lance ce script après un commit.
// ============================================================

const REPO = "TiagoDuarte44690/fitness-widgets";
const RAW_BASE = "https://raw.githubusercontent.com/" + REPO + "/main/";

try {
  const local = FileManager.local();
  const dir = local.libraryDirectory();
  const tree = await new Request("https://api.github.com/repos/" + REPO + "/git/trees/main?recursive=1").loadJSON();
  if (!Array.isArray(tree.tree)) throw new Error(tree.message || "Liste des fichiers indisponible");
  const paths = tree.tree.map(item => item.path).filter(path => /\.(js|json)$/.test(path));

  let done = 0;
  await Promise.all(paths.map(async path => {
    const request = new Request(RAW_BASE + path + "?t=" + Date.now());
    const text = await request.loadString();
    if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
    const name = path.replace(/\//g, "_");
    local.writeString(local.joinPath(dir, "repo-" + name), text);
    local.writeString(local.joinPath(dir, "loader-" + name), text);
    done++;
  }));

  const n = new Notification();
  n.title = "Widgets à jour";
  n.body = done + " fichiers mis à jour";
  await n.schedule();
  console.log(done + " fichiers mis à jour");
} catch (error) {
  const n = new Notification();
  n.title = "Échec de la mise à jour";
  n.body = String(error.message || error);
  await n.schedule();
  throw error;
}
Script.complete();
