// Variables used by Scriptable.
// icon-color: cyan; icon-glyph: scale-balanced;

const RAW="https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/";
async function remote(path){const fm=FileManager.local(),cache=fm.joinPath(fm.libraryDirectory(),"repo-"+path.split("/").join("_"));if(fm.fileExists(cache))return fm.readString(cache);const req=new Request(RAW+path+"?t="+Date.now());const s=await req.loadString();if(req.response.statusCode!==200)throw new Error("HTTP "+req.response.statusCode);fm.writeString(cache,s);return s;}
async function mod(path){const m={exports:{}};new Function("module","exports",await remote(path))(m,m.exports);return m.exports;}
async function json(path){return JSON.parse(await remote(path));}
const C={bg:new Color("#0B0813"),card:new Color("#161124"),white:new Color("#FFFFFF"),muted:new Color("#988FB2"),track:new Color("#221B36"),border:new Color("#2D2345"),push:new Color("#FF007F"),pull:new Color("#00D2FF"),green:new Color("#2EE59D"),orange:new Color("#FF9F1C"),purple:new Color("#A355FF")};
function txt(p,v,s,c,b=false){const t=p.addText(String(v));t.font=b?Font.boldSystemFont(s):Font.mediumSystemFont(s);t.textColor=c;t.lineLimit=1;t.minimumScaleFactor=.65;return t;}
function build(d,family){
 const small=family==="small";
 const w=new ListWidget();w.backgroundColor=C.bg;w.setPadding(small?9:12,small?10:14,small?9:12,small?10:14);
 const sum=d.week.push+d.week.pull,ratio=sum?d.week.push/d.week.pull:null;
 const status=ratio===null?"Pas assez de données":ratio>1.35?"Dominante Push":ratio<0.74?"Dominante Pull":"Équilibre assez proche";
 const statusColor=ratio===null?C.muted:ratio>1.35||ratio<0.74?C.orange:C.green;
 const h=w.addStack();h.centerAlignContent();const tc=h.addStack();tc.layoutVertically();txt(tc,"TRAINING BALANCE",small?11:14,C.white,true);txt(tc,small?"PUSH / PULL":"PUSH / PULL · RENFORCEMENT",small?7:8,C.muted);h.addSpacer();txt(h,sum?Math.round(d.week.push/sum*100)+"/"+Math.round(d.week.pull/sum*100):"—",small?11:13,C.green,true);
 w.addSpacer(small?9:10);
 const row=w.addStack();row.centerAlignContent();const p=row.addStack();p.layoutVertically();txt(p,"PUSH",small?8:9,C.push,true);txt(p,d.week.push.toFixed(1).replace(".",","),small?12:14,C.white,true);row.addSpacer();const q=row.addStack();q.layoutVertically();txt(q,"PULL",small?8:9,C.pull,true);txt(q,d.week.pull.toFixed(1).replace(".",","),small?12:14,C.white,true);
 w.addSpacer(6);
 const track=w.addStack();track.size=new Size(0,small?8:10);track.backgroundColor=C.track;track.cornerRadius=5;
 if(sum){const pw=track.addStack();pw.size=new Size(300*d.week.push/sum,small?8:10);pw.backgroundColor=C.push;pw.cornerRadius=5;const rw=track.addStack();rw.size=new Size(300*d.week.pull/sum,small?8:10);rw.backgroundColor=C.pull;rw.cornerRadius=5;}
 w.addSpacer(small?7:10);
 if(small){
  const card=w.addStack();card.layoutVertically();card.backgroundColor=C.card;card.cornerRadius=8;card.setPadding(6,7,6,7);
  txt(card,status,9,statusColor,true);card.addSpacer(3);txt(card,d.week.activeDays+" jours actifs · "+d.week.sets.toFixed(1).replace(".",",")+" séries eq.",7,C.muted);
 }else{
  const leg=w.addStack();txt(leg,"● Push",8,C.push,true);leg.addSpacer(12);txt(leg,"● Pull",8,C.pull,true);leg.addSpacer();txt(leg,d.week.activeDays+" jours actifs",8,C.muted);
  w.addSpacer(10);
  const card=w.addStack();card.layoutVertically();card.backgroundColor=C.card;card.cornerRadius=9;card.setPadding(8,9,8,9);txt(card,"LECTURE DE LA SEMAINE",8,C.muted,true);card.addSpacer(4);txt(card,status,12,statusColor,true);card.addSpacer(3);txt(card,ratio===null?"Enregistre quelques séances de renforcement.":"Ratio Push/Pull : "+ratio.toFixed(2).replace(".",",")+" : 1",9,C.white);
  w.addSpacer(9);
  const cfgMuscles={};d.week.muscles.forEach(m=>cfgMuscles[m.id]=m);
  const pushMuscles=["chest","shoulders","triceps"],pullMuscles=["lats","upperback","biceps","forearms","fingers"];
  function group(title,ids,color){txt(w,title,8,C.muted,true);for(const id of ids){const m=cfgMuscles[id];if(!m||!m.sets)continue;const r=w.addStack();r.centerAlignContent();txt(r,m.short,9,C.white);r.addSpacer();txt(r,m.sets.toFixed(1).replace(".",",")+" eq.",9,color,true);}}
  group("CHAÎNE PUSH",pushMuscles,C.push);w.addSpacer(5);group("CHAÎNE PULL",pullMuscles,C.pull);
  if(family==="large"){w.addSpacer(9);const footer=w.addStack();footer.size=new Size(0,1);footer.backgroundColor=C.border;w.addSpacer(6);txt(w,"Les sports chronométrés ne sont pas inclus dans ce ratio. Les séries sont pondérées par exercice.",7,C.muted);}
 }
 w.refreshAfterDate=new Date(Date.now()+30*60000);return w;
}
async function main(){const [dataMod,engine,cfg,source]=await Promise.all([mod("shared/FitNotesData.js"),mod("shared/SportMuscles.js"),json("shared/config/muscles.json"),json("shared/config/source.json")]);const table=await dataMod.load(source.bookmark);const d=new Date(),today=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");const data=engine.analyze(table,cfg,today);const family=config.runsInWidget?(config.widgetFamily||"medium"):"medium";const w=build(data,family);if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();}
try{await main();}catch(e){const w=new ListWidget();w.backgroundColor=C.bg;txt(w,"ERREUR TRAINING BALANCE",12,C.push,true);txt(w,String(e.message||e),9,C.white);if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();}Script.complete();