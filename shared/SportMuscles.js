// Analyse des séries de renforcement pour Muscle Map, Training Balance et la courbe de progression.
module.exports = {
  analyze(table, config, today) {
    const headers=table.headers||[];
    const col=n=>headers.findIndex(h=>String(h).trim().toLowerCase()===n.toLowerCase());
    const ix={date:col("Date"),exercise:col("Exercise"),reps:col("Reps"),weight:col("Weight (kg)"),kind:col("Kind"),warm:col("Is Warmup")};
    if([ix.date,ix.exercise,ix.reps].some(i=>i<0)) throw new Error("Colonnes FitNotes manquantes pour l'analyse musculaire.");
    const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    const monday=value=>{const d=new Date(value+"T12:00:00");d.setDate(d.getDate()-((d.getDay()+6)%7));return iso(d);};
    const addDays=(value,n)=>{const d=new Date(value+"T12:00:00");d.setDate(d.getDate()+n);return iso(d);};
    const startWeek=monday(today),last7=addDays(today,-6),last28=addDays(today,-27);
    const rules=config.exercises.map(r=>({...r,regex:new RegExp(r.match,"i")}));
    const buckets=new Map();
    for(const row of table.rows||[]){
      const date=String(row[ix.date]||"").trim(),name=String(row[ix.exercise]||"").trim();
      if(!date||date>today||!name)continue;
      if(ix.kind>=0&&String(row[ix.kind]).toLowerCase()!=="wr")continue;
      if(ix.warm>=0&&["1","true"].includes(String(row[ix.warm]).toLowerCase()))continue;
      if(/\s+x1$/i.test(name))continue;
      const reps=Math.floor(Number(String(row[ix.reps]||"0").replace(",","."))||0);if(reps<=0)continue;
      const rule=rules.find(r=>r.regex.test(name));if(!rule)continue;
      const weight=ix.weight>=0?(Number(String(row[ix.weight]||"0").replace(",","."))||0):0;
      const side=name.match(/\s+(l|r)$/i),base=name.replace(/\s+(l|r)$/i,"").toLowerCase();
      const key=[date,rule.id,base,weight.toFixed(2)].join("|");
      if(!buckets.has(key))buckets.set(key,{date,rule,plain:0,left:0,right:0});
      const b=buckets.get(key);
      if(!side)b.plain++;else if(side[1].toLowerCase()==="l")b.left++;else b.right++;
    }
    const byWeek=new Map(),byMuscle=new Map(),byDay=new Map();let total=0,last7Total=0,last28Total=0,push=0,pull=0;
    for(const b of buckets.values()){
      const sets=b.plain+((b.left||b.right)?Math.max(b.left,b.right):0);if(!sets)continue;
      const week=monday(b.date);
      if(!byWeek.has(week))byWeek.set(week,{week,sets:0,push:0,pull:0,muscles:{}});
      const w=byWeek.get(week);w.sets+=sets;w.push+=sets*b.rule.push;w.pull+=sets*b.rule.pull;
      if(b.date>=startWeek){push+=sets*b.rule.push;pull+=sets*b.rule.pull;}
      for(const [muscle,share] of Object.entries(b.rule.muscles)){
        const value=sets*share;w.muscles[muscle]=(w.muscles[muscle]||0)+value;
        if(b.date>=startWeek)byMuscle.set(muscle,(byMuscle.get(muscle)||0)+value);
      }
      total+=sets;if(b.date>=last7)last7Total+=sets;if(b.date>=last28)last28Total+=sets;
      byDay.set(b.date,(byDay.get(b.date)||0)+sets);
    }
    const weeks=[...byWeek.values()].sort((a,b)=>a.week.localeCompare(b.week));
    const muscleRows=(config.muscles||[]).map(m=>({...m,sets:byMuscle.get(m.id)||0})).sort((a,b)=>b.sets-a.sets);
    return {week:{start:startWeek,sets:byWeek.get(startWeek)?.sets||0,push,pull,muscles:muscleRows,activeDays:[...byDay.keys()].filter(d=>d>=startWeek).length},
      last7:{sets:last7Total},last28:{sets:last28Total},weeks,total};
  },

  // Indice descriptif base 100 : moyenne des performances en répétitions par série,
  // comparées au premier relevé du même exercice à la même charge.
  weeklyProgress(table,config,today,count) {
    const headers=table.headers||[],col=n=>headers.findIndex(h=>String(h).trim().toLowerCase()===n.toLowerCase());
    const ix={date:col("Date"),exercise:col("Exercise"),reps:col("Reps"),weight:col("Weight (kg)"),kind:col("Kind"),warm:col("Is Warmup")};
    const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    const monday=value=>{const d=new Date(value+"T12:00:00");d.setDate(d.getDate()-((d.getDay()+6)%7));return iso(d);};
    const addDays=(value,n)=>{const d=new Date(value+"T12:00:00");d.setDate(d.getDate()+n);return iso(d);};
    const rules=config.exercises.map(r=>({...r,regex:new RegExp(r.match,"i")}));
    const values=new Map();
    for(const row of table.rows||[]){
      const date=String(row[ix.date]||"").trim(),name=String(row[ix.exercise]||"").trim();
      if(!date||date>today||!name)continue;
      if(ix.kind>=0&&String(row[ix.kind]).toLowerCase()!=="wr")continue;
      if(ix.warm>=0&&["1","true"].includes(String(row[ix.warm]).toLowerCase()))continue;
      if(/\s+x1$/i.test(name))continue;
      const reps=Math.floor(Number(String(row[ix.reps]||"0").replace(",","."))||0);if(reps<=0)continue;
      const rule=rules.find(r=>r.regex.test(name));if(!rule)continue;
      const weight=ix.weight>=0?(Number(String(row[ix.weight]||"0").replace(",","."))||0):0;
      const week=monday(date),key=rule.id+"|"+weight.toFixed(2);
      if(!values.has(key))values.set(key,new Map());
      const weeks=values.get(key),v=weeks.get(week)||{reps:0,sets:0};v.reps+=reps;v.sets++;weeks.set(week,v);
    }
    const baselines=new Map();
    for(const [key,weeks] of values){const first=[...weeks.keys()].sort()[0];if(first){const v=weeks.get(first);baselines.set(key,v.reps/v.sets);}}
    const result={},current=monday(today);
    for(let i=count-1;i>=0;i--){
      const week=addDays(current,-7*i),ratios=[];
      for(const [key,weeks] of values){const v=weeks.get(week),base=baselines.get(key);if(v&&base>0)ratios.push((v.reps/v.sets)/base*100);}
      result[week]=ratios.length?Math.round(ratios.reduce((a,b)=>a+b,0)/ratios.length):null;
    }
    return result;
  }
};