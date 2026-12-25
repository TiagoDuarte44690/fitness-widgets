# Widget Builder — spécification technique

> Statut : proposition de conception v1  
> Cible : application Web, stockage local-first, personnalisation avancée  
> Dépôt : `TiagoDuarte44690/fitness-widgets`

## 1. Objectif et périmètre

Faire évoluer `fitness-widgets` d'une collection de widgets Scriptable et de pages spécialisées vers une application Web dans laquelle l'utilisateur peut composer plusieurs dashboards à partir des exports FitNotes, sans écrire de JavaScript.

Le Widget Builder doit séparer strictement :

1. **Données** : lecture automatique de `data/Data.xlsx` depuis le dépôt, conservation du brut en cache local, normalisation et catalogue des champs.
2. **Analytique** : filtres, agrégations, regroupements temporels, métriques calculées.
3. **Templates** : définition des visualisations et de leurs capacités.
4. **Instances de widgets** : configuration concrète d'un template et de son mapping.
5. **Dashboards** : disposition et ordre des widgets.

### Inclus dans la première version

- Application Web autonome, utilisable sans compte ni backend.
- Chargement automatique du classeur versionné `data/Data.xlsx` et aperçu de la qualité des données (aucun import manuel).
- Conservation de l'empreinte et des lignes brutes normalisées ; le classeur GitHub reste la source de vérité.
- Modèle canonique typé et catalogue de champs.
- Builder à étapes avec aperçu réactif.
- Filtres AND/OR, agrégations, périodes, comparaisons et formules contrôlées.
- Templates KPI, courbe, aire, barres, barres empilées, donut, heatmap calendrier et tableau.
- Plusieurs dashboards, ajout/duplication/suppression/réorganisation des widgets.
- Sauvegarde locale, export et restauration d'un paquet JSON.
- Tests unitaires des transformations, validations et migrations.

### Hors périmètre initial

- Authentification, synchronisation cloud et partage multi-utilisateur.
- Éditeur de code JavaScript libre.
- Connexion directe à FitNotes ou synchronisation automatique.
- Prédictions, recommandations médicales ou interprétation clinique.
- Refonte immédiate des widgets Scriptable.

## 2. État de départ et contraintes de compatibilité

Le dépôt actuel est historiquement orienté Scriptable. Il contient notamment :

- `shared/FitNotesData.js` : lecture XLSX/CSV, normalisation de table et cache.
- `shared/SportHistory.js` : dérivation d'un historique de séances à partir des lignes FitNotes.
- `shared/SportLoad.js`, `SportQuotas.js`, `SportRecovery.js`, `SportRecommend.js` : moteurs métier spécialisés.
- `shared/SportConfig.js` et les configurations JSON : paramètres métier.
- `loader/widgets.json` : registre des scripts Scriptable.
- `app/volume.html` : exemple d'application Web existante dont le chargement, l'agrégation et le rendu sont encore fortement couplés.

**Décision de compatibilité :** ne pas casser les scripts Scriptable ni transformer `loader/widgets.json` en catalogue des templates Web. La nouvelle application Web aura son propre registre de templates et des adaptateurs vers les moteurs existants. Les moteurs métier ne seront déplacés ou réécrits qu'après caractérisation par des tests.

Le lecteur actuel expose une table `{ headers, rows }`. Le modèle objet décrit ci-dessous est une couche canonique supplémentaire ; il ne faut pas prétendre que le format actuel est déjà un modèle relationnel normalisé.

## 3. Architecture logique

```text
Dépôt GitHub : data/Data.xlsx
       |
       v
Fetch & validation (SHA-256)
       |
       +----> Référence de source + empreinte + métadonnées
       |
       v
Adaptateur FitNotes
       |
       v
Raw table { headers, rows } ----> diagnostics de qualité
       |
       v
Normalisation canonique + catalogue de champs
       |
       +-------------------------------+
       |                               |
       v                               v
Query / Analytics Engine         Sport Engine Adapters
       |                         History / Load / Recovery / Quotas
       +---------------+---------------+
                       |
                       v
                Widget Data Contract
                       |
                       v
                 Template Renderer
                       |
                       v
                 Dashboard Renderer
                       |
                       v
             IndexedDB + export JSON
```

### Principes

- Le domaine et les calculs ne dépendent pas du DOM.
- Un template reçoit un contrat de données déjà préparées ; il ne lit jamais Excel.
- Le Builder édite une configuration déclarative, pas du code exécutable.
- Le moteur analytique est déterministe : mêmes données + même configuration = même résultat.
- Les données sources ne sont jamais modifiées par les calculs.
- Les erreurs de mapping sont explicites ; ne jamais remplacer silencieusement une donnée invalide par zéro.
- Les modules Web peuvent être en JavaScript natif ES modules dans un premier temps, pour rester cohérents avec le dépôt. Le choix d'un bundler ou framework est une décision d'implémentation distincte, pas un prérequis fonctionnel.

## 4. Modèle de données canonique

### 4.1 Couches

| Couche | Rôle | Mutation |
|---|---|---|
| Source | Chemin GitHub, empreinte SHA-256, date de récupération, nom | Immutable |
| Raw table | En-têtes et cellules telles que lues | Immutable |
| Canonical records | Objets typés et unités standardisées | Reconstruisible |
| Derived metrics | Résultats de calcul versionnés | Recalculable |
| Widget result | Séries/valeurs prêtes à afficher | Éphémère, cache possible |

Chaque enregistrement canonique doit conserver une provenance : identifiant du dataset, numéro de ligne source et champ source lorsque pertinent.

### 4.2 Entités et granularités

La granularité de base FitNotes est la ligne d'enregistrement (souvent une série). Une activité ou séance est une vue dérivée. L'export ne fournissant pas nécessairement un identifiant de séance fiable, ne pas inventer une séparation de séances au sein d'une même journée.

Entités logiques :

- **Record** : date, exercice, catégorie, poids, répétitions, distance, unité, temps, warm-up, notes et autres champs disponibles.
- **TrainingDay / Activity** : regroupement dérivé, explicitement identifié comme tel (par exemple date + règles de classification).
- **Exercise** : référentiel dérivé des noms d'exercices observés, sans fusion automatique des variantes de nom.
- **Sport group** : classification issue des règles/configurations existantes, avec possibilité de correction manuelle ultérieure.

Exemple de record canonique :

```json
{
  "id": "record:dataset-abc:row-42",
  "grain": "record",
  "date": "2026-03-14",
  "exercise": "Pull-up",
  "category": "Strength training",
  "weight": { "value": 10, "unit": "kg" },
  "reps": 5,
  "distance": null,
  "durationSeconds": null,
  "isWarmup": false,
  "notes": null,
  "provenance": {
    "datasetId": "dataset-abc",
    "sourceRow": 42
  }
}
```

Les valeurs absentes sont `null`, pas `0`. Un poids égal à zéro reste une valeur valide s'il est explicitement présent.

### 4.3 Types de champs

Types minimum : `date`, `datetime`, `number`, `duration`, `distance`, `weight`, `text`, `boolean`, `category`.

Chaque champ du catalogue expose :

- `id` stable et indépendant du libellé UI ;
- `label` et description localisés ;
- `type`, `unit` et granularité ;
- `source` : raw, derived ou sport-engine ;
- `nullable`, `aggregations` autorisées ;
- `availableFilters` et éventuelle relation ;
- `version` du champ/calcul lorsqu'il est dérivé.

Exemples d'identifiants : `record.weight`, `record.reps`, `record.exercise`, `record.date`, `trainingDay.duration`, `trainingDay.load`, `trainingDay.setCount`.

Le catalogue est la source de vérité pour générer les menus du Builder et valider les configurations.

## 5. Data Mapping et Query Engine

### 5.1 Contrat de requête

Une requête de widget décrit :

- dataset/source ;
- granularité de sortie ;
- dimensions (axe X, série, catégorie) ;
- métriques (champ + agrégation ou métrique calculée) ;
- filtres ;
- fenêtre temporelle et bucket ;
- tri, limite et options de comparaison.

Le moteur suit l'ordre logique : source → filtres → projection → groupement → agrégation → tri/limite → comparaison. Les règles de date et de fuseau horaire doivent être centralisées.

### 5.2 Agrégations autorisées

- Numérique : `sum`, `avg`, `min`, `max`, `median`, `count`, `countDistinct`.
- Durée : `sum`, `avg`, `min`, `max`.
- Texte/catégorie : `count`, `countDistinct` ; pas de somme ou moyenne.
- Date : `min`, `max`, `count` ; regroupement par jour/semaine/mois/année.
- Mesures de poids/distance : opérations compatibles avec leur unité uniquement.

Ne pas autoriser par défaut la somme de poids comme mesure de performance. Le volume de musculation doit être une métrique distincte et explicite, par exemple somme de (poids × répétitions), avec une définition métier versionnée. Pour les exercices au poids du corps, la charge externe et le poids corporel ne doivent pas être confondus.

### 5.3 Filtres

Opérateurs selon le type :

- Texte : `equals`, `notEquals`, `contains`, `startsWith`, `isEmpty`, `isNotEmpty`.
- Numérique : `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `between`, `isEmpty`.
- Date : mêmes comparaisons, plus périodes relatives.
- Catégorie : `in`, `notIn`, `equals`.
- Booléen : `isTrue`, `isFalse`.

Les groupes de filtres sont des arbres logiques AND/OR imbriqués. Validation stricte : l'opérateur doit être compatible avec le type du champ, les valeurs doivent être convertibles et les champs inconnus doivent provoquer une erreur visible.

### 5.4 Temps et comparaison

Granularités initiales : jour, semaine ISO (lundi comme début), mois, trimestre, année. Périodes : tout l'historique, 7/30/90 derniers jours, 12 derniers mois, année en cours, année précédente, période personnalisée.

Les comparaisons doivent préciser leur sémantique : période précédente de même durée, année précédente, ou objectif fixe. Les semaines incomplètes et les fuseaux horaires doivent être documentés et testés.

## 6. Formules personnalisées sécurisées

La personnalisation avancée permet de composer des métriques sans exécuter de JavaScript arbitraire.

### Syntaxe v1

- Références de champs du catalogue.
- Constantes numériques.
- Opérateurs `+`, `-`, `*`, `/`, parenthèses.
- Fonctions autorisées : `sum`, `avg`, `min`, `max`, `count`, `abs`, `round`, `ratio`, `percentChange`.
- Conditions simples via un AST typé dans une version ultérieure.

### Exigences de sécurité

- Parser vers un AST ; jamais `eval`, `new Function` ou exécution de code fourni par l'utilisateur.
- Liste blanche de fonctions et d'opérateurs.
- Vérification de types et d'unités avant exécution.
- Détection de division par zéro, valeur manquante et résultat non fini.
- Limites de profondeur et de nombre de nœuds de l'AST.
- Les métriques sauvegardées ont un identifiant, une version et une définition déclarative.

Exemples : `record.weight * record.reps` (si les unités et le sens métier sont explicitement validés), ou `sum(record.reps)`. Les formules ne doivent pas permettre de lire le navigateur, le réseau, le stockage ou le DOM.

## 7. Système de templates

Chaque template déclare un manifeste, pas une logique de données :

- identifiant et version ;
- famille et description ;
- types de champs acceptés ;
- nombre de dimensions et métriques ;
- agrégations autorisées ;
- capacités : séries multiples, comparaison, objectif, drill-down ;
- paramètres visuels et valeurs par défaut ;
- fonction de rendu recevant un `WidgetDataContract`.

### Catalogue initial

| Famille | Template | Besoin |
|---|---|---|
| KPI | `kpi` | Valeur, delta, objectif |
| Time series | `line`, `area` | Date + métrique numérique |
| Comparaison | `bar`, `stacked-bar` | Catégorie/date + métrique |
| Répartition | `donut` | Catégorie + métrique positive |
| Calendrier | `calendar-heatmap` | Date + intensité |
| Détail | `table` | Colonnes typées et tri |

Scatter plot, gauge, ranking spécialisé et vues calendrier complètes pourront suivre après validation du contrat générique.

### Contrat de sortie

Le Query Engine fournit une structure commune : métadonnées (unité, période, nombre de lignes, avertissements), colonnes typées et lignes/points. Le template ne fait que rendre cette structure et gérer les interactions visuelles.

Les templates doivent traiter les états loading, empty, error, partial-data et success.

## 8. Configuration d'une instance de widget

Une instance contient au minimum :

- `id`, `name`, `templateId`, `templateVersion`, `schemaVersion` ;
- `query` (source, grain, dimensions, metrics, filters, time, sort) ;
- `display` (titre, sous-titre, unité/format, légende, palette) ;
- `interactions` (drill-down, filtres interactifs, si pris en charge) ;
- `createdAt`, `updatedAt`.

Le layout appartient au dashboard et non au widget : une même instance peut être réutilisée dans plusieurs dashboards avec des dimensions différentes.

Voir `examples/widget-instance.json` pour un exemple illustratif.

## 9. Dashboard et stockage local

### 9.1 Persistance

- **IndexedDB** : dataset normalisé, lignes brutes extraites, empreinte de la source, dashboards, widgets et métadonnées. Le binaire XLSX reste hébergé dans GitHub.
- **localStorage** : préférences UI non critiques uniquement. Le dernier dashboard actif et les layouts sont enregistrés dans IndexedDB.
- **JSON export/restauration** : dashboards, widgets, métriques personnalisées, paramètres et dataset normalisé ; le fichier source n'est jamais réimporté et reste celui du dépôt.
- Ne pas stocker des exports Excel volumineux dans localStorage.

Les écritures doivent être transactionnelles autant que possible. Une nouvelle empreinte SHA-256 déclenche parsing et normalisation avant remplacement du cache courant ; si la lecture échoue, le cache précédent reste utilisable hors ligne.

### 9.2 Modèle de dashboard

Un dashboard contient son identifiant, nom, dates, version de schéma, références de widgets et layout (ordre, colonnes, largeur/hauteur). Le layout est associé au dashboard afin de conserver plusieurs dispositions responsive.

Fonctions v1 : créer, renommer, dupliquer, supprimer, mémoriser le dernier dashboard actif, ajouter/retirer/dupliquer un widget, réordonner et redimensionner le layout.

### 9.3 Portabilité et résilience

- Exporter un backup complet JSON.
- Restaurer un backup JSON avec validation de schéma, assainissement des identifiants, formules, filtres et layouts.
- Prévoir migrations de schéma ascendantes.
- Afficher l'usage/quota IndexedDB disponible et signaler les erreurs de quota.
- Permettre la suppression explicite du cache, des widgets et des dashboards locaux ; le classeur source du dépôt n'est jamais supprimé.
- Expliquer clairement que les données restent sur cet appareil/navigateur et ne sont pas synchronisées.

## 10. UX du Builder

Assistant en quatre étapes :

1. Template : choisir une visualisation et voir ses capacités.
2. Mapping : sélectionner dimensions, métriques et agrégations.
3. Filtres & temps : construire AND/OR, période, regroupement et comparaison.
4. Apparence : titres, formats, couleurs, légende et aperçu.

La source `data/Data.xlsx` est fixe et chargée automatiquement ; son état, sa granularité et ses diagnostics sont présentés dans l'écran Données, pas dans une étape d'import.

Exigences UX :

- Aperçu mis à jour après modification, avec debounce si nécessaire.
- Nombre de lignes incluses/exclues et avertissements de données manquantes.
- Validation inline et explication des champs incompatibles.
- Valeurs par défaut raisonnables, sans masquer les agrégations appliquées.
- L'utilisateur peut sauvegarder une configuration valide ; la sauvegarde de brouillons incomplets reste une amélioration future.
- L'aperçu utilise exactement le même Query Engine que le dashboard final.

## 11. Contrats de modules recommandés

Modules logiques (les noms peuvent évoluer lors de l'implémentation) :

- `data/importers/fitnotes-adapter.js` : adapte le lecteur actuel.
- `data/normalizer.js` : transforme les lignes en records canoniques.
- `data/field-catalog.js` : expose les champs disponibles.
- `analytics/query-engine.js` : orchestre une requête.
- `analytics/filters.js` : valide et applique l'AST de filtres.
- `analytics/aggregations.js` : agrégations typées.
- `analytics/time-buckets.js` : périodes et regroupements.
- `analytics/formula-parser.js` / `formula-evaluator.js` : AST sûr.
- `templates/registry.js` : registre et manifeste des templates.
- `widgets/widget-validator.js` : valide et migre les configurations.
- `storage/indexeddb-store.js` : persistance.
- `dashboard/dashboard-store.js` : dashboards et layouts.
- `ui/builder/` : parcours d'édition et aperçu.

Les modules métier actuels sont consommés via des adaptateurs. Les dépendances doivent aller du domaine vers des interfaces simples ; aucun moteur partagé ne doit importer un composant UI.

## 12. Qualité, tests et critères d'acceptation

### Tests

- Fixtures synthétiques et tests de contrat sur le classeur `data/Data.xlsx` ; aucun export personnel n'est recopié dans les tests.
- Parsing : cellules vides, dates, virgules décimales, colonnes absentes, colonnes supplémentaires, warm-up, unités.
- Normalisation : null vs zéro, conversion d'unités, provenance, doublons.
- Query Engine : filtres imbriqués, agrégations, semaines ISO, périodes incomplètes, données manquantes.
- Formules : syntaxe invalide, division par zéro, type incompatible, profondeur excessive, fonctions interdites.
- Templates : contrat vide, erreur, données partielles et multi-séries.
- Stockage : rechargement, import/export, quota, migration.
- Non-régression des moteurs Scriptable existants.

### Definition of Done v1

1. `data/Data.xlsx` est chargé automatiquement et diagnostiqué sans téléversement manuel.
2. Les champs détectés sont visibles dans un catalogue typé avec unités et granularité.
3. Un utilisateur peut créer un KPI, une courbe et un tableau sans coder.
4. Il peut ajouter filtres AND/OR, agrégations et périodes, puis voir un aperçu fidèle.
5. Les widgets et dashboards restent disponibles après fermeture/réouverture du navigateur.
6. L'export puis la réimportation JSON restaure les configurations.
7. Une configuration invalide affiche une erreur exploitable, sans crash global.
8. Les scripts Scriptable et leurs fichiers de configuration restent fonctionnels.

## 13. Décisions techniques à confirmer pendant l'implémentation

- Framework UI et stratégie de build : conserver le HTML/JS natif au départ ou introduire progressivement un framework.
- Bibliothèque de graphiques : sélectionner une solution légère après prototype du contrat de rendu.
- Stratégie responsive du layout : grille CSS native en première version.
- Worker Web pour import/calculs : à introduire si les mesures de performance le justifient.
- Stratégie de cache des résultats : uniquement après profilage et avec invalidation liée à la version dataset + requête.

Ces décisions ne doivent pas retarder la conception des contrats de données et de configuration.
