# Fitness Widget Builder

Application Web locale-first pour composer des widgets d'analyse à partir d'exports FitNotes, sans modifier les scripts Scriptable.

## Lancer

Ouvrir [index.html](./index.html) dans un navigateur moderne, ou servir le dépôt avec un serveur HTTP statique (recommandé pour IndexedDB et les imports XLSX).

Aucune dépendance externe, aucun compte, aucune API distante. Les fichiers sont traités dans le navigateur.

## Import pris en charge

- Excel \`.xlsx\` : feuille Entraînements / Entrainements / Workouts, ZIP non chiffré, compression store/deflate.
- CSV : séparateur virgule, guillemets CSV standards.
- Colonnes FitNotes normalisées : Date, Exercise, Category, Weight (kg/lbs), Reps, Distance, Time, Notes, Kind, Is Warmup.
- Lignes sans date ISO valide ou sans exercice sont ignorées et comptabilisées dans les avertissements.
- Les cellules numériques absentes restent \`null\`, distinctes de zéro.
- Les séries d'échauffement sont exclues par défaut des agrégations.

## Fonctionnalités v1

- Catalogue de champs typés avec unités et disponibilité.
- KPI, courbe, aire, barres, donut et tableau.
- Mesures et agrégations : somme, moyenne, min, max, nombre, distinct.
- Buckets temporels jour, semaine ISO, mois, trimestre, année.
- Filtres exercice, catégorie, seuil numérique et logique AND/OR.
- Formules numériques déclaratives : références de champs, constantes, parenthèses, opérateurs arithmétiques, abs, round, min, max. Parser AST en liste blanche, sans eval / new Function ; division par zéro et valeurs absentes renvoient null.
- Dashboards et widgets persistés dans IndexedDB.
- Export/import JSON des dashboards, widgets et données normalisées. Le fichier source original est conservé dans IndexedDB mais n'est pas inclus dans le backup JSON.
- Responsive desktop/mobile.

## Tests

Avec Node.js 18+ :

\`\`\`sh
node --test app/widget-builder/tests/analytics.test.cjs
\`\`\`

Les tests couvrent les formules sûres, les filtres imbriqués AND/OR, les semaines ISO et les agrégations.

## Modèle de données

Chaque enregistrement correspond à une ligne de l'export FitNotes et conserve sourceRow comme provenance. Aucun identifiant de séance n'est inventé : les séances/jours sont des vues dérivées, pas des objets source.

Les données restent dans le navigateur (IndexedDB). Effacer les données du site efface les datasets et dashboards locaux. L'export JSON permet de sauvegarder les configurations et les données normalisées.

## Limites connues de cette première livraison

- Le parseur XLSX prend en charge les formats courants FitNotes, mais pas les classeurs chiffrés, les macros ou les formats exotiques.
- Le CSV utilise la virgule comme séparateur.
- Le template calendrier est une première vue temporelle simplifiée ; le template stacked bar, les comparaisons de périodes, les formules agrégées et les adaptateurs vers les moteurs sportifs Scriptable restent à compléter.
- Les filtres avancés AND/OR sont pris en charge par le moteur déclaratif ; l'interface v1 expose une combinaison globale ET/OU des critères de base.
- La persistance est locale à ce navigateur et n'est pas synchronisée entre appareils.

## Compatibilité Scriptable

Cette application vit dans app/widget-builder/ et n'altère aucun module Scriptable ni le registre loader/widgets.json.
