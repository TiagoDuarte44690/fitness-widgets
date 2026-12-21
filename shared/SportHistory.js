// MOTEUR DE DONNEES : transforme l'export FitNotes en séances réalisées.
// L'historique est entièrement recalculé depuis l'export : une même séance
// ne peut pas être comptée deux fois, quel que soit le nombre d'imports.

module.exports = function (D) {
  // "h:mm:ss" ou "mm:ss" (format produit par FitNotesData) -> minutes
  function parseMinutes(time) {
    const parts = String(time || "").split(":").map(Number);
    if (!parts.length || parts.some(Number.isNaN)) return 0;
    if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
    if (parts.length === 2) return parts[0] + parts[1] / 60;
    return 0;
  }

  // Meilleure règle atteinte ; avec activity.sum, les crédits de toutes les règles atteintes s'additionnent
  // (par exemple un maximum de tractions, de dips et de pompes comptent 1 chacun)
  function creditFor(activity, rows) {
    let best = 0;
    let total = 0;
    for (const rule of activity.detect) {
      const ok = rule.all.every(req =>
        rows.filter(row => req.exercise.test(row.exercise)).length >= req.sets
      );
      if (ok) {
        total += rule.credit;
        if (rule.credit > best) best = rule.credit;
      }
    }
    return activity.sum ? total : best;
  }

  // table = { headers, rows } ; today = "YYYY-MM-DD" (les dates futures sont ignorées)
  function build(table, cfg, today) {
    const col = name => table.headers.indexOf(name);
    const iDate = col("Date"), iExercise = col("Exercise"), iCategory = col("Category");
    const iTime = col("Time"), iWarmup = col("Is Warmup"), iReps = col("Reps"), iWeight = col("Weight (kg)");
    if (iDate < 0 || iExercise < 0 || iCategory < 0) {
      throw new Error("Colonnes FitNotes manquantes : Date, Exercise, Category.");
    }

    const byDay = new Map();
    const stats = { rows: 0, invalid: 0, future: 0, warmups: 0 };
    for (const row of table.rows) {
      stats.rows++;
      const date = row[iDate];
      if (!D.isValid(date)) { stats.invalid++; continue; }
      if (date > today) stats.future++;
      if (iWarmup >= 0 && ["1", "true"].includes(String(row[iWarmup]).toLowerCase())) { stats.warmups++; continue; }
      if (!byDay.has(date)) byDay.set(date, []);
      byDay.get(date).push({
        exercise: String(row[iExercise] || "").trim(),
        category: String(row[iCategory] || "").trim(),
        weight: iWeight >= 0 ? Number(String(row[iWeight]).replace(",", ".")) || 0 : 0,
        reps: iReps >= 0 ? Math.max(0, Math.floor(Number(String(row[iReps]).replace(",", ".")) || 0)) : 0,
        minutes: iTime >= 0 ? parseMinutes(row[iTime]) : 0
      });
    }

    const all = [];
    for (const [date, rows] of [...byDay].sort((a, b) => a[0].localeCompare(b[0]))) {
      for (const [key, activity] of Object.entries(cfg.activities)) {
        const credit = creditFor(activity, rows);
        if (credit > 0) {
          // Exercices joker : jamais requis, mais ajoutent du temps à la séance (donc du volume)
          const jokers = (activity.bonus || []).filter(joker =>
            rows.filter(row => joker.exercise.test(row.exercise)).length >= joker.sets);
          const bonusMinutes = jokers.reduce((sum, joker) => sum + joker.minutes, 0);
          const minutes = activity.duration * credit + bonusMinutes;
          // repLoad : charge à la répétition, majorée par le poids ajouté (1 + lest / poids du corps).
          // Sans répétitions exploitables (séries chronométrées), on garde durée × coef.
          let load = minutes * activity.coef;
          if (activity.repLoad > 0) {
            const bodyWeight = (cfg.load && cfg.load.bodyWeightKg) || 75;
            const counted = [...activity.detect.flatMap(rule => rule.all), ...(activity.bonus || [])];
            const repLoad = rows
              .filter(row => counted.some(req => req.exercise.test(row.exercise)))
              .reduce((sum, row) => sum + row.reps * Math.max(0.3, 1 + row.weight / bodyWeight), 0) * activity.repLoad;
            if (repLoad > 0) load = repLoad;
          }
          all.push({
            date, key, kind: "strength", credit, minutes, bonusMinutes, estimated: false,
            group: activity.group, load
          });
        }
      }
      const taken = new Set();
      const credited = new Set();
      for (const type of cfg.timed) {
        const matched = rows.filter((row, i) => !taken.has(i) && (
          ((!type.category || type.category.test(row.category)) && type.exercise.test(row.exercise)) ||
          // Variante : exercice dont le nom correspond, hors catégorie, si un temps est saisi
          (type.also && type.also.exercise.test(row.exercise) && (!type.also.requiresTime || row.minutes > 0))
        ));
        if (!matched.length) continue;
        rows.forEach((row, i) => { if (matched.includes(row)) taken.add(i); });
        const recorded = matched.reduce((sum, row) => sum + row.minutes, 0);
        const minutes = recorded > 0 ? recorded : type.fallbackMinutes;
        // Une journée d'escalade (bloc + voie) compte pour une seule séance de quota
        const credit = type.activity && !credited.has(type.activity) ? 1 : 0;
        if (type.activity) credited.add(type.activity);
        all.push({
          date, key: type.key, activity: type.activity, kind: "timed", credit, minutes,
          estimated: recorded <= 0, group: type.group, load: minutes * type.coef
        });
      }
    }
    // Les séances notées après aujourd'hui sont des séances planifiées : elles ne comptent ni dans
    // les quotas, ni dans la récupération, ni dans la charge réalisée.
    return {
      sessions: all.filter(s => s.date <= today),
      planned: all.filter(s => s.date > today),
      stats
    };
  }

  return { build, parseMinutes };
};
