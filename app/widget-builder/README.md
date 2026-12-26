# Fitness Widget Builder

Application Web locale-first pour analyser automatiquement le classeur FitNotes versionné dans le dépôt.

## Démarrage

Servir la racine du dépôt avec un serveur HTTP statique puis ouvrir `/app/widget-builder/`. Sur GitHub Pages, ouvrir la page du projet `/app/widget-builder/`.

**Aucun import manuel de données n'est demandé.** Au démarrage, l'application récupère `../../data/Data.xlsx`, réutilise le parseur partagé `shared/FitNotesData.js`, vérifie l'empreinte SHA-256 et met à jour le dataset IndexedDB seulement si le classeur du dépôt a changé. En cas d'indisponibilité réseau, elle utilise la dernière copie locale. Le bouton « Actualiser les données » force une nouvelle lecture.

## Données et confidentialité

- Source de vérité : `data/Data.xlsx` dans le dépôt GitHub.
- Les données sont téléchargées dans le navigateur depuis le même site, puis normalisées localement.
- IndexedDB conserve une copie normalisée et les dashboards/widgets.
- Aucune API analytique distante ni aucun compte n'est requis.
- Le seul sélecteur de fichier sert à restaurer une sauvegarde JSON de dashboards/widgets ; il ne sert jamais à charger les données FitNotes et ne remplace pas le classeur GitHub.
- Les moteurs Scriptable restent séparés ; `shared/FitNotesData.js` expose en plus son parseur XLSX au navigateur sans modifier le contrat `load` historique.

## Fonctionnalités

- Catalogue de champs typés, valeurs manquantes distinctes de zéro, provenance de ligne, conversions lbs → kg.
- Six visualisations simples : chiffre, courbe, barres, répartition, calendrier et tableau.
- Sélection manuelle de tags d’exercices (Pull-up, Dip, Squat, etc.) issus du classeur FitNotes ; plusieurs tags peuvent être sélectionnés ensemble.
- Quatre agrégations disponibles : moyenne, somme, maximum et minimum.
- Périodes prédéfinies et options d’apparence réduites.
- Comparaison à la période précédente ou à la même période l'année précédente.
- Formules déclaratives sécurisées : arithmétique, abs, round, min, max, sum, avg, count, ratio et percentChange ; parser AST en liste blanche, sans eval/new Function.
- Barres empilées avec dimension de série ; calendrier journalier sur 12 mois.
- Dashboard : créer, renommer, dupliquer, supprimer ; widgets : modifier, dupliquer, retirer, déplacer par glisser-déposer ou commandes et redimensionner.
- Adaptateurs navigateur vers les moteurs Scriptable existants : SportHistory, SportLoad, SportQuotas, SportRecovery, SportRecommend et SportConfig.
- Résumé des séances détectées, charge aiguë/chronique, quotas et recommandations.
- Export/restauration JSON des dashboards, widgets et données normalisées ; usage/quota IndexedDB affiché.

## Tests

Avec Node.js 18+ :

```sh
node --test app/widget-builder/tests/*.test.cjs
```

Les tests couvrent les formules, unités, filtres, agrégations, templates, source GitHub et un parcours Chromium de chargement automatique puis sauvegarde d'un widget. Pour exécuter le test navigateur localement, installer Playwright et Chromium.

## Limites

- Le chargement initial nécessite que l'application soit servie en HTTP(S), pas ouverte en `file://`.
- Les calculs utilisent le fuseau local du navigateur pour l'affichage et les dates sportives.
- Les formules sont numériques ; la validation d'unités personnalisées reste volontairement conservative.
- Le redimensionnement libre est enregistré localement ; le glisser-déposer et les commandes monter/descendre réordonnent les widgets.
