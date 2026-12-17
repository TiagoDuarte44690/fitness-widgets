// MOTEUR DE RECUPERATION : une séance est-elle refaisable maintenant ?
// Indépendant des quotas et des priorités.

module.exports = function (D) {
  function status(activity, lastDate, today) {
    if (!lastDate) return { available: true, daysUntil: 0, label: "Prêt" };
    if (activity.recoveryHours < 12) return { available: true, daysUntil: 0, label: "Prêt" };
    const needDays = Math.ceil(activity.recoveryHours / 24);
    const daysUntil = needDays - D.diffDays(today, lastDate);
    if (daysUntil <= 0) return { available: true, daysUntil: 0, label: "Prêt" };
    return { available: false, daysUntil, label: daysUntil === 1 ? "Dispo demain" : `Dispo dans ${daysUntil} j` };
  }

  return { status };
};
