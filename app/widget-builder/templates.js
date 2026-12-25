/* Versioned template manifests. Rendering remains in app.js; data preparation stays in analytics.js. */
(function(root){"use strict";
const templates=[
{id:"kpi",label:"KPI",icon:"▣",version:1,dimensions:0,metric:true,aggregations:["sum","avg","min","max","count","countDistinct"]},
{id:"line",label:"Courbe",icon:"⌁",version:1,dimensions:1,metric:true,requiresDate:true,aggregations:["sum","avg","min","max","count"]},
{id:"area",label:"Aire",icon:"◒",version:1,dimensions:1,metric:true,requiresDate:true,aggregations:["sum","avg","min","max","count"]},
{id:"bar",label:"Barres",icon:"▥",version:1,dimensions:1,metric:true,aggregations:["sum","avg","min","max","count"]},
{id:"stacked-bar",label:"Barres empilées",icon:"▤",version:1,dimensions:1,metric:true,series:true,aggregations:["sum","avg","min","max","count"]},
{id:"donut",label:"Anneau",icon:"◉",version:1,dimensions:1,metric:true,aggregations:["sum","avg","count"]},
{id:"heatmap",label:"Calendrier",icon:"▦",version:1,dimensions:1,metric:true,requiresDate:true,aggregations:["sum","count"]},
{id:"table",label:"Tableau",icon:"▤",version:1,dimensions:1,metric:true,aggregations:["sum","avg","min","max","count","countDistinct"]}
];
function validate(widget,fields){const t=templates.find(x=>x.id===widget.template);if(!t)throw Error("Template inconnu : "+widget.template);if(!t.aggregations.includes(widget.aggregation))throw Error("Agrégation non autorisée pour ce template.");const dimension=fields.find(f=>f.id===widget.dimension);if(t.dimensions>0&&!dimension)throw Error("Dimension inconnue.");if(dimension&&![ "string","date"].includes(dimension.type))throw Error("La dimension doit être catégorielle ou temporelle.");if(t.requiresDate&&widget.dimension!=="date")throw Error("Ce template exige une dimension temporelle.");if(t.series&&!widget.seriesDimension)throw Error("Une dimension de série est obligatoire.");if(widget.seriesDimension&&!fields.some(f=>f.id===widget.seriesDimension&&f.type==="string"))throw Error("La dimension de série doit être un champ catégoriel.");const metricField=fields.find(f=>f.id===widget.metric);if(widget.metric&&!metricField&&!widget.formula)throw Error("Mesure inconnue.");if(metricField&&metricField.type!=="number")throw Error("La mesure doit être numérique.");if(metricField&&metricField.aggregations&&!widget.formula&&!metricField.aggregations.includes(widget.aggregation))throw Error("Agrégation non adaptée à cette mesure : "+widget.aggregation+".");if(metricField&&metricField.granularity==="jour"&&widget.dimension!=="date")throw Error("Cette métrique est calculée au grain journalier : choisissez Date comme dimension.");return true;}
root.FitnessTemplates=Object.freeze({list:templates,validate});
})(window);
