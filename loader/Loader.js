// Variables used by Scriptable.
// icon-color: pink; icon-glyph: rocket;

// ============================================================
// LOADER UNIQUE - 3 modes selon le texte reçu
//
//  1. WIDGET  : paramètre du widget = nom défini dans loader/widgets.json
//               (ex. "haut", "volume"), ou un chemin (ex. "volume/volume.js").
//  2. PULL    : texte "pull code" -> récupère tout le code du dépôt dans le cache
//               du téléphone, sans afficher de widget. Notification à la fin.
//  3. REFRESH : texte "refresh widgets" -> exécute les widgets listés dans
//               widgets.json > refresh (ou tous si absent), un par un, sans affichage.
//
//  Modes utilitaires : "log" (affiche le journal), "clear log" (le vide).
//
// Texte d'entrée : args.shortcutParameter (Raccourcis / Automation),
//                  args.plainTexts, ou args.widgetParameter (widget écran d'accueil).
// Sans texte dans l'app : un menu permet de choisir le mode ou le widget.
//
// DEBUG : journal écrit dans loader-debug.log (mode "log") + notification de
// démarrage quand le script est lancé depuis un raccourci / une automatisation.
// ============================================================

const DEBUG = true;

const REPO = "TiagoDuarte44690/fitness-widgets";
const BRANCH = "main";
const RAW_BASE = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/";
const LIST = "loader/widgets.json";
const UPDATE_SCRIPT = "loader/update.js";

const local = FileManager.local();
const dir = local.libraryDirectory();
const listCache = local.joinPath(dir, "repo-loader_widgets.json");
const LOG_FILE = local.joinPath(dir, "loader-debug.log");
const AsyncFunction = (async () => {}).constructor;

// ============================================================
// JOURNAL
// ============================================================
function trace(line) {
  const stamp = new Date().toISOString().slice(11, 19);
  console.log(line);
  try {
    const old = local.fileExists(LOG_FILE) ? local.readString(LOG_FILE) : "";
    const lines = (old + stamp + " " + line + "\n").split("\n").filter(Boolean);
    local.writeString(LOG_FILE, lines.slice(-80).join("\n") + "\n");
  } catch (e) {
    console.warn("Journal indisponible : " + e);
  }
}

function readLog(maxLines) {
  if (!local.fileExists(LOG_FILE)) return "(journal vide)";
  const lines = local.readString(LOG_FILE).split("\n").filter(Boolean);
  return lines.slice(-maxLines).join("\n");
}

async function notify(title, body) {
  trace("NOTIF : " + title + (body ? " | " + body.replace(/\n/g, " / ") : ""));
  const n = new Notification();
  n.title = title;
  n.body = body || "";
  await n.schedule();
}

// ============================================================
// RÉSEAU ET CACHE
// ============================================================
async function get(url, json) {
  const request = new Request(url);
  request.timeoutInterval = 20;
  const result = json ? await request.loadJSON() : await request.loadString();
  const status = request.response && request.response.statusCode;
  if (status !== 200) {
    throw new Error("HTTP " + status + " : " + url.split("/").slice(-2).join("/"));
  }
  return result;
}

const download = path => get(RAW_BASE + path + "?t=" + Date.now(), false);

// refresh = true : retéléchargée ; sinon cache d'abord. Hors ligne : dernière copie valide.
async function loadList(refresh) {
  if (!refresh && local.fileExists(listCache)) {
    trace("liste : cache");
    return JSON.parse(local.readString(listCache));
  }
  try {
    const text = await download(LIST);
    const json = JSON.parse(text);
    local.writeString(listCache, text);
    trace("liste : téléchargée (" + Object.keys(json.widgets || {}).length + " widgets)");
    return json;
  } catch (error) {
    trace("liste : échec téléchargement (" + (error.message || error) + ")");
    if (local.fileExists(listCache)) {
      trace("liste : repli sur le cache");
      return JSON.parse(local.readString(listCache));
    }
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
  if (local.fileExists(cache)) {
    trace("script " + script + " : cache");
    return local.readString(cache);
  }
  trace("script " + script + " : absent du cache, téléchargement");
  const code = await download(script);
  local.writeString(cache, code);
  return code;
}

// ============================================================
// MODE 2 : PULL CODE (équivalent d'un git pull dans le cache du téléphone)
// ============================================================
async function pullCode() {
  trace("PULL : lecture du dernier commit");
  const head = await get("https://api.github.com/repos/" + REPO + "/commits/" + BRANCH, true);
  if (!head.sha) throw new Error(head.message || "Dernier commit indisponible");
  trace("PULL : commit " + head.sha.slice(0, 7));

  const tree = await get("https://api.github.com/repos/" + REPO + "/git/trees/" + head.sha + "?recursive=1", true);
  if (!Array.isArray(tree.tree)) throw new Error(tree.message || "Liste des fichiers indisponible");
  const paths = tree.tree.map(i => i.path).filter(p => /\.(js|json)$/.test(p));
  trace("PULL : " + paths.length + " fichiers à télécharger");

  // Fichiers lus à l'adresse du commit : jamais de version périmée par le cache de GitHub
  const files = await Promise.all(paths.map(async path => ({
    name: path.replace(/\//g, "_"),
    text: await get("https://raw.githubusercontent.com/" + REPO + "/" + head.sha + "/" + path, false)
  })));
  trace("PULL : téléchargement terminé, écriture du cache");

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
// - config.runsInWidget = true : il construit son widget et appelle Script.setWidget
//   (neutralisé) au lieu d'essayer de l'afficher à l'écran, ce qui échoue en arrière-plan ;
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
  trace("REFRESH : " + scripts.length + " scripts : " + scripts.join(", "));
  const problems = [];
  // Un par un : l'iPhone limite la mémoire et le temps d'exécution
  for (const script of scripts) {
    const start = Date.now();
    try {
      trace("REFRESH : lancement " + script);
      await runHeadless(script, problems);
      trace("REFRESH : terminé " + script + " (" + Math.round((Date.now() - start) / 100) / 10 + " s)");
    } catch (error) {
      trace("REFRESH : ERREUR " + script + " : " + (error.message || error));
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
  trace("WIDGET : demande « " + name + " »");
  let list = await loadList(!config.runsInWidget);
  let script = resolve(name, list);
  if (!script) { // nom inconnu : la liste en cache est peut-être ancienne
    trace("WIDGET : nom inconnu dans la liste en cache, rechargement");
    list = await loadList(true);
    script = resolve(name, list);
  }
  if (!script) {
    throw new Error("Paramètre inconnu : « " + name + " ». Valeurs : " + Object.keys(list.widgets).join(", "));
  }
  trace("WIDGET : « " + name + " » -> " + script);
  await new AsyncFunction(await scriptCode(script))();
  trace("WIDGET : « " + name + " » terminé");
}

// ============================================================
// ENTRÉE
// ============================================================
// Cherche le texte dans : paramètre de raccourci, paramètre de widget, textes d'entrée
function readInput() {
  const candidates = [args.shortcutParameter, args.widgetParameter, ...(args.plainTexts || [])];
  for (const c of candidates) {
    if (c === undefined || c === null) continue;
    const text = typeof c === "string" ? c : JSON.stringify(c);
    const clean = text.trim().replace(/^"+|"+$/g, "").trim();
    if (clean) return clean;
  }
  return "";
}

async function askName() {
  const list = await loadList(true);
  const names = ["pull code", "refresh widgets", "log", "clear log", ...Object.keys(list.widgets)];
  const menu = new Alert();
  menu.title = "Quel mode / widget ?";
  names.forEach(n => menu.addAction(n));
  menu.addCancelAction("Annuler");
  const i = await menu.presentSheet();
  return i < 0 ? null : names[i];
}

async function main() {
  const background = !config.runsInWidget && !config.runsInApp; // raccourci / automatisation
  trace("========== DÉMARRAGE ==========");
  trace("contexte : runsInWidget=" + config.runsInWidget + " runsInApp=" + config.runsInApp +
    " runsWithSiri=" + config.runsWithSiri + " runsInActionExtension=" + config.runsInActionExtension);
  trace("args : shortcutParameter=" + JSON.stringify(args.shortcutParameter) +
    " widgetParameter=" + JSON.stringify(args.widgetParameter) +
    " plainTexts=" + JSON.stringify(args.plainTexts));

  let input = readInput();
  trace("entrée retenue : " + JSON.stringify(input));

  if (DEBUG && background) {
    await notify("Loader démarré", "entrée = « " + input + " »\nrunsInApp=" + config.runsInApp);
  }

  if (!input && config.runsInWidget) {
    input = (await loadList(false)).default;
    trace("widget sans paramètre : défaut = « " + input + " »");
  }

  if (!input) {
    if (!config.runsInApp) {
      // Pas d'app ouverte : impossible d'afficher un menu, on le dit en notification
      await notify("Loader : aucune entrée reçue",
        "Renseigne le texte (pull code / refresh widgets) dans l'action Run Script.");
      Script.complete();
      return;
    }
    input = await askName();
    trace("menu : choix = " + JSON.stringify(input));
  }
  if (!input) { Script.complete(); return; }

  const mode = input.toLowerCase();

  // ----- Modes utilitaires -----
  if (mode === "log") {
    if (config.runsInApp) {
      const a = new Alert();
      a.title = "Journal du Loader";
      a.message = readLog(25);
      await a.present();
    } else {
      await notify("Journal du Loader", readLog(6));
    }
    Script.complete();
    return;
  }
  if (mode === "clear log") {
    if (local.fileExists(LOG_FILE)) local.remove(LOG_FILE);
    trace("journal vidé");
    Script.complete();
    return;
  }

  // ----- Modes pull / refresh : aucune interface -----
  if (mode === "pull code" || mode === "refresh widgets") {
    try {
      const r = mode === "pull code" ? await pullCode() : await refreshWidgets();
      trace("OK « " + mode + " » : " + r.title);
      await notify(r.title, r.body);
    } catch (error) {
      trace("ÉCHEC « " + mode + " » : " + (error.message || error));
      await notify("Échec : " + mode, String(error.message || error));
    }
    Script.complete();
    return;
  }

  // ----- Mode widget -----
  if (background) {
    // Un widget a besoin d'un écran : en arrière-plan on ne peut que le signaler
    await notify("Loader : « " + input + " » ignoré",
      "Un widget ne peut pas s'afficher depuis un raccourci. Utilise « pull code » ou « refresh widgets ».");
    Script.complete();
    return;
  }
  await showWidget(input);
}


// ============================================================
// POINT D'ENTRÉE : jamais d'interface en arrière-plan
// ============================================================
try {
  await main();
} catch (error) {
  const message = String((error && error.message) || error);
  trace("ERREUR FATALE : " + message);
  if (config.runsInWidget || config.runsInApp) {
    const w = new ListWidget();
    w.backgroundColor = new Color("#0B0813");
    w.addText("ERREUR CHARGEUR").textColor = new Color("#FF007F");
    const msg = w.addText(message);
    msg.textColor = new Color("#FFFFFF");
    msg.font = Font.systemFont(10);
    if (config.runsInWidget) Script.setWidget(w);
    else await w.presentMedium();
  } else {
    // Raccourci / automatisation : une notification, pas d'affichage
    await notify("Loader : erreur", message);
  }
  Script.complete();
}