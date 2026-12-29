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
  for (let i=0;i<7;i++) {
    const date = D.addDays(monday,i);
    const isToday = date === today;
    const completed = done.filter(s => s.date === date);
    const future = planned.filter(s => s.date === date && s.minutes > 0);
    const row = w.addStack();
    row.centerAlignContent();
    row.backgroundColor = C.card;
    row.cornerRadius = 6;
    row.borderWidth = 1;
    row.borderColor = isToday ? C.pink : C.track;
    row.setPadding(4,8,4,8);
    const day = row.addStack();
    day.size = new Size(66,0);
    label(day,DAYS[i]+" "+Number(date.slice(8)),10,isToday?C.pink:C.muted,true);
    row.addSpacer(4);
    const content = row.addStack();
    content.layoutVertically();
    const items = [...completed.map(s=>({s,done:true})),...future.map(s=>({s,done:false}))];
    if (!items.length) label(content,"Repos",10,C.muted);
    else {
      const t = label(content,items.map(x=>nameOf(cfg,x.s)).join(" · "),10,
        completed.length && !future.length ? C.green : C.white,true);
      t.lineLimit = 2;
    }
    row.addSpacer();
    if (completed.length && !future.length) label(row,"✓",11,C.green,true);
    if (i<6) w.addSpacer(3);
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
