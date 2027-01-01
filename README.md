# fitness-widgets

Widgets Scriptable (iPhone) pour le suivi sportif à partir de l'export Excel de FitNotes. `loader/Update.js` sert aussi de widget : il affiche le commit installé et dit s'il est à jour.
Chaque widget est lancé par un mini-script (`loader/Loader.js`) qui utilise une copie locale du dépôt
(rapide, sans réseau). Après un commit, lancer le script `loader/Update.js` pour récupérer la nouvelle version.

## Structure

| Dossier | Contenu | Réglages éditables |
|---|---|---|
| `objectif/` | Top 3 des séances recommandées + quotas de la semaine (`objectif-precedente.js` : même widget sur la semaine écoulée) | `config/objectif.json` : priorités, quotas, durées, récupération, classement |
| `volume/` | Volume d'entraînement par semaine (charge = durée × coefficient) | `config/volume.json` : coefficients d'intensité, durées par défaut, nombre de mois affichés (`monthsShown`) |
| `repartition/` | Répartition des séries par groupe FitNotes | `config/repartition.json` : catégories, libellés, couleurs |
| `muscles/` | Muscle Map : sollicitations musculaires pondérées par exercice |
| `balance/` | Training Balance : équilibre Push / Pull et détail des chaînes musculaires |
| `challenges/` | Challenges hebdomadaires (tractions, dips, pompes) ; `weekend.js` : défi de 1000 pompes sur le week-end ; `palier.js` : palier de lest en cours (4 × cible) ; `maximum.js` : records x1 au lest du palier | `config/challenges.json` : progression visée, exercices ; `config/weekend.json` : objectif et exercice du défi ; `config/palier.json` : cibles et pas de lest ; `config/maximum.json` : cibles des maximums |
| `regularite/` | Sept carrés lundi → dimanche : teinte selon la fréquence habituelle du jour sur 3 semaines ; `mois.js` : petit anneau avec un segment par jour du mois et le temps cumulé au centre ; `charge.js` : anneau du ratio charge 7 j / 28 j | aucun (`WEEKS_SHOWN` dans le script) |
| `android/` | Widgets pour tablette Android : shim de l'API Scriptable dans un WebView + appli Kotlin (voir `android/README.md`) | aucun |
| `shared/` | Lecture de l'export FitNotes et moteurs de calcul (quotas, récupération, recommandation, charge) | `config/detection.json` : reconnaissance des séances ; `config/source.json` : nom du signet Scriptable |

Les fichiers JSON contiennent un champ `_aide` qui explique leurs paramètres. Une erreur de JSON ou une
valeur invalide s'affiche directement dans le widget concerné.

## Nouveaux widgets Scriptable

- `muscles` : Muscle Map (grand recommandé, moyen et carré adaptés).
- `balance` : Training Balance (moyen recommandé, grand et carré adaptés).
- `volume` : graphique de volume hebdomadaire (moyen ou grand recommandé), sans courbe de progression.
- `progression` : petit graphique indépendant de progression en renforcement, base 100 (format carré).

Les pondérations musculaires de `shared/config/muscles.json` sont des estimations de travail, configurables, et non des mesures biomécaniques validées.

## Installation sur l'iPhone

1. Scriptable > Réglages > Signets de fichiers : créer le signet `Data` (ou le nom de `shared/config/source.json`)
   vers le dossier qui contient l'export `Data.xlsx`.
2. Créer un script par widget avec le contenu de `loader/Loader.js` en changeant la ligne `SCRIPT`.
3. Créer un script `Update` avec le contenu de `loader/Update.js` (à lancer après chaque commit).

## Moteurs (shared/)

- `FitNotesData.js` : lecture de `Data.xlsx` (ou CSV `FitNotes-*`) avec cache local.
- `SportHistory.js` : séances réalisées déduites de l'export (aucun doublon possible, dates futures ignorées).
- `SportQuotas.js`, `SportRecovery.js`, `SportRecommend.js` : quotas fractionnaires, récupération par séance, classement.
- `SportLoad.js` : charge hebdomadaire, charge aiguë (7 j) et chronique (28 j ramenée à 7 j).
- `SportMuscles.js` : séries équivalentes par muscle, équilibre Push/Pull et indice de progression base 100 à charge identique.
- `SportConfig.js` : assemble et valide les JSON.

## Application Web — Widget Builder

Le Widget Builder Web est disponible dans [`app/widget-builder/`](./app/widget-builder/). Il charge automatiquement `data/Data.xlsx` depuis le dépôt (aucun import manuel), propose huit templates, des filtres imbriqués, des formules sûres, des comparaisons, des dashboards redimensionnables et les moteurs sportifs Scriptable. Voir le [guide de démarrage](./app/widget-builder/README.md).
