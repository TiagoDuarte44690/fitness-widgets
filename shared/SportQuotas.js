// MOTEUR DE QUOTAS : progression de la semaine en cours (lundi -> dimanche).
// Les quotas fractionnaires (3,5) ne sont jamais arrondis.

module.exports = function (D) {
  // Une séance chronométrée (escalade bloc ou voie) rapporte à la séance de quota de son activité
  const owner = s => s.activity || s.key;

  // Séances réelles d'une période [from, to] (bornes incluses) pour une activité
  function creditIn(sessions, key, from, to) {
    return sessions
      .filter(s => owner(s) === key && s.date >= from && s.date <= to)
      .reduce((sum, s) => sum + s.credit, 0);
  }

  function lastDate(sessions, key) {
    let last = null;
    for (const s of sessions) if (owner(s) === key && s.credit > 0 && (!last || s.date > last)) last = s.date;
    return last;
  }

  function compute(cfg, sessions, today) {
    const monday = D.mondayOf(today);
    const sunday = D.addDays(monday, 6);
    const elapsed = D.dayIndex(today) + 1;
    return Object.entries(cfg.activities).filter(([, activity]) => activity.tracked !== false).map(([key, activity]) => {
      const done = creditIn(sessions, key, monday, sunday);
      const weekSessions = sessions.filter(s => owner(s) === key && s.date >= monday && s.date <= sunday);
      const minutes = weekSessions.reduce((sum, s) => sum + s.minutes, 0);
      const remaining = Math.max(activity.quota - done, 0);
      const expected = activity.quota * elapsed / 7;
      return {
        key, label: activity.label, short: activity.short, priority: activity.priority,
        indicative: activity.indicative === true,
        quota: activity.quota, duration: activity.duration,
        done, remaining, ratio: done / activity.quota,
        minutes, minutesEstimated: weekSessions.some(s => s.estimated),
        showMinutes: activity.showMinutes !== false,
        expected, lag: expected - done,
        daysLeft: 7 - D.dayIndex(today),
        lastDate: lastDate(sessions, key)
      };
    });
  }

  // Crédits par semaine pour chaque activité (historique des semaines précédentes)
  function history(cfg, sessions, today, weeks) {
    const result = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const monday = D.addDays(D.mondayOf(today), -7 * i);
      const sunday = D.addDays(monday, 6);
      const done = {};
      for (const key of Object.keys(cfg.activities)) done[key] = creditIn(sessions, key, monday, sunday);
      result.push({ monday, weekNum: D.isoWeek(monday), done });
    }
    return result;
  }

  return { compute, history };
};
