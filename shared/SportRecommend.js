// MOTEUR DE RECOMMANDATION : classement des séances.
//   récupération -> la séance est-elle réalisable ?     (SportRecovery)
//   quota        -> la séance est-elle nécessaire ?      (SportQuotas)
//   priorité     -> passe-t-elle avant une autre ?       (poids de priorité)
// Les séances réalisables et non terminées passent d'abord ; les séances en
// récupération suivent avec leur délai ; les quotas atteints ferment le classement.
// Avec recommend.strictPriority, la priorité 1 passe toujours avant la 2, etc.
// (le score départage ensuite les séances de même priorité).

module.exports = function () {
  const clamp01 = v => Math.min(Math.max(v, 0), 1);

  // states : sorties de Quotas.compute, recoveries : { clé: statut de Recovery.status }
  function rank(cfg, states, recoveries) {
    const r = cfg.recommend;
    const items = states.map(s => {
      const remainingRatio = clamp01(s.remaining / s.quota);
      const lagRatio = clamp01(s.lag / s.quota);
      const deadline = clamp01(s.remaining / s.daysLeft);
      const need = r.need.remaining * remainingRatio + r.need.lag * lagRatio + r.need.deadline * deadline;
      let score = cfg.priorityWeights[s.priority] * (r.floor + (1 - r.floor) * need);
      const complete = s.remaining <= 0;
      if (complete) score *= r.doneFactor;
      const recovery = recoveries[s.key];
      const tier = complete ? 2 : recovery.available ? 0 : 1;
      return { ...s, score, complete, recovery, tier };
    });
    const strict = r.strictPriority === true;
    items.sort((a, b) => a.tier - b.tier || (strict ? a.priority - b.priority : 0) ||
      b.score - a.score || a.priority - b.priority || a.key.localeCompare(b.key));
    // Les séances « indicatives » (jauge seule) restent dans le classement complet mais jamais dans le Top
    return { ranking: items, top: items.filter(i => !i.indicative).slice(0, r.top) };
  }

  return { rank };
};
