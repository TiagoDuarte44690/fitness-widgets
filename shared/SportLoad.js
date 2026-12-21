// MOTEUR DE CHARGE : charge = durée × coefficient d'intensité (unités arbitraires,
// pas une mesure physiologique). Le tonnage FitNotes n'intervient pas.

module.exports = function (D) {
  function sum(sessions, from, to) {
    return sessions.filter(s => s.date >= from && s.date <= to).reduce((t, s) => t + s.load, 0);
  }

  // Charge de chaque semaine (la dernière est la semaine en cours), par discipline.
  // planned : séances notées après aujourd'hui, comptées à part (aperçu de fin de semaine).
  function weekly(cfg, sessions, today, weeks, planned = []) {
    const result = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const monday = D.addDays(D.mondayOf(today), -7 * i);
      const sunday = D.addDays(monday, 6);
      const inWeek = sessions.filter(s => s.date >= monday && s.date <= sunday);
      const plannedInWeek = planned.filter(s => s.date >= monday && s.date <= sunday);
      const byGroup = {};
      for (const g of cfg.groups) byGroup[g] = 0;
      for (const s of inWeek) byGroup[s.group] = (byGroup[s.group] || 0) + s.load;
      result.push({
        monday, weekNum: D.isoWeek(monday), current: i === 0,
        total: inWeek.reduce((t, s) => t + s.load, 0), minutes: inWeek.reduce((t, s) => t + (s.minutes || 0), 0), count: inWeek.length, byGroup,
        planned: plannedInWeek.reduce((t, s) => t + s.load, 0), plannedMinutes: plannedInWeek.reduce((t, s) => t + (s.minutes || 0), 0), plannedCount: plannedInWeek.length
      });
    }
    return result;
  }

  // Charge aiguë (7 j) comparée à la charge chronique (28 j ramenée à 7 j)
  function acuteChronic(cfg, sessions, today) {
    const { acuteDays, chronicDays } = cfg.load;
    const acute = sum(sessions, D.addDays(today, -(acuteDays - 1)), today);
    const chronicWeekly = sum(sessions, D.addDays(today, -(chronicDays - 1)), today) / (chronicDays / 7);
    return { acute, chronicWeekly, ratio: chronicWeekly > 0 ? acute / chronicWeekly : null };
  }

  return { weekly, acuteChronic };
};
