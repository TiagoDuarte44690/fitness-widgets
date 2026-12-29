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
  w.setPadding(12,14,12,14);
  const monday=D.mondayOf(today), sunday=D.addDays(monday,6);
  const dateLabel=d=>Number(d.slice(8))+" "+MONTHS[Number(d.slice(5,7))-1];
  const done=sessions.filter(s=>s.date>=monday && s.date<=sunday && s.minutes>0);
  const future=planned.filter(s=>s.date>=monday && s.date<=sunday && s.minutes>0);
  const all=[...done,...future];
  const sum=(arr,key)=>arr.reduce((v,s)=>v+(s[key]||0),0);
  const mins=n=>{n=Math.round(n);return n>=60?Math.floor(n/60)+"h"+String(n%60).padStart(2,"0"):n+"m";};
  const pct=all.length?Math.round(done.length/all.length*100):0;
  const colors={upper:"#00CFF4",biceps:"#FF489C",core:"#A88AFF",grip:"#FFB629",fingers:"#FFB629",flexibility:"#39DBB0",legs:"#69A6FF",climb:"#B08BFF",pole:"#FF70C6",maximum:"#FFBA45",muscleup:"#00CFF4"};
  const color=s=>new Color(colors[s.key]||colors[s.activity]||"#9DA8D5");
  function txt(p,v,size,c,bold=false){const t=label(p,String(v),size,c,bold);t.lineLimit=1;t.minimumScaleFactor=0.65;return t;}
  function bar(p,f,c,h=3){
    const track=p.addStack();track.size=new Size(0,h);track.backgroundColor=C.track;track.cornerRadius=2;
    const fill=track.addStack();fill.size=new Size(Math.max(1,Math.min(1,f)*84),h);fill.backgroundColor=c;fill.cornerRadius=2;
    track.addSpacer();
  }
  const head=w.addStack();head.centerAlignContent();
  const title=head.addStack();title.layoutVertically();
  txt(title,"Planning semaine",17,C.white,true);
  txt(title,"S"+D.isoWeek(today)+"  ·  "+dateLabel(monday)+" – "+dateLabel(sunday),9,C.muted);
  head.addSpacer();
  const stat=head.addStack();stat.layoutVertically();
  txt(stat,pct+" %",18,C.green,true);
  txt(stat,done.length+"/"+all.length+" séances",9,C.muted);
  w.addSpacer(5);
  const progress=w.addStack();progress.size=new Size(0,4);progress.backgroundColor=C.track;progress.cornerRadius=2;
  const pf=progress.addStack();pf.size=new Size(Math.max(1,300*pct/100),4);pf.backgroundColor=C.green;pf.cornerRadius=2;progress.addSpacer();
  w.addSpacer(7);
  const days=Array.from({length:7},(_,i)=>{
    const date=D.addDays(monday,i), completed=done.filter(s=>s.date===date), upcoming=future.filter(s=>s.date===date);
    return {date,completed,upcoming,minutes:sum([...completed,...upcoming],"minutes"),load:sum([...completed,...upcoming],"load")};
  });
  const maxLoad=Math.max(1,...days.map(d=>d.load));
  function tile(row,accent){
    const cell=row.addStack();cell.layoutVertically();cell.size=new Size(101,79);
    cell.backgroundColor=C.card;cell.cornerRadius=10;cell.borderWidth=1;cell.borderColor=accent||C.track;
    cell.setPadding(5,6,5,6);return cell;
  }
  for(let r=0;r<3;r++){
    const row=w.addStack();row.layoutHorizontally();
    for(let c=0;c<3;c++){
      if(c)row.addSpacer(5);
      const i=r*3+c;
      if(i<7){
        const d=days[i], current=d.date===today, cell=tile(row,current?C.pink:null);
        const top=cell.addStack();top.centerAlignContent();
        txt(top,DAYS[i].slice(0,3).toUpperCase()+" "+Number(d.date.slice(8)),10,current?C.pink:C.muted,true);
        top.addSpacer();
        txt(top,d.minutes?mins(d.minutes):"—",10,C.white,true);
        cell.addSpacer(3);
        const items=[...d.completed.map(s=>({s,ok:true})),...d.upcoming.map(s=>({s,ok:false}))];
        if(!items.length)txt(cell,"Repos",10,C.muted);
        for(const {s,ok} of items.slice(0,3)){
          const line=cell.addStack();line.centerAlignContent();
          const dot=line.addStack();dot.size=new Size(5,5);dot.cornerRadius=3;dot.backgroundColor=color(s);
          line.addSpacer(3);
          txt(line,(ok?"✓ ":"")+nameOf(cfg,s),9,ok?C.green:C.white,true);
          line.addSpacer();
          txt(line,mins(s.minutes),8,C.muted);
          line.addSpacer();
        }
        if(items.length>3)txt(cell,"+"+(items.length-3)+" autres",8,C.muted);
        cell.addSpacer();
        bar(cell,d.load/maxLoad,current?C.pink:(d.completed.length&&!d.upcoming.length?C.green:new Color("#A88AFF")));
      }else if(i===7){
        const cell=tile(row);
        txt(cell,"TEMPS SEMAINE",8,C.muted,true);
        cell.addSpacer(3);
        txt(cell,mins(sum(all,"minutes")),18,new Color("#00CFF4"),true);
        txt(cell,mins(sum(done,"minutes"))+" fait",10,C.green,true);
        txt(cell,mins(sum(future,"minutes"))+" restant",9,C.muted);
        cell.addSpacer();
      }else{
        const cell=tile(row);
        txt(cell,"CHARGE",8,C.muted,true);
        cell.addSpacer(3);
        txt(cell,Math.round(sum(all,"load"))+" u",18,C.pink,true);
        txt(cell,Math.round(sum(done,"load"))+" u réalisées",9,C.green);
        txt(cell,days.filter(d=>!d.minutes).length+" j repos",9,C.muted);
        cell.addSpacer();
      }
    }
    if(r<2)w.addSpacer(5);
  }
  w.addSpacer(5);
  const foot=w.addStack();foot.centerAlignContent();
  const busiest=days.reduce((a,b)=>a.load>b.load?a:b);
  txt(foot,"Pic : "+(busiest.load?DAYS[days.indexOf(busiest)].slice(0,3)+" · "+mins(busiest.minutes):"—"),9,C.muted);
  foot.addSpacer();
  txt(foot,"≈ durées estimées",8,C.muted);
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
