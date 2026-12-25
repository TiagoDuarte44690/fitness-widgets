# Widget Builder — état d'implémentation

> Application : `app/widget-builder/`  
> Source de données : `data/Data.xlsx` dans le dépôt GitHub  
> Branche de réalisation : `feature/widget-builder`  
> Spécification : [specification.md](./specification.md)

## Décision de source (non négociable)

Le classeur `data/Data.xlsx` est la source de vérité. Le navigateur le récupère automatiquement depuis le dépôt, compare son empreinte SHA-256 et met à jour le cache IndexedDB si le fichier change.

- Aucun sélecteur d'import XLSX/CSV.
- Aucun upload de données FitNotes.
- Le seul sélecteur de fichier de l'interface restaure un backup JSON de configuration.
- Le parseur XLSX est celui de `shared/FitNotesData.js`, exposé aussi au navigateur ; il reste compatible avec les scripts Scriptable.
- Si le réseau est indisponible, la dernière copie normalisée IndexedDB est utilisée.

## État des phases

### Phase 0 — Compatibilité et caractérisation

**Partiellement terminée.**

- [x] Inventaire des moteurs partagés utilisés par les widgets Scriptable.
- [x] Conservation du contrat historique `{ headers, rows }`.
- [x] Adaptateur navigateur séparé pour les moteurs sportifs.
- [x] Tests de l'Analytics Engine et des manifestes.
- [ ] Suite complète de tests de caractérisation des résultats Scriptable sur fixtures dédiées.
- [ ] Parcours manuel de non-régression sur Scriptable après changement du module partagé.

### Phase 1 — Data Foundation

**Terminée pour la source GitHub.**

- [x] Récupération automatique de `data/Data.xlsx`.
- [x] Réutilisation du parseur XLSX de `shared/FitNotesData.js`.
- [x] Empreinte SHA-256 et invalidation du cache.
- [x] Normalisation canonique par ligne FitNotes et provenance `sourceRow`.
- [x] Valeurs absentes distinctes de zéro.
- [x] Conversion explicite lbs → kg.
- [x] Champs RAW et DERIVED : volume, série chronométrée, warm-up.
- [x] Catalogue typé, unités et granularité.
- [x] Diagnostics : lignes ignorées, plage de dates, exercices, échauffements et colonnes inconnues.
- [x] Cache local IndexedDB et mode hors ligne.
- [x] Aucun import manuel.

### Phase 2 — Analytics Engine

**Terminée pour les fonctions v1.**

- [x] Contrat de requête et de résultat commun.
- [x] Filtres typés, opérateurs par type et groupes AND/OR imbriqués.
- [x] Agrégations sum/avg/min/max/count/countDistinct avec restrictions sémantiques par champ (pas de somme du poids externe, y compris dans les formules).
- [x] Dimensions catégorielles et séries.
- [x] Buckets jour, semaine ISO, mois, trimestre et année.
- [x] Périodes relatives, année courante et précédente.
- [x] Comparaison à la période précédente et à l'année précédente.
- [x] Formules numériques avec AST en liste blanche, agrégats sur expressions, validation des unités et gestion de division par zéro.
- [x] Refus de sommer le poids externe brut, y compris via une formule masquée ; le volume dérivé poids × répétitions reste sommable.
- [x] Vérification dimensionnelle simple des unités des formules.
- [x] Exclusion des échauffements par défaut.
- [x] Tests unitaires de filtres, dates, formules et agrégations.

### Phase 3 — Templates et Widget Builder

**Terminée pour le catalogue initial.**

- [x] Manifeste versionné des templates.
- [x] Validation des capacités et granularités.
- [x] Templates KPI, courbe, aire, barres, barres empilées, donut, heatmap calendrier et tableau.
- [x] Mapping dimension, mesure, agrégation et série.
- [x] Filtres avancés via éditeur visuel de groupes imbriqués ; édition JSON facultative.
- [x] Aperçu réactif connecté au moteur analytique.
- [x] Gestion des états vides et erreurs de configuration.
- [x] Comparaison et tableau complémentaire.

### Phase 4 — Dashboard et persistance

**Terminée pour la composition locale v1.**

- [x] Création, renommage, duplication et suppression de dashboards.
- [x] Ajout, édition, duplication et retrait de widgets.
- [x] Réorganisation par glisser-déposer et commandes monter/descendre.
- [x] Redimensionnement des cartes.
- [x] Grille responsive.
- [x] Persistance IndexedDB et mémorisation du dernier dashboard actif.
- [x] Versionnement/migration du schéma local.
- [x] Export et restauration JSON.
- [x] Réinitialisation explicite des données locales, avec rechargement du classeur GitHub.
- [x] Affichage de l'usage/quota IndexedDB et message en cas de quota atteint.

### Phase 5 — Moteurs sportifs et formules

**Terminée pour les adaptateurs existants.**

- [x] Adaptateur navigateur vers SportHistory.
- [x] Adaptateur vers SportLoad, SportQuotas, SportRecovery, SportRecommend et SportConfig.
- [x] Métriques sportives exposées avec granularité journalière.
- [x] Contrôle de granularité dans les templates.
- [x] Parser AST sécurisé et fonctions agrégées.
- [x] Validation d'unités pour les opérations arithmétiques.

### Phase 6 — Durcissement

**En cours ; reste la validation réelle en navigateur et les mesures de performance.**

- [x] CI GitHub Actions : syntaxe JavaScript et tests Node.
- [x] Tests de contrat de source automatique et absence d'import XLSX/CSV.
- [x] Test Chromium : source réelle, construction d'un widget, filtres imbriqués, persistance après reload et reset local.
- [x] Tests des manifestes et du Query Engine.
- [x] Suite CI verte après les dernières corrections (Node + Chromium).
- [x] Parcours end-to-end Chromium : chargement réel de `data/Data.xlsx`, création, filtres imbriqués, persistance après reload et effacement du cache.
- [ ] Validation Safari/iOS.
- [ ] Mesurer parsing et agrégations sur le classeur complet.
- [ ] Ajouter un Worker si les mesures démontrent un blocage de l'interface.
- [ ] Audit clavier, lecteurs d'écran, contrastes et responsive.
- [ ] Vérifier le fonctionnement final sur l'URL GitHub Pages publiée.

## Limites explicites de la v1

- Une seule source de données : le fichier versionné `data/Data.xlsx`.
- Pas de téléversement XLSX/CSV ni de sélection d'autres datasets.
- Pas de synchronisation des dashboards entre appareils : stockage local au navigateur.
- Les formules personnalisées sont numériques ; les conversions d'unités complexes restent volontairement limitées.
- Les moteurs sportifs sont calculés selon leur grain journalier ; ils ne sont pas artificiellement attribués à chaque série.
- Les tests actuels ne remplacent pas encore une validation end-to-end multi-navigateurs.

## Critères de livraison

- [x] La source GitHub est chargée sans intervention.
- [x] Les huit templates initiaux sont disponibles.
- [x] Le moteur de filtres, les périodes et les formules sont partagés.
- [x] Les widgets et dashboards survivent au rechargement.
- [x] Les moteurs sportifs existants restent séparés de l'interface.
- [x] La CI est verte sur le dernier commit applicatif.
- [x] Le parcours complet v1 est vérifié sous Chromium.
- [ ] Vérification Safari/iOS et publication GitHub Pages.
