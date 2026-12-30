// Variables used by Scriptable.
// icon-color: green; icon-glyph: activity;

const RAW="https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
async function remote(path){const fm=FileManager.local(),cache=fm.joinPath(fm.libraryDirectory(),"repo-"+path.split("/").join("_"));if(fm.fileExists(cache))return fm.readString(cache);const req=new Request(RAW+path+"?t="+Date.now());const text=await req.loadString();if(req.response.statusCode!==200)throw new Error("HTTP "+req.response.statusCode+" : "+path);fm.writeString(cache,text);return text;}
async function mod(path){const module={exports:{}};new Function("module","exports",await remote(path))(module,module.exports);return module.exports;}
async function json(path){return JSON.parse(await remote(path));}
const C={bg:new Color("#0B0813"),card:new Color("#161124"),white:new Color("#FFFFFF"),muted:new Color("#988FB2"),track:new Color("#221B36"),border:new Color("#2D2345"),pink:new Color("#FF007F"),green:new Color("#2EE59D"),cyan:new Color("#00D2FF"),orange:new Color("#FF9F43"),purple:new Color("#A355FF")};
function text(parent,value,size,color,bold=false){const t=parent.addText(String(value));t.font=bold?Font.boldSystemFont(size):Font.mediumSystemFont(size);t.textColor=color;t.lineLimit=1;t.minimumScaleFactor=0.65;return t;}
function bar(parent,value,max,color,width){const track=parent.addStack();track.size=new Size(width,6);track.backgroundColor=C.track;track.cornerRadius=3;const fill=track.addStack();fill.size=new Size(Math.max(value>0?2:0,width*Math.min(1,value/Math.max(max,1))),6);fill.backgroundColor=color;fill.cornerRadius=3;track.addSpacer();}
function build(data,family){
 const w=new ListWidget();w.backgroundColor=C.bg;w.setPadding(family==="small"?9:12, family==="small"?10:14, family==="small"?9:12, family==="small"?10:14);
 const small=family==="small";
 const head=w.addStack();head.centerAlignContent();const title=head.addStack();title.layoutVertically();
 text(title,"MUSCLE MAP",small?11:14,C.white,true);
 text(title,small?"CETTE SEMAINE":"SOLLICITATIONS · SEMAINE EN COURS",small?7:8,C.muted);
 head.addSpacer();
 const total=head.addStack();total.layoutVertically();const n=total.addText(data.week.sets.toFixed(1).replace(".",",")+" eq.");n.font=Font.boldSystemFont(small?12:15);n.textColor=C.green;
 if(!small){const sub=total.addText("séries cette semaine");sub.font=Font.systemFont(8);sub.textColor=C.muted;}
 if(small){
  w.addSpacer(7);
  const top=data.week.muscles.filter(m=>m.sets>0).slice(0,3),max=Math.max(1,...top.map(x=>x.sets));
  if(!top.length){text(w,"Aucune série reconnue",9,C.muted);}
  for(const m of top){
   const row=w.addStack();row.centerAlignContent();const name=row.addStack();name.size=new Size(52,12);text(name,m.short,8,C.white,true);row.addSpacer(4);bar(row,m.sets,max,new Color(m.color),57);row.addSpacer(5);const val=text(row,m.sets.toFixed(1).replace(".",","),8,new Color(m.color),true);val.rightAlignText();w.addSpacer(7);
  }
  const foot=w.addStack();foot.centerAlignContent();text(foot,data.week.activeDays+" j actifs",7,C.muted);foot.addSpacer();text(foot,data.last28.sets+" séries / 28 j",7,C.purple);
 } else {
  w.addSpacer(8);
  const k=w.addStack();k.layoutHorizontally();k.spacing=6;
  [[data.week.activeDays+" j actifs",C.cyan],[data.last7.sets+" séries / 7 j",C.green],[data.last28.sets+" / 28 j",C.purple]].forEach(([v,c])=>{const box=k.addStack();box.backgroundColor=C.card;box.cornerRadius=7;box.setPadding(6,7,6,7);text(box,v,8,c,true);});
  w.addSpacer(8);
  const label=w.addStack();text(label,"GROUPES LES PLUS SOLLICITÉS",8,C.muted,true);label.addSpacer();text(label,"séries équiv.",8,C.muted);
  const shown=family==="medium"?data.week.muscles.slice(0,5):data.week.muscles.slice(0,10),max=Math.max(1,...shown.map(x=>x.sets));
  for(const m of shown){w.addSpacer(6);const row=w.addStack();row.centerAlignContent();const name=row.addStack();name.size=new Size(78,12);text(name,m.short,9,C.white,true);row.addSpacer(5);bar(row,m.sets,max,new Color(m.color),family==="medium"?125:160);row.addSpacer(7);const val=text(row,m.sets.toFixed(1).replace(".",","),9,new Color(m.color),true);val.rightAlignText();}
  if(family==="large"){w.addSpacer(8);const sep=w.addStack();sep.size=new Size(0,1);sep.backgroundColor=C.border;w.addSpacer(7);text(w,"LECTURE RAPIDE",8,C.muted,true);const top=data.week.muscles.filter(m=>m.sets>0).slice(0,3);const note=top.length?top.map((m,i)=>(i+1)+". "+m.name).join("   ·   "):"Pas encore de séries reconnues cette semaine.";w.addSpacer(4);text(w,note,9,C.white);w.addSpacer(4);text(w,"Les valeurs sont des séries équivalentes pondérées, pas une mesure de fatigue.",7,C.muted);}
 }
 w.refreshAfterDate=new Date(Date.now()+30*60000);return w;
}
async function main(){const [dataMod,engine,cfg,source]=await Promise.all([mod("shared/FitNotesData.js"),mod("shared/SportMuscles.js"),json("shared/config/muscles.json"),json("shared/config/source.json")]);const table=await dataMod.load(source.bookmark);const d=new Date(),today=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");const data=engine.analyze(table,cfg,today);const family=config.runsInWidget?(config.widgetFamily||"medium"):"large";const widget=build(data,family);if(config.runsInWidget)Script.setWidget(widget);else await widget.presentLarge();}
try{await main();}catch(e){const w=new ListWidget();w.backgroundColor=C.bg;text(w,"ERREUR MUSCLE MAP",12,C.pink,true);text(w,String(e.message||e),9,C.white);if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();}Script.complete();