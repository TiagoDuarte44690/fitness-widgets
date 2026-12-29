// Planning de la semaine — widget Scriptable (format large)
const RAW_BASE = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
async function read(path) {
  const fm = FileManager.local();
  const file = fm.joinPath(fm.libraryDirectory(), "repo-" + path.replace(/\//g, "_"));
  if (fm.fileExists(file)) return fm.readString(file);
  const req = new Request(RAW_BASE + path);
  const value = await req.loadString();
  if (req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode + " : " + path);
  fm.writeString(file, value);
  return value;
}
async function mod(path) {
  const m = {exports:{}};
  new Function("module","exports",await read(path))(m,m.exports);
  return m.exports;
}
async function json(path) { return JSON.parse(await read(path)); }
const C = {
  bg:new Color("#0B0813"), card:new Color("#161124"), track:new Color("#221B36"),
  white:new Color("#FFFFFF"), muted:new Color("#988FB2"), pink:new Color("#FF66C4"),
  green:new Color("#2EE59D")
};
const DAYS = ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
const MONTHS = ["JAN","FÉV","MAR","AVR","MAI","JUN","JUL","AOÛ","SEP","OCT","NOV","DÉC"];
function label(parent, text, size, color, bold=false) {
  const t = parent.addText(text);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  return t;
}
function nameOf(cfg, s) {
  const a = cfg.activities[s.key] || cfg.timed.find(t => t.key === s.key) || {};
  return a.short || a.label || s.key;
}
function build(D, cfg, today, sessions, planned) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12,16,12,16);
  const monday = D.mondayOf(today), sunday = D.addDays(monday,6);
  const dateLabel = d => Number(d.slice(8)) + " " + MONTHS[Number(d.slice(5,7))-1];
  const head = w.addStack();
  head.centerAlignContent();
  const titles = head.addStack();
  titles.layoutVertically();
  label(titles,"Planning semaine",14,C.white,true);
  label(titles,"S"+D.isoWeek(today)+" · "+dateLabel(monday)+" – "+dateLabel(sunday),9,C.muted);
  head.addSpacer();
  const done = sessions.filter(s => s.date >= monday && s.date <= sunday && s.minutes > 0);
  const count = head.addStack();
  count.backgroundColor = C.card; count.cornerRadius = 5; count.setPadding(3,6,3,6);
  label(count,done.length+" faite"+(done.length>1?"s":""),9,C.green,true);
  w.addSpacer(7);
  const allPlanned = planned.filter(s => s.date >= monday && s.date <= sunday && s.minutes > 0);
  const gap = 5, width = 100, height = 76;
  function tile(row, accent, bg) {
    const cell = row.addStack();
    cell.layoutVertically();
    cell.size = new Size(width,height);
    cell.backgroundColor = bg || C.card;
    cell.cornerRadius = 9;
    cell.borderWidth = 1;
    cell.borderColor = accent || C.track;
    cell.setPadding(6,7,6,7);
    return cell;
  }
  for (let r=0;r<3;r++) {
    const row = w.addStack();
    row.layoutHorizontally();
    for (let c=0;c<3;c++) {
      if (c) row.addSpacer(gap);
      const i=r*3+c;
      if (i<7) {
        const date=D.addDays(monday,i), isToday=date===today;
        const cell=tile(row,isToday?C.pink:C.track);
        const heading=label(cell,DAYS[i].slice(0,3).toUpperCase()+" "+Number(date.slice(8)),10,isToday?C.pink:C.muted,true);
        cell.addSpacer(4);
        const completed=done.filter(s=>s.date===date);
        const future=allPlanned.filter(s=>s.date===date);
        if (!completed.length && !future.length) {
          label(cell,"—",11,C.muted);
        } else {
          for (const [items,finished] of [[completed,true],[future,false]]) {
            for (const item of items) {
              const t=label(cell,(finished?"✓ ":"")+nameOf(cfg,item),10,finished?C.green:C.white,true);
              t.lineLimit=2; t.minimumScaleFactor=0.65;
            }
          }
        }
        cell.addSpacer();
      } else if (i===7) {
        const cell=tile(row,C.track);
        label(cell,"RÉALISÉES",8,C.muted,true);
        cell.addSpacer(4);
        label(cell,String(done.length),20,C.green,true);
        label(cell,"séance"+(done.length>1?"s":""),9,C.muted);
        cell.addSpacer();
      } else {
        const cell=tile(row,C.track);
        label(cell,"À VENIR",8,C.muted,true);
        cell.addSpacer(4);
        label(cell,String(allPlanned.length),20,C.pink,true);
        label(cell,"séance"+(allPlanned.length>1?"s":""),9,C.muted);
        cell.addSpacer();
      }
    }
    if (r<2) w.addSpacer(gap);
  }
  return w;
}
async function main() {
  const [D,buildCfg,H,data,detection,objectif,volume,source] = await Promise.all([
    mod("shared/SportDates.js"),mod("shared/SportConfig.js"),mod("shared/SportHistory.js"),
    mod("shared/FitNotesData.js"),json("shared/config/detection.json"),
    json("objectif/config/objectif.json"),json("volume/config/volume.json"),json("shared/config/source.json")
  ]);
  const cfg = buildCfg({detection,objectif,volume});
  const today = D.isoOf(new Date());
  const table = await data.load(source.bookmark);
  const {sessions,planned} = H(D).build(table,cfg,today);
  const w = build(D,cfg,today,sessions,planned);
  w.refreshAfterDate = new Date(Date.now()+30*60000);
  if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
}
try { await main(); } catch(e) {
  const w = new ListWidget(); w.backgroundColor=C.bg;
  label(w,"ERREUR PLANNING",12,C.pink,true);
  label(w,String(e.message||e),10,C.white);
  if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
}
Script.complete();
