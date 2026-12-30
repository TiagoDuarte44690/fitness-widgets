// Assemble la configuration des moteurs à partir des fichiers JSON éditables :
//   shared/config/detection.json   règles de détection des séances dans FitNotes
//   objectif/config/objectif.json  priorités, quotas, durées, récupération, classement
//   volume/config/volume.json      coefficients d'intensité, charge, disciplines
// Toute valeur invalide est signalée par une erreur explicite (affichée dans le widget).

module.exports = function build({ detection, objectif, volume }) {
  const regex = (source, where) => {
    try {
      return new RegExp(source, "i");
    } catch (error) {
      throw new Error(`Expression invalide (${where}) : ${source}`);
    }
  };
  const number = (value, where, min) => {
    if (typeof value !== "number" || !(value >= min)) {
      throw new Error(`Valeur invalide (${where}) : ${JSON.stringify(value)}`);
    }
    return value;
  };

  const activities = {};
  for (const [key, base] of Object.entries(detection.activities)) {
    // Escalade et pole dance : séances chronométrées, leur charge vient de volume.json > timed
    const intensity = volume.activities[key] || (base.detect.length === 0 ? { coef: 0 } : undefined);
    if (!intensity) throw new Error(`Séance « ${key} » absente de volume/config/volume.json`);
    // Sans entrée dans objectif.json, la séance compte dans le volume seulement (quota, Top 3 : non)
    const tracked = Boolean(objectif.activities[key]);
    const plan = objectif.activities[key] || { priority: 3, quota: 1, duration: intensity.duration, recoveryHours: 0 };
    if (!(String(plan.priority) in objectif.priorityWeights)) {
      throw new Error(`Priorité invalide (${key}.priority) : ${plan.priority}`);
    }
    if (!tracked && intensity.duration === undefined) {
      throw new Error(`Séance « ${key} » absente de objectif/config/objectif.json ` +
        `(ou ajoute « duration » dans volume/config/volume.json pour la compter dans le volume seulement)`);
    }
    activities[key] = {
      ...base,
      tracked,
      priority: plan.priority,
      indicative: plan.indicative === true,
      showMinutes: plan.showMinutes !== false,
      quota: number(plan.quota, `${key}.quota`, 0.01),
      duration: number(plan.duration, tracked ? `${key}.duration` : `${key}.duration (volume.json)`, 1),
      recoveryHours: number(plan.recoveryHours, `${key}.recoveryHours`, 0),
      coef: number(intensity.coef, `${key}.coef`, 0),
      repLoad: intensity.repLoad === undefined ? 0 : number(intensity.repLoad, `${key}.repLoad`, 0),
      detect: base.detect.map(rule => ({
        credit: number(rule.credit, `${key}.detect.credit`, 0.01),
        all: rule.all.map(req => ({
          exercise: regex(req.exercise, `${key}.detect`),
          sets: number(req.sets, `${key}.detect.sets`, 1)
        }))
      })),
      bonus: (base.bonus || []).map(joker => ({
        exercise: regex(joker.exercise, `${key}.bonus`),
        sets: number(joker.sets, `${key}.bonus.sets`, 1),
        minutes: number(joker.minutes, `${key}.bonus.minutes`, 0)
      }))
    };
  }

  const timed = detection.timed.map(type => {
    const settings = volume.timed[type.key];
    if (!settings) throw new Error(`Activité « ${type.key} » absente de volume/config/volume.json`);
    if (type.activity && !activities[type.activity]) {
      throw new Error(`Séance « ${type.activity} » (${type.key}) absente de shared/config/detection.json`);
    }
    return {
      key: type.key, label: type.label, group: type.group, activity: type.activity,
      category: type.category ? regex(type.category, `${type.key}.category`) : undefined,
      exercise: regex(type.exercise, `${type.key}.exercise`),
      also: type.also ? {
        exercise: regex(type.also.exercise, `${type.key}.also.exercise`),
        requiresTime: type.also.requiresTime === true
      } : undefined,
      coef: number(settings.coef, `${type.key}.coef`, 0),
      fallbackMinutes: number(settings.fallbackMinutes, `${type.key}.fallbackMinutes`, 0)
    };
  });

  return {
    priorityWeights: objectif.priorityWeights,
    activities,
    timed,
    groups: volume.groups,
    recommend: objectif.recommend,
    load: volume.load
  };
};
