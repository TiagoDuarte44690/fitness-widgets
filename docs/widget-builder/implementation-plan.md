# Widget Builder — plan d'implémentation

> Branche de conception : `docs/widget-builder-spec`  
> Spécification : [specification.md](./specification.md)  
> Stratégie : livrer par tranches verticales, sans casser Scriptable.

## Règles de réalisation

- Travailler sur une branche dédiée à chaque phase et ouvrir une PR vers `main`.
- Ajouter des tests avant de modifier les moteurs métier existants.
- Ne pas modifier le comportement des widgets Scriptable dans les premières phases.
- Faire valider chaque contrat JSON par des fixtures et tests.
- Ne pas commencer le dashboard drag-and-drop avant d'avoir un Query Engine stable.
- Toute donnée inconnue ou unité ambiguë doit produire un avertissement, jamais une conversion implicite hasardeuse.

## Phase 0 — Cadrage et caractérisation du code existant

**Objectif :** établir une base de référence et éviter les régressions.

Tâches :
- [ ] Inventorier tous les scripts, configurations et dépendances des widgets Scriptable.
- [ ] Documenter précisément le contrat de sortie de `FitNotesData.js` (`headers`, `rows`, dates, unités, valeurs vides).
- [ ] Documenter les contrats d'entrée/sortie de `SportHistory`, `SportLoad`, `SportQuotas`, `SportRecovery` et `SportRecommend`.
- [ ] Constituer des fixtures FitNotes anonymisées couvrant renforcement, activités chronométrées, warm-up et données manquantes.
- [ ] Ajouter des tests de caractérisation des résultats actuels.
- [ ] Confirmer l'existence et le comportement de la page Web actuelle `app/volume.html`.
- [ ] Décider du framework UI et de la bibliothèque de visualisation après un prototype, sans coupler le domaine à ce choix.

**Livrable :** dossier de tests de référence et note d'inventaire technique.

**Critère de sortie :** les résultats métier existants sont reproductibles et protégés par des tests.

## Phase 1 — Data Foundation

**Objectif :** rendre les données FitNotes exploitables par plusieurs vues.

Tâches :
- [ ] Créer un adaptateur Web autour du lecteur actuel, sans dupliquer son parsing.
- [ ] Définir les types canoniques et les identifiants stables de champs.
- [ ] Transformer `{ headers, rows }` en records typés avec provenance.
- [ ] Distinguer `null`, zéro, valeur invalide et champ absent.
- [ ] Définir les unités canoniques et conversions explicitement autorisées.
- [ ] Construire le catalogue de champs RAW.
- [ ] Ajouter les champs DERIVED simples : nombre de séries, nombre d'exercices, durée lorsque disponible.
- [ ] Ajouter les diagnostics : lignes ignorées, dates invalides/futures, colonnes non reconnues, valeurs manquantes.
- [ ] Créer un écran Import / Dataset avec aperçu et possibilité de remplacer un dataset.
- [ ] Persister source et dataset dans IndexedDB.

**Livrables :** importeur, normaliseur, catalogue, stockage IndexedDB et écran de diagnostic.

**Critère de sortie :** un export réel peut être importé, inspecté et normalisé de manière déterministe.

## Phase 2 — Analytics Engine

**Objectif :** obtenir un moteur unique utilisé par tous les widgets.

Tâches :
- [ ] Définir le contrat de requête et le contrat de résultat.
- [ ] Implémenter les filtres typés.
- [ ] Implémenter les groupes AND/OR imbriqués.
- [ ] Implémenter les agrégations autorisées par type.
- [ ] Implémenter les dimensions et groupements catégoriels.
- [ ] Implémenter les buckets jour/semaine ISO/mois/trimestre/année.
- [ ] Implémenter périodes fixes et relatives.
- [ ] Implémenter comparaisons de périodes avec sémantique explicite.
- [ ] Ajouter les métadonnées de résultat : unité, nombre de lignes, warnings.
- [ ] Ajouter tests unitaires et fixtures de référence.

**Livrables :** Query Engine sans dépendance UI.

**Critère de sortie :** des requêtes reproductibles peuvent être exécutées par tests sans navigateur ni rendu graphique.

## Phase 3 — Templates et Widget Builder

**Objectif :** créer et prévisualiser un widget sans code.

Tâches :
- [ ] Définir le manifeste des templates et un registre extensible.
- [ ] Définir les capacités de mapping de chaque template.
- [ ] Implémenter le validateur et la version de configuration.
- [ ] Construire le parcours Template → Source → Mapping → Filters/Time → Design.
- [ ] Implémenter l'aperçu connecté au Query Engine réel.
- [ ] Implémenter les états loading, empty, error, partial-data et success.
- [ ] Implémenter les templates KPI, line, area, bar, stacked-bar, donut, calendar-heatmap et table.
- [ ] Afficher le nombre d'enregistrements et les avertissements qualité.
- [ ] Permettre brouillon, sauvegarde, duplication et suppression d'une instance.

**Livrables :** Widget Studio fonctionnel et catalogue initial de templates.

**Critère de sortie :** créer une courbe et un KPI depuis l'export FitNotes ne nécessite aucune modification de code.

## Phase 4 — Dashboard Builder et persistance

**Objectif :** composer plusieurs widgets sur des dashboards sauvegardés localement.

Tâches :
- [ ] Définir le schéma Dashboard et Layout versionné.
- [ ] Créer/renommer/dupliquer/supprimer un dashboard.
- [ ] Ajouter, retirer, dupliquer et réutiliser une instance de widget.
- [ ] Implémenter grille responsive CSS, réorganisation et redimensionnement.
- [ ] Sauvegarder les layouts dans IndexedDB.
- [ ] Ajouter dashboard par défaut et restauration du dernier dashboard.
- [ ] Implémenter export/import JSON avec validation et résolution des conflits d'ID.
- [ ] Ajouter gestion des quotas de stockage et suppression explicite des données locales.

**Livrables :** dashboard multi-widgets persistant et sauvegardable.

**Critère de sortie :** un dashboard personnalisé survit au rechargement et peut être transféré via export/import.

## Phase 5 — Sport Engine adapters et personnalisation avancée

**Objectif :** exposer les calculs sportifs existants et les métriques définies par l'utilisateur.

Tâches :
- [ ] Construire des adaptateurs pour les moteurs existants, sans les réécrire.
- [ ] Exposer charge, quotas, récupération et autres métriques avec définitions, unités et granularités explicites.
- [ ] Définir un AST de formules et un parser contrôlé.
- [ ] Implémenter validation de types/unités et évaluation sécurisée.
- [ ] Ajouter bibliothèque de métriques personnalisées.
- [ ] Ajouter comparaisons avancées, objectifs et annotations si le contrat des templates le permet.
- [ ] Ajouter tests de non-régression Scriptable.

**Livrables :** catalogue de métriques sportives et éditeur de formules sécurisé.

**Critère de sortie :** une métrique métier existante et une métrique personnalisée sont sélectionnables dans les templates compatibles.

## Phase 6 — Durcissement et release

Tâches :
- [ ] Audit de performance sur un export volumineux.
- [ ] Ajouter Web Worker si le parsing ou les agrégations bloquent l'interface.
- [ ] Tester navigation clavier, labels, contrastes et responsive.
- [ ] Tester import/export sur plusieurs versions de schéma.
- [ ] Documenter sauvegarde, restauration et confidentialité locale.
- [ ] Ajouter jeux de démonstration sans données personnelles.
- [ ] Ajouter procédure de release et notes de version.

**Critère de sortie :** aucune régression connue, sauvegarde restaurable et parcours complet documenté.

## Ordre de priorité recommandé

| Priorité | Lot | Pourquoi |
|---|---|---|
| P0 | Tests de caractérisation + schéma canonique | Sécurise l'existant |
| P0 | Import + catalogue de champs | Rend les données sélectionnables |
| P0 | Query Engine | Évite un moteur par widget |
| P1 | Widget Studio + 3 templates de départ | Valide le concept rapidement |
| P1 | IndexedDB + export/import | Rend le travail durable |
| P1 | Dashboard multi-widgets | Apporte la composition attendue |
| P2 | Tous les templates initiaux | Élargit les usages |
| P2 | Sport Engine adapters | Réutilise les spécificités fitness |
| P2 | Formules personnalisées | Personnalisation avancée sans code |
| P3 | Workers, cache et fonctions expertes | Optimisation après mesures |

## Première tranche verticale conseillée

Ne pas construire toute l'architecture en une seule PR. Le premier incrément démontrable doit être :

1. Importer un fichier FitNotes.
2. Afficher les champs détectés et leur type.
3. Créer un KPI « nombre de séries ».
4. Créer une courbe « poids maximal par semaine » filtrée sur un exercice.
5. Sauvegarder les deux widgets localement.
6. Recharger la page et retrouver les widgets.

Cette tranche valide la chaîne complète : import → normalisation → mapping → requête → template → persistance.

## Risques et mesures

| Risque | Mesure |
|---|---|
| Mauvaise interprétation des unités | Unités obligatoires et conversions explicites |
| Confusion série / séance / journée | Granularité déclarée sur chaque champ et métrique |
| Régression Scriptable | Tests de caractérisation, adaptateurs et aucune refonte prématurée |
| Perte de données locales | Export JSON, import de secours et transactions IndexedDB |
| Formules dangereuses | AST sécurisé, aucune exécution de code arbitraire |
| Templates trop spécifiques | Manifeste de capacités et contrat de données commun |
| Gros exports ralentissant l'UI | Mesurer d'abord, worker ensuite |

## Prochaine action de développement

Après validation de cette conception, commencer par la Phase 0 et la Phase 1 sur une branche d'implémentation distincte. Ne pas commencer par le drag-and-drop : le catalogue de champs et le Query Engine déterminent la solidité de tout le reste.
