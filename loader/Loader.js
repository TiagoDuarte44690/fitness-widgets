// Variables used by Scriptable.
// icon-color: pink; icon-glyph: rocket;

// ============================================================
// LOADER UNIQUE - 3 modes selon le texte reçu
//
//  1. WIDGET   : paramètre du widget = nom défini dans loader/widgets.json
//                (ex. "haut", "volume"), ou un chemin (ex. "volume/volume.js").
//  2. PULL     : texte "pull code" -> récupère tout le code du dépôt dans le cache
//                du téléphone, sans afficher de widget. Notification à la fin.
//  3. REFRESH  : texte "refresh widgets" -> exécute les widgets listés dans
//                widgets.json > refresh (ou tous si absent), un par un, sans affichage.
//
// Texte d'entrée : args.shortcutParameter (Raccourcis / Automation)
//                  ou args.widgetParameter (widget de l'écran d'accueil).
// Sans texte dans l'app : un menu permet de choisir le mode ou le widget.
// ============================================================

const REPO = "TiagoDuarte44690/fitness-widgets";
const BRANCH = "main";
const RAW_BASE = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/";
const LIST = "loader/widgets.json";
const UPDATE_SCRIPT = "loader/update.js";

const local = FileManager.local();
const dir = local.libraryDirectory();
const listCache = local.joinPath(dir, "repo-loader_widgets.json");
const AsyncFunction = (async () => {}).constructor;

// ---------- Réseau ----------
async function get(url, json) {
  const request = new Request(url);
  request.timeoutInterval = 20;
  const result = json ? await request.loadJSON() : await request.loadString();
  if (request.response.statusCode !== 200) {
    throw new Error("HTTP " + request.response.statusCode + " : " + url.split("/").slice(-2).join("/"));
  }
  return result;
}

const download = path => get(RAW_BASE + path + "?t=" + Date.now(), false);

// ---------- Liste des widgets ----------
// refresh = true : retéléchargée ; sinon cache d'abord. Hors ligne : dernière copie valide.
async function loadList(refresh) {
  if (!refresh && local.fileExists(listCache)) return JSON.parse(local.readString(listCache));
  try {
    const text = await download(LIST);
    const json = JSON.parse(text);
    local.writeString(listCache, text);
    return json;
  } catch (error) {
    if (local.fileExists(listCache)) return JSON.parse(local.readString(listCache));
    throw error;
  }
}

function resolve(name, list) {
  if (!name) return null;
  if (name.toLowerCase() === "update") return UPDATE_SCRIPT; // marche même si widgets.json est cassé
  return list.widgets[name.toLowerCase()] || (/\.js$/.test(name) ? name : null);
}

// Code d'un script : cache d'abord, téléchargement sinon
async function scriptCode(script) {
  const cache = local.joinPath(dir, "loader-" + script.replace(/\//g, "_"));
  if (local.fileExists(cache)) return local.readString(cache);
  const code = await download(script);
  local.writeString(cache, code);
  return code;
}

// ============================================================
// MODE 2 : PULL CODE (équivalent d'un git pull dans le cache du téléphone)
// ============================================================
async function pullCode() {
  const head = await get("https://api.github.com/repos/" + REPO + "/commits/" + BRANCH, true);
  if (!head.sha) throw new Error(head.message || "Dernier commit indisponible");
  const tree = await get("https://api.github.com/repos/" + REPO + "/git/trees/" + head.sha + "?recursive=1", true);
  if (!Array.isArray(tree.tree)) throw new Error(tree.message || "Liste des fichiers indisponible");
  const paths = tree.tree.map(i => i.path).filter(p => /\.(js|json)$/.test(p));

  // Fichiers lus à l'adresse du commit : jamais de version périmée par le cache de GitHub
  const files = await Promise.all(paths.map(async path => ({
    name: path.replace(/\//g, "_"),
    text: await get("https://raw.githubusercontent.com/" + REPO + "/" + head.sha + "/" + path, false)
  })));

  // Écriture seulement quand tout est téléchargé : pas de cache à moitié à jour
  for (const { name, text } of files) {
    local.writeString(local.joinPath(dir, "repo-" + name), text);
    local.writeString(local.joinPath(dir, "loader-" + name), text);
  }
  const message = head.commit.message.split("\n")[0];
  // Même fichier de version que Update.js : son widget d'état reste cohérent
  local.writeString(local.joinPath(dir, "repo-version.json"), JSON.stringify({
    sha: head.sha, date: head.commit.committer.date, message, updated: Date.now(), files: files.length
  }));
  return { title: "Widgets à jour · " + head.sha.slice(0, 7), body: message + " (" + files.length + " fichiers)" };
}

// ============================================================
// MODE 3 : REFRESH WIDGETS (exécution en arrière-plan, rien n'est affiché)
// ============================================================
// Le script du widget tourne avec ses propres globaux :
// - config.runsInWidget = true : il construit son widget et appelle Script.setWidget (neutralisé)
//   au lieu d'essayer de l'afficher à l'écran, ce qui échoue en arrière-plan ;
// - Script.complete() et App.close() sont neutralisés : un widget ne coupe pas la boucle.
async function runHeadless(script, problems) {
  const code = await scriptCode(script);
  const quietConfig = {
    runsInWidget: true, runsInApp: false, runsFromHomeScreen: false, runsWithSiri: false,
    runsInActionExtension: false, runsInAccessoryWidget: false, runsInNotification: false,
    widgetFamily: "medium"
  };
  const quietScript = { complete() {}, setWidget() {}, name: () => Script.name() };
  const quietApp = { close() {} };
  const quietConsole = {
    log: (...a) => console.log(...a),
    warn: (...a) => console.warn(...a),
    error: e => { console.error(e); problems.push(script + " : " + String((e && e.message) || e)); }
  };
  await new AsyncFunction("config", "Script", "App", "console", code)(quietConfig, quietScript, quietApp, quietConsole);
}

async function refreshWidgets() {
  const list = await loadList(true);
  const names = Array.isArray(list.refresh) ? list.refresh : Object.keys(list.widgets);
  const scripts = [...new Set(names.map(n => list.widgets[String(n).toLowerCase()]).filter(Boolean))]
    .filter(s => s !== UPDATE_SCRIPT);
  const problems = [];
  // Un par un : l'iPhone limite la mémoire et le temps d'exécution
  for (const script of scripts) {
    try {
      console.log("Lancement : " + script);
      await runHeadless(script, problems);
      console.log("Terminé : " + script);
    } catch (error) {
      console.error(script + " : " + error);
      problems.push(script + " : " + String(error.message || error));
    }
  }
  const failed = new Set(problems.map(p => p.split(" : ")[0])).size;
  return {
    title: (scripts.length - failed) + " / " + scripts.length + " widgets exécutés",
    body: problems.slice(0, 3).join("\n")
  };
}

// ============================================================
// MODE 1 : WIDGET
// ============================================================
async function showWidget(name) {
  let list = await loadList(!config.runsInWidget);
  let script = resolve(name, list);
  if (!script) { // nom inconnu : la liste en cache est peut-être ancienne
    list = await loadList(true);
    script = resolve(name, list);
  }
  if (!script) {
    throw new Error("Paramètre inconnu : « " + name + " ». Valeurs : " + Object.keys(list.widgets).join(", "));
  }
  await new AsyncFunction(await scriptCode(script))();
}

// ============================================================
// ENTRÉE
// ============================================================
async function notify(title, body) {
  const n = new Notification();
  n.title = title;
  n.body = body;
  await n.schedule();
}

async function askName() {
  const list = await loadList(true);
  const names = ["pull code", "refresh widgets", ...Object.keys(list.widgets)];
  const menu = new Alert();
  menu.title = "Quel mode / widget ?";
  names.forEach(n => menu.addAction(n));
  menu.addCancelAction("Annuler");
  const i = await menu.presentSheet();
  return i < 0 ? null : names[i];
}

async function main() {
  let input = String(args.shortcutParameter || args.widgetParameter || "").trim();
  if (!input && config.runsInWidget) input = (await loadList(false)).default;
  if (!input) input = await askName();
  if (!input) { Script.complete(); return; }

  const mode = input.toLowerCase();
  if (mode === "pull code" || mode === "refresh widgets") {
    try {
      const r = mode === "pull code" ? await pullCode() : await refreshWidgets();
      await notify(r.title, r.body);
    } catch (error) {
      await notify("Échec : " + mode, String(error.message || error));
    }
    Script.complete();
    return;
  }
  await showWidget(input);
}

try {
  await main();
} catch (error) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#0B0813");
  w.addText("ERREUR CHARGEUR").textColor = new Color("#FF007F");
  const msg = w.addText(String(error.message || error));
  msg.textColor = new Color("#FFFFFF");
  msg.font = Font.systemFont(10);
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}