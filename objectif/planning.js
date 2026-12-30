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
function repProgress(table, cfg, monday, sunday, today, D) {
  const previousMonday = D.addDays(monday, -7);
  const headers = table.headers;
  const col = name => headers.indexOf(name);
  const iDate = col("Date"), iExercise = col("Exercise"), iWeight = col("Weight (kg)");
  const iReps = col("Reps"), iWarmup = col("Is Warmup"), iKind = col("Kind");
  if ([iDate, iExercise, iReps].some(i => i < 0)) return { pct: null, status: "pending" };

  // Exercices de force suivis dans les routines : haut du corps, biceps,
  // jambes, grip/avant-bras et doigts. Les tests x1 et activités chronométrées
  // ne sont jamais intégrés à la progression.
  const activities = Object.entries(cfg.activities)
    .filter(([key, activity]) => key !== "maximum" &&
      (activity.repLoad > 0 || key === "grip" || key === "fingers") &&
      activity.detect && activity.detect.length);
  const patterns = activities.flatMap(([, activity]) => [
    ...activity.detect.flatMap(rule => rule.all.map(req => req.exercise)),
    ...(activity.bonus || []).map(req => req.exercise)
  ]);
  const matchesStrengthExercise = exercise => patterns.some(pattern => {
    pattern.lastIndex = 0;
    return pattern.test(exercise);
  });

  // Une séance = une date + un exercice. On calcule les répétitions de chaque
  // séance, puis la moyenne hebdomadaire : faire l'exercice 3 fois au lieu d'une
  // ne triple donc plus artificiellement la progression.
  const periods = [new Map(), new Map()];
  for (const row of table.rows) {
    const date = row[iDate];
    if (!date || date < previousMonday || date > sunday || date > today) continue;
    if (iKind >= 0 && String(row[iKind]).toLowerCase() !== "wr") continue;
    if (iWarmup >= 0 && ["1", "true"].includes(String(row[iWarmup]).toLowerCase())) continue;
    const exercise = String(row[iExercise] || "").trim();
    if (!exercise || /\\s+x1$/i.test(exercise) || !matchesStrengthExercise(exercise)) continue;
    const reps = Math.max(0, Math.floor(Number(String(row[iReps] || "0").replace(",", ".")) || 0));
    if (!reps) continue;
    const weight = iWeight >= 0 ? (Number(String(row[iWeight] || "0").replace(",", ".")) || 0) : 0;
    const period = date >= monday ? 1 : 0;
    const name = exercise.toLocaleLowerCase("fr");
    if (!periods[period].has(name)) periods[period].set(name, new Map());
    const sessions = periods[period].get(name);
    if (!sessions.has(date)) sessions.set(date, { reps: 0, sets: 0, loads: new Map() });
    const session = sessions.get(date);
    const key = weight.toFixed(2);
    const load = session.loads.get(key) || { reps: 0, sets: 0 };
    load.reps += reps;
    load.sets++;
    session.loads.set(key, load);
    session.reps += reps;
    session.sets++;
  }

  let progressionTotal = 0, comparable = 0, changedLoad = 0;
  for (const [exercise, oldSessions] of periods[0]) {
    const newSessions = periods[1].get(exercise);
    if (!newSessions) continue;
    const signature = session => [...session.loads.entries()]
      .map(([weight, item]) => weight + ":" + item.sets)
      .sort().join("|");
    const oldList = [...oldSessions.values()];
    const newList = [...newSessions.values()];
    const oldSignature = signature(oldList[0]);
    const newSignature = signature(newList[0]);
    // Charge ou nombre de séries différent = nouveau cycle pour cet exercice
    // seulement. Les autres exercices comparables restent pris en compte.
    if (oldSignature !== newSignature ||
        oldList.some(item => signature(item) !== oldSignature) ||
        newList.some(item => signature(item) !== newSignature)) {
      changedLoad++;
      continue;
    }
    const oldAverage = oldList.reduce((sum, item) => sum + item.reps, 0) / oldList.length;
    const newAverage = newList.reduce((sum, item) => sum + item.reps, 0) / newList.length;
    if (oldAverage <= 0) continue;
    progressionTotal += (newAverage - oldAverage) / oldAverage * 100;
    comparable++;
  }
  if (!comparable) return { pct: null, status: changedLoad ? "new-cycle" : "pending" };
  return {
    pct: Math.round(progressionTotal / comparable),
    status: "ready",
    comparable,
    changedLoad
  };
}

function groupBreakdown(sessions) {
  const totals = new Map();
  for (const session of sessions) {
    const group = session.group || "Autres";
    totals.set(group, (totals.get(group) || 0) + (session.minutes || 0));
  }
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  return total ? [...totals.entries()]
    .map(([name, minutes]) => ({ name, pct: Math.round(minutes / total * 100) }))
    .sort((a, b) => b.pct - a.pct).slice(0, 3) : [];
}

function build(D, cfg, today, sessions, planned, table) {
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
  const rep=repProgress(table,cfg,monday,sunday,today,D);
  const averageMinutes=done.length?Math.round(sum(done,"minutes")/done.length):0;
  const breakdown=groupBreakdown(done);
  function txt(p,v,size,c,bold=false){const t=label(p,String(v),size,c,bold);t.lineLimit=1;t.minimumScaleFactor=0.65;return t;}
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
    return {date,completed,upcoming,minutes:sum([...completed,...upcoming],"minutes")};
  });
  function tile(row,accent){
    const cell=row.addStack();cell.layoutVertically();cell.topAlignContent();cell.size=new Size(101,82);
    cell.backgroundColor=C.card;cell.cornerRadius=10;cell.borderWidth=accent?1.4:0.8;
    cell.borderColor=accent||new Color("#493044");
    cell.setPadding(5,6,5,6);return cell;
  }
  function dayTile(row,i){ 
    const d=days[i], current=d.date===today, cell=tile(row,current?C.pink:null);
    const top=cell.addStack();top.topAlignContent();
    txt(top,DAYS[i],11,current?C.pink:C.white,true);
    top.addSpacer();
    txt(top,d.minutes?mins(d.minutes):"—",11,C.white,true);
    cell.addSpacer(7);
    const items=[...d.completed.map(s=>({s,ok:true})),...d.upcoming.map(s=>({s,ok:false}))];
    if(!items.length)txt(cell,"Repos",9,C.muted);
    for(const {s,ok} of items.slice(0,4)){
      const line=cell.addStack();line.topAlignContent();
      txt(line,(ok?"✓ ":"")+nameOf(cfg,s),9,ok?C.green:C.white);
      line.addSpacer();
      txt(line,mins(s.minutes),8,C.muted);
    }
  }
  for(let r=0;r<2;r++){
    const row=w.addStack();row.layoutHorizontally();row.topAlignContent();
    for(let c=0;c<3;c++){
      if(c)row.addSpacer(5);
      dayTile(row,r*3+c);
    }
    w.addSpacer(5);
  }
  const last=w.addStack();last.layoutHorizontally();last.topAlignContent();
  dayTile(last,6);
  last.addSpacer(5);
  const summary=last.addStack();summary.layoutVertically();summary.topAlignContent();
  summary.size=new Size(207,82);
  summary.backgroundColor=C.card;summary.cornerRadius=10;
  summary.borderWidth=0.8;summary.borderColor=new Color("#493044");
  summary.setPadding(7,9,7,9);
  const summaryHead=summary.addStack();summaryHead.centerAlignContent();
  txt(summaryHead,"TEMPS D’ENTRAÎNEMENT",8,C.muted,true);
  summaryHead.addSpacer();
  const completedMinutes=days.reduce((v,d)=>v+sum(d.completed,"minutes"),0);
  const upcomingMinutes=days.reduce((v,d)=>v+sum(d.upcoming,"minutes"),0);
  txt(summaryHead,mins(completedMinutes+upcomingMinutes),14,C.white,true);
  summary.addSpacer(3);
  const realizedRow=summary.addStack();realizedRow.centerAlignContent();
  txt(realizedRow,"Fait "+mins(completedMinutes),8,C.green,true);
  realizedRow.addSpacer();
  txt(realizedRow,"À venir "+mins(upcomingMinutes),8,C.white);
  summary.addSpacer(3);
  const sessionRow=summary.addStack();sessionRow.centerAlignContent();
  txt(sessionRow,done.length+" séances",9,C.white,true);
  sessionRow.addSpacer();
  txt(sessionRow,"Moy. "+(averageMinutes?mins(averageMinutes):"—"),9,C.white,true);
  summary.addSpacer(3);
  const progressRow=summary.addStack();progressRow.centerAlignContent();
  txt(progressRow,"Progression",9,C.muted,true);
  progressRow.addSpacer();
  const progressLabel=!rep||rep.status==="pending"?"En attente":rep.status==="new-cycle"?"Nouveau cycle":(rep.pct>0?"+":"")+rep.pct+" %";
  const progressColor=rep&&rep.status==="ready"?(rep.pct>0?C.green:rep.pct<0?C.pink:C.white):C.muted;
  txt(progressRow,progressLabel,10,progressColor,true);
  w.addSpacer(5);
  const foot=w.addStack();foot.centerAlignContent();
  const longest=days.reduce((a,b)=>a.minutes>b.minutes?a:b);
  const activeDays=days.filter(d=>d.completed.length>0).length;
  const groupLabel=breakdown.length?breakdown.map(g=>g.name+" "+g.pct+"%").join(" · "):"Pas de répartition";
  txt(foot,"Groupes : "+groupLabel,8,C.muted);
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
  const w = build(D,cfg,today,sessions,planned,table);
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
