/* Browser adapter for the existing Scriptable sport engines. */
(function(root){"use strict";
const D={
 isValid:s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s,
 addDays:(s,n)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);},
 mondayOf:s=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);},
 dayIndex:s=>(new Date(s+"T12:00:00Z").getUTCDay()+6)%7,
 diffDays:(a,b)=>Math.round((Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/86400000),
 isoWeek:s=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+4-((d.getUTCDay()+6)%7));const y=new Date(Date.UTC(d.getUTCFullYear(),0,1));return Math.ceil((((d-y)/86400000)+1)/7);}
};
async function loadCJS(path){if(!root.module)root.module={exports:{}};root.module.exports={};await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=path;s.onload=resolve;s.onerror=()=>reject(Error("Moteur sportif indisponible : "+path));document.head.appendChild(s);});return root.module.exports;}
async function json(path){const r=await fetch(path,{cache:"no-store"});if(!r.ok)throw Error("Configuration sportive inaccessible : "+path);return r.json();}
async function init(rawTable){
 const [historyFactory,loadFactory,quotaFactory,recoveryFactory,recommendFactory,configFactory]=await Promise.all([
 loadCJS("../../shared/SportHistory.js"),loadCJS("../../shared/SportLoad.js"),loadCJS("../../shared/SportQuotas.js"),loadCJS("../../shared/SportRecovery.js"),loadCJS("../../shared/SportRecommend.js"),loadCJS("../../shared/SportConfig.js")
 ]);
 const [detection,objective,volume]=await Promise.all([json("../../shared/config/detection.json"),json("../../objectif/config/objectif.json"),json("../../volume/config/volume.json")]);
 const cfg=configFactory({detection,objectif:objective,volume});
 const today=new Date().toISOString().slice(0,10),table={headers:rawTable.headers,rows:rawTable.rows};
 const built=historyFactory(D).build(table,cfg,today),load=loadFactory(D),quotas=quotaFactory(D),recovery=recoveryFactory(D),recommend=recommendFactory();
 const quotaStates=quotas.compute(cfg,built.sessions,today);
 const recoveries={};
 for(const [key,activity] of Object.entries(cfg.activities)){const dates=built.sessions.filter(s=>(s.activity||s.key)===key&&s.credit>0).map(s=>s.date).sort();recoveries[key]=recovery.status(activity,dates.at(-1)||null,today);}
 const ranking=recommend.rank(cfg,quotaStates,recoveries);
 return {today,stats:built.stats,sessions:built.sessions,planned:built.planned,weekly:load.weekly(cfg,built.sessions,today,Math.max(4,cfg.load.monthsShown*5),built.planned),acuteChronic:load.acuteChronic(cfg,built.sessions,today),quotas:quotaStates,recommendations:ranking.top,ranking:ranking.ranking};
}
root.FitnessSport={init};
})(window);
