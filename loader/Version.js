// Variables used by Scriptable.
// icon-color: green; icon-glyph: code-branch;

// ============================================================
// VERSION INSTALLÉE : dernier commit récupéré par le script « Update »,
// comparé au dernier commit du dépôt pour voir si les widgets sont à jour.
// Chargeur : SCRIPT = "loader/Version.js"
// ============================================================

const REPO = "TiagoDuarte44690/fitness-widgets";

const C = {
  bg: new Color("#0B0813"),
  card: new Color("#161124"),
  white: new Color("#FFFFFF"),
  muted: new Color("#988FB2"),
  green: new Color("#2EE59D"),
  orange: new Color("#FF9F1C"),
  pink: new Color("#FF2E93")
};

function formatDate(iso) {
  const f = new DateFormatter();
  f.locale = "fr_FR";
  f.dateFormat = "d MMM · HH:mm";
  return f.string(new Date(iso));
}

function readInstalled() {
  const local = FileManager.local();
  const file = local.joinPath(local.libraryDirectory(), "repo-version.json");
  return local.fileExists(file) ? JSON.parse(local.readString(file)) : null;
}

async function readLatest() {
  try {
    const request = new Request("https://api.github.com/repos/" + REPO + "/commits/main");
    request.timeoutInterval = 8;
    const head = await request.loadJSON();
    return head.sha ? head.sha : null;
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

async function main() {
  if (config.runsInApp) App.close();
  const installed = readInstalled();
  const latest = await readLatest();

  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);
  const body = w.addStack();
  body.layoutVertically();
  body.setAction("", { id: "noop" });
  const panel = body.addStack();
  panel.layoutVertically();
  panel.backgroundColor = C.card;
  panel.cornerRadius = 12;
  panel.setPadding(12, 12, 12, 12);

  let status, color;
  if (!installed) {
    status = "AUCUNE VERSION · LANCE UPDATE"; color = C.pink;
  } else if (!latest) {
    status = "HORS LIGNE · NON VÉRIFIÉ"; color = C.muted;
  } else if (latest === installed.sha) {
    status = "✓ À JOUR"; color = C.green;
  } else {
    status = "NOUVEAU COMMIT " + latest.slice(0, 7) + " · LANCE UPDATE"; color = C.orange;
  }

  const head = panel.addStack();
  head.centerAlignContent();
  addText(head, "VERSION", Font.blackSystemFont(13), C.white);
  head.addSpacer();
  if (installed) addText(head, installed.sha.slice(0, 7), Font.boldSystemFont(13), color);
  panel.addSpacer(5);
  addText(panel, status, Font.boldSystemFont(10), color);
  if (installed) {
    panel.addSpacer(5);
    addText(panel, installed.message, Font.semiboldSystemFont(10), C.white);
    panel.addSpacer(2);
    addText(panel, "Commit du " + formatDate(installed.date), Font.semiboldSystemFont(9), C.muted);
    addText(panel, "Récupéré le " + formatDate(new Date(installed.updated).toISOString()), Font.semiboldSystemFont(9), C.muted);
  }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}

await main();
