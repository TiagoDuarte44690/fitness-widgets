# Widget Volume — Ginko (Android)

Migration indépendante du widget Scriptable `volume/volume.js`. Le script iOS et les moteurs d'origine ne sont pas modifiés.

## Import dans Ginko

1. Ouvrir Ginko → ajouter/importer un template depuis une URL.
2. Importer cette URL :
   `https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/android/ginko-volume-widget/android/ginko/volume.html`
3. Autoriser l'hôte `raw.githubusercontent.com` lorsque Ginko le demande.
4. Ajouter le widget à l'écran d'accueil et choisir sa taille.

## Données et calculs

- Lit `data/Data.xlsx`, feuille `Entraînements`, depuis la branche `main`.
- Réutilise le parseur XLSX `shared/FitNotesData.js`.
- Reprend les règles de détection, les coefficients, les durées, la charge par répétition, les activités chronométrées et la répartition hebdomadaire depuis les JSON d'origine.
- Affiche les 4 mois configurés dans `volume/config/volume.json`, la charge de renforcement/sport et la courbe du temps.
- Actualisation automatique toutes les 30 minutes et zone tactile pour rafraîchir.

## Limites Ginko

Un widget Ginko est une image rendue périodiquement : le graphique n'est pas interactif et ne peut pas défiler. Le toucher sur « Actualiser » relance le rendu. Le calcul est exécuté au rendu, pas en continu.

## Permissions

Le template doit pouvoir accéder à `raw.githubusercontent.com` pour charger le parseur, les configurations et le classeur. Les données FitNotes sont donc téléchargées depuis le dépôt GitHub à chaque rendu; vérifier que le dépôt et le classeur peuvent être consultés depuis l'appareil.

## Original préservé

Aucun fichier de `volume/`, `shared/`, `objectif/` ou `data/` n'est modifié. Cette migration est isolée dans `android/ginko/`.
