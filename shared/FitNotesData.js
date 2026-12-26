// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: database;

// Module charge depuis le gist par les widgets (importRemote) : rien a copier dans Scriptable.
// Export attendu : Data.xlsx (ou FitNotes-*) dans le dossier du signet FitNotesFolder.
// Secours : un export partage vers le script Importer FitNotes.
// XLSX : iOS 16.4+ (decompression native), sans dependance.
// Seule la feuille des entrainements est lue ; les calculs restent aux widgets.
// Le cache JSON local est partage et renouvele quand l'export change.

const CACHE_VERSION = 1;

function parseCSV(content) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  const text = content.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((ch === "\r" || ch === "\n") && !quoted) {
      row.push(value);
      if (row.some(cell => cell.trim() !== "")) rows.push(row);
      row = [];
      value = "";
      if (ch === "\r" && text[i + 1] === "\n") i++;
    } else {
      value += ch;
    }
  }
  if (quoted) throw new Error("CSV FitNotes invalide : guillemets non fermes.");
  row.push(value);
  if (row.some(cell => cell.trim() !== "")) rows.push(row);
  return rows;
}

// Cette fonction s'execute dans le WebView uniquement lors d'un nouvel XLSX.
async function parseWorkbook(base64, sheetName = "Entraînements") {
  const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557)) {
    if (view.getUint32(end, true) === 0x06054b50 &&
        end + 22 + view.getUint16(end + 20, true) === bytes.length) break;
    end--;
  }
  if (end < Math.max(0, bytes.length - 65557)) {
    throw new Error("Fichier XLSX invalide : archive ZIP introuvable.");
  }
  const decoder = new TextDecoder("utf-8");
  const entries = new Map();
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("Repertoire ZIP XLSX invalide.");
    }
    const nameLength = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.set(name, {
      flags: view.getUint16(offset + 8, true),
      method: view.getUint16(offset + 10, true),
      size: view.getUint32(offset + 20, true),
      length: view.getUint32(offset + 24, true),
      start: view.getUint32(offset + 42, true)
    });
    offset += 46 + nameLength + view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }

  async function xml(path) {
    const entry = entries.get(path);
    if (!entry) throw new Error("Element XLSX manquant : " + path);
    if (entry.flags & 1) throw new Error("Les fichiers Excel chiffres ne sont pas pris en charge.");
    const start = entry.start;
    if (view.getUint32(start, true) !== 0x04034b50) {
      throw new Error("Entree ZIP XLSX invalide : " + path);
    }
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    let data = bytes.subarray(from, from + entry.size);
    if (entry.method === 8) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error("Lecture Excel : iOS 16.4 ou plus recent est necessaire.");
      }
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (entry.method !== 0) {
      throw new Error("Compression XLSX non prise en charge : " + entry.method);
    }
    if (data.length !== entry.length) throw new Error("Donnees XLSX tronquees : " + path);
    const doc = new DOMParser().parseFromString(decoder.decode(data), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) {
      throw new Error("XML XLSX invalide : " + path);
    }
    return doc;
  }

  function elements(node, name) {
    return Array.from(node.getElementsByTagNameNS("*", name));
  }
  function text(node, name) {
    return elements(node, name).map(part => part.textContent).join("");
  }
  function resolvePath(target) {
    const parts = (target.startsWith("/") ? target.slice(1) : "xl/" + target).split("/");
    const resolved = [];
    for (const part of parts) {
      if (part === "..") resolved.pop();
      else if (part && part !== ".") resolved.push(part);
    }
    return resolved.join("/");
  }

  const workbook = await xml("xl/workbook.xml");
  const relationships = await xml("xl/_rels/workbook.xml.rels");
  const wantedSheet = String(sheetName || "Entraînements").toLocaleLowerCase("fr").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
  const sheet = elements(workbook, "sheet").find(item =>
    item.getAttribute("name").toLocaleLowerCase("fr").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "") === wantedSheet
  );
  if (!sheet) throw new Error("Feuille " + sheetName + " introuvable dans le classeur FitNotes.");
  const id = sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const relations = elements(relationships, "Relationship");
  const relation = relations.find(item => item.getAttribute("Id") === id);
  if (!relation || relation.getAttribute("TargetMode") === "External") {
    throw new Error("Lien vers la feuille Entrainements invalide.");
  }
  const sharedRelation = relations.find(item => /\/sharedStrings$/.test(item.getAttribute("Type")));
  const shared = sharedRelation
    ? elements(await xml(resolvePath(sharedRelation.getAttribute("Target"))), "si").map(item => text(item, "t"))
    : [];
  const document = await xml(resolvePath(relation.getAttribute("Target")));
  const table = elements(document, "row").map(row => {
    const cells = [];
    for (const cell of elements(row, "c")) {
      const reference = cell.getAttribute("r");
      const match = /^([A-Z]+)\d+$/.exec(reference);
      if (!match) throw new Error("Reference de cellule XLSX invalide : " + reference);
      let column = 0;
      for (const letter of match[1]) column = column * 26 + letter.charCodeAt(0) - 64;
      const type = cell.getAttribute("t");
      let value = text(cell, "v");
      if (type === "inlineStr") value = text(cell, "t");
      else if (type === "s") {
        if (!/^\d+$/.test(value) || shared[Number(value)] === undefined) {
          throw new Error("Texte partage XLSX introuvable : " + reference);
        }
        value = shared[Number(value)];
      } else if (type === "e") {
        throw new Error("Erreur Excel dans la cellule " + reference + " : " + value);
      }
      cells[column - 1] = value;
    }
    return cells;
  }).filter(row => row.some(value => value !== ""));

  const properties = elements(workbook, "workbookPr")[0];
  const date1904 = properties && ["1", "true"].includes(properties.getAttribute("date1904"));
  const headers = table[0] || [];
  const dateColumn = headers.indexOf("Date");
  const timeColumn = headers.indexOf("Time");
  for (const row of table.slice(1)) {
    const date = row[dateColumn];
    if (date !== undefined && date !== "" && Number.isFinite(Number(date))) {
      const serial = Number(date);
      // Excel conserve un faux 29/02/1900 ; les dates modernes utilisent cette base.
      const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      row[dateColumn] = new Date(epoch + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
    }
    const time = row[timeColumn];
    if (time !== undefined && time !== "" && Number.isFinite(Number(time))) {
      const seconds = Math.round(Number(time) * 86400);
      if (seconds < 0) throw new Error("Duree Excel negative.");
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor(seconds / 60) % 60;
      row[timeColumn] = (hours ? hours + ":" : "") +
        String(minutes).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
    }
  }
  return table;
}

function normalizeTable(table) {
  if (!table.length) throw new Error("Export FitNotes vide.");
  const sourceHeaders = table[0].map(value => String(value == null ? "" : value).trim());
  const headers = [
    "Date", "Exercise", "Category", "Weight (kg)", "Weight (lbs)",
    "Reps", "Distance", "Distance Unit", "Time", "Notes", "Kind"
  ];
  for (const name of ["Date", "Exercise", "Category", "Weight (kg)", "Reps"]) {
    if (!sourceHeaders.includes(name)) throw new Error("Colonne FitNotes manquante : " + name);
  }
  headers.push(...sourceHeaders.filter(name => !headers.includes(name)));
  const indices = headers.map(name => sourceHeaders.indexOf(name));
  const rows = table.slice(1).map((source, index) => {
    const row = indices.map(column => source[column] == null ? "" : source[column]);
    row[0] = row[0].trim();
    row[1] = row[1].trim();
    row[2] = row[2].trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row[0]) ||
        !Number.isFinite(Date.parse(row[0])) || !row[1]) {
      throw new Error("Date ou exercice FitNotes invalide, ligne " + (index + 2));
    }
    return row;
  });
  // L'Excel exporte les jours du plus recent au plus ancien, contrairement au CSV.
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return { headers, rows };
}

function cachePath(local) {
  return local.joinPath(local.libraryDirectory(), "FitNotesData-cache.json");
}

async function convert(fileName, file) {
  let table;
  if (/\.xlsx$/i.test(fileName)) {
    const web = new WebView();
    await web.loadHTML("<html><head><meta charset=\"utf-8\"></head><body></body></html>");
    const result = await web.evaluateJavaScript(
      "(" + parseWorkbook.toString() + ")(" + JSON.stringify(file.toBase64String()) + ")" +
      ".then(table => completion({table}), error => completion({error: String(error.message || error)})); null;",
      true
    );
    if (result.error) throw new Error("Lecture Excel FitNotes : " + result.error);
    table = result.table;
  } else {
    table = parseCSV(file.toRawString());
  }
  return normalizeTable(table);
}

async function load(bookmarkName = "Data") {
  const local = FileManager.local();
  const cacheFile = cachePath(local);
  const source = FileManager.iCloud();
  const importedExport = () => {
    if (!local.fileExists(cacheFile)) return null;
    const imported = JSON.parse(local.readString(cacheFile));
    return imported.imported && imported.version === CACHE_VERSION &&
      Array.isArray(imported.rows) && Array.isArray(imported.headers)
      ? { fileName: imported.fileName, headers: imported.headers, rows: imported.rows } : null;
  };
  if (!source.bookmarkExists(bookmarkName)) {
    const imported = importedExport();
    if (imported) return imported;
    throw new Error("Signet introuvable : " + bookmarkName + " (ou partage un export vers Importer FitNotes).");
  }
  const folder = source.bookmarkedPath(bookmarkName);
  // Un fichier iCloud non telecharge apparait sous la forme .nom.icloud
  const names = source.listContents(folder).map(name => name.replace(/^\.(.*)\.icloud$/, "$1"));
  // Export a nom fixe (Data.xlsx) prioritaire, sinon le plus recent FitNotes-*.
  const fixed = names.find(name => /^data\.xlsx$/i.test(name));
  const files = fixed ? [fixed] : names.filter(name =>
    (/\.csv$/i.test(name) || /^fitnotes-.*\.xlsx$/i.test(name)) &&
    !name.toLowerCase().includes("body")
  ).sort((a, b) => {
    const aStem = a.replace(/\.(xlsx|csv)$/i, "");
    const bStem = b.replace(/\.(xlsx|csv)$/i, "");
    return bStem.localeCompare(aStem) || Number(/\.xlsx$/i.test(b)) - Number(/\.xlsx$/i.test(a));
  });
  if (!files.length) {
    const imported = importedExport();
    if (imported) return imported;
    throw new Error("Aucun export FitNotes XLSX ou CSV trouve.");
  }
  const fileName = files[0];
  const path = source.joinPath(folder, fileName);
  // Un fichier non telecharge n'a pas encore de metadonnees fiables : le telecharger d'abord.
  if (!source.isFileDownloaded(path)) await source.downloadFileFromiCloud(path);
  function signature() {
    return JSON.stringify([CACHE_VERSION, path, source.modificationDate(path).getTime(), source.fileSize(path)]);
  }
  let key = signature();
  if (local.fileExists(cacheFile)) {
    const cached = JSON.parse(local.readString(cacheFile));
    if (cached.key === key && Array.isArray(cached.rows) && Array.isArray(cached.headers)) {
      return { fileName, headers: cached.headers, rows: cached.rows };
    }
  }
  const data = await convert(fileName, source.read(path));
  local.writeString(cacheFile, JSON.stringify({ key, headers: data.headers, rows: data.rows }));
  return { fileName, headers: data.headers, rows: data.rows };
}

// Import local : un export partage vers Scriptable remplace le cache, sans dossier ni signet.
async function importFile(path) {
  const local = FileManager.local();
  const fileName = path.split("/").pop();
  if (!/\.(xlsx|csv)$/i.test(fileName)) {
    throw new Error("Export FitNotes attendu (.xlsx ou .csv) : " + fileName);
  }
  const data = await convert(fileName, local.read(path));
  local.writeString(cachePath(local), JSON.stringify({
    version: CACHE_VERSION, imported: true, fileName, headers: data.headers, rows: data.rows
  }));
  return { fileName, headers: data.headers, rows: data.rows };
}

// Supprime l'import local pour repasser sur le dossier du signet.
function clearImport() {
  const local = FileManager.local();
  if (local.fileExists(cachePath(local))) local.remove(cachePath(local));
}

const FitNotesDataAPI = { load, importFile, clearImport, parseCSV, parseWorkbook, normalizeTable };
if (typeof module !== "undefined" && module.exports) module.exports = FitNotesDataAPI;
if (typeof window !== "undefined") window.FitNotesData = FitNotesDataAPI;
