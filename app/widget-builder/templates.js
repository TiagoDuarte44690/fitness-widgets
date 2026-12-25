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
function validate(widget,fields){const t=templates.find(x=>x.id===widget.template);if(!t)throw Error("Template inconnu : "+widget.template);if(!t.aggregations.includes(widget.aggregation))throw Error("Agrégation non autorisée pour ce template.");if(t.requiresDate&&widget.dimension!=="date")throw Error("Ce template exige une dimension temporelle.");if(t.series&&!widget.seriesDimension)throw Error("Une dimension de série est obligatoire.");if(widget.seriesDimension&&!fields.some(f=>f.id===widget.seriesDimension))throw Error("Dimension de série inconnue.");if(widget.metric&&!fields.some(f=>f.id===widget.metric)&&!widget.formula)throw Error("Mesure inconnue.");return true;}
root.FitnessTemplates=Object.freeze({list:templates,validate});
})(window);
