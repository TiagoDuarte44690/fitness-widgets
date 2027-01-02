// Implémentation navigateur de l'API Scriptable utilisée par les widgets du dépôt.
// Permet d'exécuter les scripts tels quels dans un WebView Android (ou un navigateur).
(function (global) {
  "use strict";

  // ---------- Types de base ----------
  class Point { constructor(x, y) { this.x = x; this.y = y; } }
  class Size { constructor(width, height) { this.width = width; this.height = height; } }
  class Rect {
    constructor(x, y, width, height) { this.x = x; this.y = y; this.width = width; this.height = height; }
  }

  class Color {
    constructor(hex, alpha = 1) {
      hex = String(hex).replace("#", "");
      if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
      this.red = parseInt(hex.slice(0, 2), 16);
      this.green = parseInt(hex.slice(2, 4), 16);
      this.blue = parseInt(hex.slice(4, 6), 16);
      this.alpha = alpha;
      this.hex = hex.slice(0, 6).toUpperCase();
    }
    css() { return "rgba(" + this.red + "," + this.green + "," + this.blue + "," + this.alpha + ")"; }
    static white() { return new Color("FFFFFF"); }
    static black() { return new Color("000000"); }
    static clear() { return new Color("000000", 0); }
    static gray() { return new Color("8E8E93"); }
    static lightGray() { return new Color("D1D1D6"); }
    static darkGray() { return new Color("48484A"); }
    static red() { return new Color("FF3B30"); }
    static green() { return new Color("34C759"); }
    static orange() { return new Color("FF9500"); }
    static yellow() { return new Color("FFCC00"); }
    static blue() { return new Color("007AFF"); }
    static purple() { return new Color("AF52DE"); }
  }

  class Font {
    constructor(name, size, weight) { this.name = name; this.size = size; this.weight = weight || 400; }
    css() { return this.weight + " " + this.size + "px -apple-system,Roboto,Arial,sans-serif"; }
    static systemFont(s) { return new Font("system", s, 400); }
    static mediumSystemFont(s) { return new Font("system", s, 500); }
    static semiboldSystemFont(s) { return new Font("system", s, 600); }
    static boldSystemFont(s) { return new Font("system", s, 700); }
    static heavySystemFont(s) { return new Font("system", s, 800); }
    static blackSystemFont(s) { return new Font("system", s, 900); }
    static lightSystemFont(s) { return new Font("system", s, 300); }
  }

  // ---------- Path et DrawContext ----------
  const f = n => Math.round(n * 1000) / 1000;
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Les chemins et dessins sont conservés en SVG (vectoriel) : ils restent nets à toute taille.
  class Path {
    constructor() { this.d = ""; }
    move(pt) { this.d += "M" + f(pt.x) + " " + f(pt.y); }
    addLine(pt) { this.d += "L" + f(pt.x) + " " + f(pt.y); }
    addLines(points) { points.forEach((pt, i) => (i === 0 ? this.move(pt) : this.addLine(pt))); }
    addRect(r) {
      this.d += "M" + f(r.x) + " " + f(r.y) + "h" + f(r.width) + "v" + f(r.height) + "h" + f(-r.width) + "Z";
    }
    addEllipse(r) {
      const rx = r.width / 2, ry = r.height / 2, cx = r.x + rx, cy = r.y + ry;
      this.d += "M" + f(cx - rx) + " " + f(cy) + "A" + f(rx) + " " + f(ry) + " 0 1 0 " + f(cx + rx) + " " + f(cy) +
        "A" + f(rx) + " " + f(ry) + " 0 1 0 " + f(cx - rx) + " " + f(cy) + "Z";
    }
    addRoundedRect(r, rw, rh) {
      const k = Math.min(rw, rh, r.width / 2, r.height / 2), x = r.x, y = r.y, w = r.width, h = r.height;
      this.d += "M" + f(x + k) + " " + f(y) + "H" + f(x + w - k) + "A" + f(k) + " " + f(k) + " 0 0 1 " + f(x + w) + " " + f(y + k) +
        "V" + f(y + h - k) + "A" + f(k) + " " + f(k) + " 0 0 1 " + f(x + w - k) + " " + f(y + h) +
        "H" + f(x + k) + "A" + f(k) + " " + f(k) + " 0 0 1 " + f(x) + " " + f(y + h - k) +
        "V" + f(y + k) + "A" + f(k) + " " + f(k) + " 0 0 1 " + f(x + k) + " " + f(y) + "Z";
    }
    closeSubpath() { this.d += "Z"; }
  }

  class ScriptableImage {
    constructor(svg, size) {
      this.svg = svg;
      this.size = size;
      this.url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    }
  }

  class DrawContext {
    constructor() {
      this.size = new Size(100, 100);
      this.opaque = true;
      this.respectScreenScale = false;
      this._align = "center";
      this._font = Font.systemFont(12);
      this._textColor = new Color("000000");
      this._fill = new Color("000000");
      this._stroke = new Color("000000");
      this._lw = 1;
      this._path = null;
      this._out = [];
    }
    setFillColor(c) { this._fill = c; }
    setStrokeColor(c) { this._stroke = c; }
    setLineWidth(w) { this._lw = w; }
    setFont(fo) { this._font = fo; }
    setTextColor(c) { this._textColor = c; }
    setTextAlignedLeft() { this._align = "left"; }
    setTextAlignedCenter() { this._align = "center"; }
    setTextAlignedRight() { this._align = "right"; }
    _fillAttr() { return ' fill="' + this._fill.css() + '"'; }
    _strokeAttr() {
      return ' fill="none" stroke="' + this._stroke.css() + '" stroke-width="' + f(this._lw) + '"';
    }
    _shape(r, extra, attrs) {
      const p = new Path(); extra(p);
      this._out.push('<path d="' + p.d + '"' + attrs + "/>");
    }
    fillRect(r) { this._shape(r, p => p.addRect(r), this._fillAttr()); }
    strokeRect(r) { this._shape(r, p => p.addRect(r), this._strokeAttr()); }
    fillEllipse(r) { this._shape(r, p => p.addEllipse(r), this._fillAttr()); }
    strokeEllipse(r) { this._shape(r, p => p.addEllipse(r), this._strokeAttr()); }
    addPath(path) { this._path = path; }
    fillPath() { if (this._path) this._out.push('<path d="' + this._path.d + '"' + this._fillAttr() + ' fill-rule="nonzero"/>'); }
    strokePath() { if (this._path) this._out.push('<path d="' + this._path.d + '"' + this._strokeAttr() + "/>"); }
    drawImageInRect(img, r) {
      this._out.push('<image href="' + img.url + '" x="' + f(r.x) + '" y="' + f(r.y) + '" width="' + f(r.width) +
        '" height="' + f(r.height) + '" preserveAspectRatio="none"/>');
    }
    drawText(text, pt) {
      this.drawTextInRect(text, new Rect(pt.x, pt.y, this.size.width - pt.x, this._font.size * 1.4));
    }
    drawTextInRect(text, r) {
      const anchor = this._align === "center" ? "middle" : this._align === "right" ? "end" : "start";
      const x = this._align === "center" ? r.x + r.width / 2 : this._align === "right" ? r.x + r.width : r.x;
      this._out.push('<text x="' + f(x) + '" y="' + f(r.y + r.height / 2) + '" text-anchor="' + anchor +
        '" dominant-baseline="central" style="font:' + this._font.css().replace(/"/g, "'") + '" fill="' +
        this._textColor.css() + '">' + esc(text) + "</text>");
    }
    getImage() {
      const w = Math.max(1, this.size.width), h = Math.max(1, this.size.height);
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + f(w) + '" height="' + f(h) + '" viewBox="0 0 ' +
        f(w) + " " + f(h) + '">' + this._out.join("") + "</svg>";
      return new ScriptableImage(svg, new Size(w, h));
    }
  }

  // ---------- Widget ----------
  class WidgetText {
    constructor(text) {
      this.text = text; this.font = Font.systemFont(12); this.textColor = Color.white();
      this.lineLimit = 0; this.align = "left"; this.minimumScaleFactor = 0;
    }
    leftAlignText() { this.align = "left"; }
    centerAlignText() { this.align = "center"; }
    rightAlignText() { this.align = "right"; }
    setAction() {}
  }
  class WidgetImage {
    constructor(image) { this.image = image; this.imageSize = null; this.align = "left"; }
    centerAlignImage() { this.align = "center"; }
    leftAlignImage() { this.align = "left"; }
    rightAlignImage() { this.align = "right"; }
  }
  class WidgetSpacer { constructor(length) { this.length = length; } }

  class WidgetStack {
    constructor() {
      this.children = []; this.vertical = false; this.spacing = 0; this.size = new Size(0, 0);
      this.pad = [0, 0, 0, 0]; this.cornerRadius = 0; this.borderWidth = 0; this.align = "flex-start";
    }
    layoutVertically() { this.vertical = true; }
    layoutHorizontally() { this.vertical = false; }
    topAlignContent() { this.align = "flex-start"; }
    centerAlignContent() { this.align = "center"; }
    bottomAlignContent() { this.align = "flex-end"; }
    setPadding(t, l, b, r) { this.pad = [t, l, b, r]; }
    setAction() {}
    addStack() { const s = new WidgetStack(); this.children.push(s); return s; }
    addText(t) { const x = new WidgetText(t); this.children.push(x); return x; }
    addImage(i) { const x = new WidgetImage(i); this.children.push(x); return x; }
    addSpacer(l) { const x = new WidgetSpacer(l); this.children.push(x); return x; }
  }

  class ListWidget extends WidgetStack {
    constructor() { super(); this.vertical = true; this.align = "flex-start"; this.pad = [14, 14, 14, 14]; }
    async presentSmall() { shim.presented = { widget: this, family: "small" }; }
    async presentMedium() { shim.presented = { widget: this, family: "medium" }; }
    async presentLarge() { shim.presented = { widget: this, family: "large" }; }
    async presentExtraLarge() { shim.presented = { widget: this, family: "large" }; }
  }

  // ---------- Rendu DOM ----------
  const SIZES = { small: [158, 158], medium: [338, 158], large: [338, 354] };

  function px(n) { return n + "px"; }

  function buildNode(node, parentVertical, topLevel) {
    let el;
    if (node instanceof WidgetSpacer) {
      el = document.createElement("div");
      if (node.length === undefined || node.length === null) {
        el.style.flex = "1 1 0";
      } else {
        el.style[parentVertical ? "height" : "width"] = px(node.length);
        el.style.flexShrink = "0";
      }
      return el;
    }
    if (node instanceof WidgetText) {
      el = document.createElement("div");
      el.textContent = node.text;
      el.style.font = node.font.css();
      el.style.color = node.textColor.css();
      el.style.textAlign = node.align;
      el.style.whiteSpace = node.lineLimit === 1 ? "nowrap" : "pre-wrap";
      el.style.overflow = "hidden";
      el.style.textOverflow = "ellipsis";
      if (node.lineLimit > 1) {
        el.style.display = "-webkit-box";
        el.style.webkitLineClamp = String(node.lineLimit);
        el.style.webkitBoxOrient = "vertical";
      }
      el.style.flexShrink = "1";
      el.style.minWidth = "0";
      if (node.minimumScaleFactor) {
        el.dataset.minScale = String(node.minimumScaleFactor);
        el.dataset.fontSize = String(node.font.size);
      }
      return el;
    }
    if (node instanceof WidgetImage) {
      el = document.createElement("img");
      el.src = node.image.url;
      el.style.display = "block";
      el.style.flexShrink = "0";
      const size = node.imageSize ||
        new Size(node.image.size.width / shim.scale, node.image.size.height / shim.scale);
      el.style.width = px(size.width);
      el.style.height = px(size.height);
      if (node.align === "center") el.style.alignSelf = "center";
      return el;
    }
    el = document.createElement("div");
    el.style.display = "flex";
    el.style.flexDirection = node.vertical ? "column" : "row";
    el.style.alignItems = node.align;
    el.style.boxSizing = "border-box";
    el.style.flexShrink = "0";
    el.style.padding = node.pad.map(px).join(" ");
    // Comme sur iOS, une pile contenant un espaceur flexible occupe tout l'espace disponible.
    if (node.children.some(c => c instanceof WidgetSpacer && c.length == null)) {
      if (node.vertical === parentVertical) el.style.flexGrow = "1";
      else el.style.alignSelf = "stretch";
    }
    if (node.size.width > 0) el.style.width = px(node.size.width);
    if (node.size.height > 0) el.style.height = px(node.size.height);
    if (node.backgroundColor) el.style.background = node.backgroundColor.css();
    if (node.cornerRadius) el.style.borderRadius = px(node.cornerRadius);
    if (node.borderWidth) {
      el.style.border = node.borderWidth + "px solid " + (node.borderColor ? node.borderColor.css() : "#000");
    }
    // Les piles directement sous le widget remplissent toute la surface (tablette plus grande que l'iPhone).
    if (topLevel) {
      el.style.alignSelf = "stretch";
      if (node.vertical === parentVertical) el.style.flexGrow = "1";
    }
    node.children.forEach((child, i) => {
      const kid = buildNode(child, node.vertical, false);
      // Une pile qui n'en contient qu'une autre (simple conteneur) remplit tout l'espace.
      if (node.children.length === 1 && child instanceof WidgetStack) {
        kid.style.flexGrow = "1";
        kid.style.alignSelf = "stretch";
      }
      if (i > 0 && node.spacing) kid.style[node.vertical ? "marginTop" : "marginLeft"] = px(node.spacing);
      el.appendChild(kid);
    });
    return el;
  }

  // Réduit les textes qui débordent jusqu'à leur facteur minimal (minimumScaleFactor).
  function fitTexts(root) {
    root.querySelectorAll("[data-min-scale]").forEach(el => {
      const base = Number(el.dataset.fontSize);
      const min = Number(el.dataset.minScale);
      for (let f = 1; f >= min && el.scrollWidth > el.clientWidth + 1; f -= 0.05) {
        el.style.fontSize = base * f + "px";
      }
    });
  }

  function renderWidget(widget, family, container, scale, width, height) {
    const [w, h] = width && height ? [width, height] : SIZES[family] || SIZES.medium;
    const root = buildNode(widget, true, false);
    Array.from(root.children).forEach(kid => {
      if (kid.style.display === "flex") { kid.style.alignSelf = "stretch"; kid.style.flexGrow = "1"; }
    });
    root.style.width = px(w);
    root.style.height = px(h);
    root.style.overflow = "hidden";
    root.style.borderRadius = "22px";
    root.style.background = (widget.backgroundColor || new Color("000000")).css();
    root.style.transformOrigin = "top left";
    if (scale && scale !== 1) root.style.transform = "scale(" + scale + ")";
    container.appendChild(root);
    fitTexts(root);
    return root;
  }

  // ---------- Fichiers, réseau ----------
  class ScriptableData {
    constructor(bytes) { this.bytes = bytes; }
    toBase64String() {
      let bin = "";
      for (let i = 0; i < this.bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, this.bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    }
    toRawString() { return new TextDecoder().decode(this.bytes); }
    static fromString(s) { return new ScriptableData(new TextEncoder().encode(s)); }
  }

  const memory = new Map();
  const store = {
    get(key) {
      if (memory.has(key)) return memory.get(key);
      try { return localStorage.getItem("sw:" + key); } catch (e) { return null; }
    },
    set(key, value) {
      memory.set(key, value);
      try { localStorage.setItem("sw:" + key, value); } catch (e) { /* quota : copie mémoire seulement */ }
    },
    has(key) { return this.get(key) !== null; },
    remove(key) {
      memory.delete(key);
      try { localStorage.removeItem("sw:" + key); } catch (e) { /* ignoré */ }
    }
  };

  class LocalFileManager {
    libraryDirectory() { return "/library"; }
    documentsDirectory() { return "/documents"; }
    joinPath(a, b) { return a.replace(/\/$/, "") + "/" + b; }
    fileExists(path) { return store.has(path); }
    readString(path) { return store.get(path); }
    writeString(path, text) { store.set(path, text); }
    read(path) { return ScriptableData.fromString(store.get(path) || ""); }
    remove(path) { store.remove(path); }
  }

  class ICloudFileManager extends LocalFileManager {
    bookmarkExists() { return !!shim.data; }
    bookmarkedPath() { return "/bookmark"; }
    listContents() { return shim.data ? [shim.data.name] : []; }
    isFileDownloaded() { return true; }
    async downloadFileFromiCloud() {}
    modificationDate() { return new Date(shim.data.modified); }
    fileSize() { return shim.data.bytes.length; }
    read() { return new ScriptableData(shim.data.bytes); }
  }

  const FileManager = { local: () => new LocalFileManager(), iCloud: () => new ICloudFileManager() };

  class Request {
    constructor(url) { this.url = url; this.method = "GET"; this.headers = {}; this.body = null; }
    async _fetch() {
      const res = await fetch(shim.rewriteUrl(this.url), {
        method: this.method, headers: this.headers, body: this.body
      });
      this.response = { statusCode: res.status };
      return res;
    }
    async loadString() { return (await this._fetch()).text(); }
    async loadJSON() { return (await this._fetch()).json(); }
    async load() { return new ScriptableData(new Uint8Array(await (await this._fetch()).arrayBuffer())); }
  }

  class WebView {
    async loadHTML() {}
    evaluateJavaScript(js) {
      return new Promise((resolve, reject) => {
        try { (new Function("completion", "return " + js))(resolve); } catch (e) { reject(e); }
      });
    }
  }

  class Notification { async schedule() {} }
  class Alert {
    addAction() {}
    addCancelAction() {}
    async presentSheet() { return -1; }
    async presentAlert() { return -1; }
  }
  class DateFormatter {
    constructor() { this.locale = "fr"; this.dateFormat = ""; }
    string(d) { return d.toLocaleDateString(this.locale); }
  }

  // ---------- Point d'entrée ----------
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  const shim = {
    data: null,
    presented: null,
    widget: null,
    rewriteUrl: url => url,
    scale: 1,

    // Charge l'export FitNotes en mémoire (les API Scriptable de lecture sont synchrones).
    async loadData(url, name = "Data.xlsx") {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Export FitNotes introuvable : HTTP " + res.status);
      shim.data = { name, bytes: new Uint8Array(await res.arrayBuffer()), modified: Date.now() };
    },

    // Exécute un script Scriptable et renvoie le widget qu'il a produit.
    async run(source, options = {}) {
      shim.widget = null;
      shim.presented = null;
      const family = options.family || "medium";
      const Script = {
        name: () => options.name || "script",
        setWidget: w => { shim.widget = w; },
        complete: () => {}
      };
      const App = { close() {} };
      const Device = { screenScale: () => shim.scale, isPhone: () => false, isPad: () => true };
      const config = {
        runsInWidget: true, runsInApp: false, runsWithSiri: false, runsInActionExtension: false,
        runsInAccessoryWidget: false, runsInNotification: false,
        widgetFamily: family, scriptName: options.name || "script"
      };
      const api = {
        Point, Size, Rect, Color, Font, Path, DrawContext, ListWidget, FileManager, Request, WebView,
        Notification, Alert, DateFormatter, Data: ScriptableData, Script, App, Device, config,
        importModule: async () => { throw new Error("importModule non pris en charge"); }
      };
      // Les modules partagés sont évalués avec new Function : ils voient les globales, pas les arguments.
      Object.assign(global, api);
      await new AsyncFunction(...Object.keys(api), source)(...Object.values(api));
      const widget = shim.widget || (shim.presented && shim.presented.widget);
      return { widget, family: shim.presented ? shim.presented.family : family };
    },

    renderWidget
  };

  global.ScriptableShim = shim;
})(typeof window !== "undefined" ? window : globalThis);
