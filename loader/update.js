// Variables used by Scriptable.
// icon-color: green; icon-glyph: cloud-download-alt;

// ============================================================
// UPDATE - à coller dans Scriptable (nom conseillé : Update).
// - Lancé normalement (app, Automation, Raccourcis) : télécharge tous les .js et .json
//   du dépôt au dernier commit et remplace le cache local des autres scripts.
// - Utilisé comme widget : affiche le commit installé et indique s'il est à jour.
//   Format petit (carré) ; le toucher ne fait rien.
// Les widgets ne téléchargent plus rien : ce script est la seule mise à jour.
// ============================================================

const REPO = "TiagoDuarte44690/fitness-widgets";
const VERSION_FILE = "repo-version.json";

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9F1C"),
  pink: new Color("#FF2E93")
};

function api(path) {
  const request = new Request("https://api.github.com/repos/" + REPO + path);
  request.timeoutInterval = 15;
  return request.loadJSON();
}

async function update() {
  const local = FileManager.local();
  const dir = local.libraryDirectory();
  // Fichiers lus à l'adresse du commit (immuable) : jamais de version périmée par le cache de GitHub
  const head = await api("/commits/main");
  if (!head.sha) throw new Error(head.message || "Dernier commit indisponible");
  const tree = await api("/git/trees/" + head.sha + "?recursive=1");
  if (!Array.isArray(tree.tree)) throw new Error(tree.message || "Liste des fichiers indisponible");
  const paths = tree.tree.map(item => item.path).filter(path => /\.(js|json)$/.test(path));

  const files = await Promise.all(paths.map(async path => {
    const request = new Request("https://raw.githubusercontent.com/" + REPO + "/" + head.sha + "/" + path);
    const text = await request.loadString();
    if (request.response.statusCode !== 200) throw new Error("HTTP " + request.response.statusCode + " : " + path);
    return { name: path.replace(/\//g, "_"), text };
  }));
  // Écriture seulement quand tout est téléchargé : pas de cache à moitié mis à jour
  for (const { name, text } of files) {
    local.writeString(local.joinPath(dir, "repo-" + name), text);
    local.writeString(local.joinPath(dir, "loader-" + name), text);
  }
  local.writeString(local.joinPath(dir, VERSION_FILE), JSON.stringify({
    sha: head.sha,
    date: head.commit.committer.date,
    message: head.commit.message.split("\n")[0],
    updated: Date.now(),
    files: files.length
  }));
  return files.length;
}

function formatDate(date) {
  const f = new DateFormatter();
  f.locale = "fr_FR";
  f.dateFormat = "d MMM · HH:mm";
  return f.string(new Date(date));
}

function readInstalled() {
  const local = FileManager.local();
  const file = local.joinPath(local.libraryDirectory(), VERSION_FILE);
  return local.fileExists(file) ? JSON.parse(local.readString(file)) : null;
}

async function readLatestSha() {
  try {
    const head = await api("/commits/main");
    return head.sha || null;
  } catch (error) {
    return null;
  }
}

function addText(parent, value, font, color) {
  const t = parent.addText(String(value));
  t.font = font;
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

async function buildWidget() {
  const installed = readInstalled();
  const latest = await readLatestSha();

  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(10, 10, 10, 10);
  // Conteneur qui reçoit tout le contenu : le toucher ne fait rien (l'automatisation se charge de la mise à jour)
  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });
  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 12;
  panel.setPadding(10, 10, 10, 10);

  let status, color;
  if (!installed) {
    status = "AUCUNE VERSION"; color = C.pink;
  } else if (!latest) {
    status = "NON VÉRIFIÉ"; color = C.muted;
  } else if (latest === installed.sha) {
    status = "✓ À JOUR"; color = C.green;
  } else {
    status = "RETARD · " + latest.slice(0, 7); color = C.orange;
  }

  addText(panel, "VERSION", Font.blackSystemFont(10), C.muted);
  panel.addSpacer(2);
  addText(panel, installed ? installed.sha.slice(0, 7) : "–", Font.heavySystemFont(20), color);
  panel.addSpacer(1);
  addText(panel, status, Font.boldSystemFont(9.5), color);
  if (installed) {
    panel.addSpacer(5);
    const message = addText(panel, installed.message, Font.semiboldSystemFont(9.5), C.white);
    message.lineLimit = 2;
    panel.addSpacer();
    addText(panel, "Commit " + formatDate(installed.date), Font.semiboldSystemFont(8.5), C.muted);
    addText(panel, "Reçu " + formatDate(installed.updated), Font.semiboldSystemFont(8.5), C.muted);
  }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  return w;
}

async function main() {
  if (config.runsInWidget) {
    Script.setWidget(await buildWidget());
    Script.complete();
    return;
  }
  const n = new Notification();
  try {
    const count = await update();
    const installed = readInstalled();
    n.title = "Widgets à jour · " + installed.sha.slice(0, 7);
    n.body = installed.message + " (" + count + " fichiers)";
  } catch (error) {
    n.title = "Échec de la mise à jour";
    n.body = String(error.message || error);
  }
  await n.schedule();
  Script.complete();
}

await main();
