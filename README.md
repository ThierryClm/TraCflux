<p align="center">
  <img src="docs/logo.svg" alt="Logo TraCflux" width="140" height="140">
</p>

# TraCflux

<!-- english -->
🇫🇷 Français · 🇬🇧 [English](README.en.md)

> **English:** TraCflux is a free, open-source web app to design and optimise traffic signal timing plans, right in the browser: no install, no account, data stays on your computer. The interface is available in English; its checks follow French regulations (IISR).
> [Read the README in English](README.en.md) · [Open the app in English](https://tracflux.com/?example=carrefour&lang=en)
<!-- /english -->

Solution open source pour la conception et l'optimisation de plans de feux tricolores, pour les traficiens, étudiants, bureaux d’études et collectivités.

**Réglementation appliquée :** TraCflux applique la réglementation française des carrefours à feux, l'*Instruction interministérielle sur la signalisation routière* (IISR), livre I, 6e partie. Ses contrôles et ses valeurs par défaut en découlent.

### Module Diagramme de Feux

![Aperçu de l'application : matrice des temps intervert à gauche, diagramme temporel d'un carrefour à 13 groupes au centre, conditions de micro-régulation en bas](docs/screenshots/diagramme-principal.png)

### Module Onde verte

![Aperçu du module Onde verte : diagramme espace-temps de 5 carrefours coordonnés sur un axe, avec bandes passantes en sens montant et descendant et tableau des données saisies](docs/screenshots/Onde-verte.png)

TraCflux s'organise en **deux modules complémentaires** :

- **Diagramme de Feux** *(module principal)* — conception et analyse des plans de feux d'un carrefour : groupes, matrice intervert, diagramme temporel, micro-régulation, multiprogrammation (plans de feux multiples).
- **Onde verte** *(module complémentaire)* — coordination espace-temps de plusieurs carrefours sur un axe routier, avec visualisation des bandes passantes. S'appuie sur les projets de carrefours préalablement créés dans le module principal.

Conçue pour être utilisée **localement**, sans serveur : les données de vos projets restent dans le navigateur (localStorage) et sur votre poste.

## Essayer TraCflux

**[Ouvrir l'application](https://tracflux.com/?example=carrefour)** — un carrefour d'exemple s'ouvre directement, sans compte à créer et sans rien installer.

Questions fréquentes : [tracflux.com/faq](https://tracflux.com/faq/), sans compte GitHub.

Présentation de l'outil, en une page : [tracflux.com/presentation](https://tracflux.com/presentation/).

Pour l'avoir sous la main : le bouton **« Installer cette app »** de la barre d'adresse (Chrome ou Edge) en fait un raccourci sur le bureau, et l'application fonctionne ensuite hors connexion.

## Pourquoi TraCflux

### Un outil pérenne, sans installation

TraCflux s'exécute **dans le navigateur**. Ce choix engage directement sa **longévité** : aucune dépendance à une version de système d'exploitation, aucune bibliothèque système à maintenir, aucun composant propriétaire. Il fonctionne sur n'importe quel poste et n'importe quel système — Windows, macOS, Linux — et continuera de le faire.

Deux verrous en découlent, levés d'un coup :

- **Déploiement** — rien à installer, donc rien à faire valider par une DSI : on ouvre une page. L'application est par ailleurs **installable (PWA)** et fonctionne **hors ligne**.
- **Confidentialité** — tout s'exécute **en local, sans serveur** : les données des projets ne quittent jamais le poste.

L'**import des formats existants** procède du même principe : un projet doit pouvoir **survivre à l'outil qui l'a créé**.

### Un modèle qui combine phases et groupes de feux

Les outils historiques de conception de plans de feux reposent généralement sur une **organisation par phases** : les feux d'une même phase s'ouvrent et se ferment ensemble. C'est simple et lisible pour l'usager, mais cela contraint le concepteur sur l'enchainement des groupes de feux.

TraCflux repose sur un **modèle qui combine gestion par phases et gestion par groupes de feux**. Le phasage reste disponible — pour raisonner comme pour agir (escamotage de phase, phasage bulle) — mais **chaque groupe de feux demeure indépendant** : il n'est pas verrouillé dans une phase, et conserve ses propres instants d'ouverture et de fermeture.

C'est cette combinaison qui permet d'exprimer directement les **chevauchements partiels**, la **micro-régulation fine** (escamotage, seconde lucarne, fermeture anticipée…), la **coordination sur un axe** et le **diagnostic de capacité courant par courant** — là où un modèle strictement par phases les rend malaisés, voire impossibles à décrire.

### Priorité bus

La prise en compte des transports en commun est pensée comme une **orientation de fond** de TraCflux : les variables et actions de micro-régulation propres à la priorité bus (délai d'approche, temps maxi d'attente bus, allongement de vert, escamotage de phase, point de repos…) sont intégrées au cœur de l'outil. L'objectif est de rendre une stratégie de priorité **explicite, visualisable et vérifiable** — sans boîte noire, hors ligne et interopérable — tout en laissant la décision d'ingénierie à l'utilisateur. TraCflux ne décide pas du niveau de priorité accordé : il en offre le langage et la lecture, en préservant les contraintes de sécurité et la cohérence du plan de feux.

### Assistant de construction de diagramme

TraCflux intègre un **assistant qui dégrossit un plan de feux en quelques minutes**, à partir des trafics. **Diagramme → Nouveau plan de feu…** crée un plan vierge associé à un jeu de trafic ; **Diagramme → Assistant conception…** :

- repère le **chemin critique** sur le diagramme : les phases et, dans chacune, le groupe déterminant — celui de plus forte capacité utilisée, une traversée piétonne pouvant l'être ;
- calcule le **cycle minimal** et le **cycle de Webster** (*Guide des carrefours à feux* du CERTU), arrondi à la dizaine supérieure, et répartit les verts au prorata des demandes ;
- **pré-remplit** le diagramme et, si on le souhaite, le phasage bulle ;
- **déduit le placement des groupes associés**, en affichant pour chacun la source de la déduction (matrice des temps interverts, nom du groupe, géométrie des flèches du plan) ;
- **applique le tout en un clic** : la durée du cycle d'abord, puis les groupes associés, les adaptatifs verticaux, les fermetures anticipées et les points de repos bus — annulable par Ctrl+Z ;
- **propose un adaptatif vertical par phase**, qui finit avec le premier groupe de la phase à fermer (temps interverts préservés) et dimensionné pour porter chaque groupe jusqu'au taux de saturation visé (90 % par défaut : une phase ne se contracte que lorsque sa demande est servie) sans passer sous les verts minimaux — en mode itératif (la contraction d'une phase redonne de la capacité aux autres) ou prudent (chaque zone tient seule) — et l'inscrit dans les conditions de micro-régulation (AV1, AV2…).
- **propose des fermetures anticipées avec glissements** pour les groupes voitures peu chargés (sous 81 % de capacité utilisée) : environ les deux tiers de leur temps disponible en fin de vert, et en Action GF les groupes qui peuvent alors ouvrir plus tôt sans conflit intervert.
- **propose un point de repos par groupe bus**, en fin de vert bus, à l'instant où le plus de groupes sont au vert, avec sa condition de sortie (« Attente quittée si TPPh_Ln + DAx > N + TMABx ») ; l'indice x tient la place du code trajet, à remplacer.

L'assistant s'ouvre dans une fenêtre détachée, que l'on pose sur un autre écran : le diagramme garde toute la place et reste modifiable pendant qu'on le consulte. Sur un carrefour en croix à trois phases avec couloir bus, l'assistant pose un diagramme complet et sans conflit, prêt à être affiné.

**Un assistant au service de l'expertise.** L'utilisateur reste maître des données d'entrée — trafics, verts minimaux, temps interverts — et des choix de conception : phasage, conditions de contraction des adaptatifs et autres fonctionnements conditionnels (seconde lucarne, escamotage, priorité bus), adaptation au site. Les déductions incertaines sont signalées « à vérifier » et laissées à sa main. L'élaboration d'un diagramme de feux est une **discipline à part entière**, qui demande une approche de traficien ou d'expert et donne toute sa dimension à la performance recherchée : l'assistant prend en charge le calcul et la mise en place, pour que le concepteur se concentre sur ce qui fait la qualité d'un plan ([voir la FAQ](FAQ.md#tracflux-peut-il-maider-à-construire-un-diagramme-de-feux-)).

### Reprendre les études DiagFeux

> ⚠️ **Fonctionnalité en objectif de développement.** L'importateur est construit à partir du schéma XML officiel et de la documentation de DiagFeux, et testé sur des jeux d'essai construits pour cela. Il **n'a pas encore été confronté à un fichier `.dfe` réel**. Si vous disposez d'un projet DiagFeux (même anonymisé) que vous pouvez partager, [ouvrez une issue](https://github.com/ThierryClm/TraCflux/issues) — cela accélérera directement la mise au point.

**DiagFeux**, le logiciel de conception de diagrammes de feux du CERTU (aujourd'hui Cerema), **n'est plus maintenu**. TraCflux permet d'importer ses projets (`.dfe`) — groupes et signaux, plans de fonctionnement et cycles, décalages, verts, matrices d’interverts, propriétés et trafics dont l’affectation aux groupes est certaine.

Les bureaux d'études et collectivités disposant d'anciennes études DiagFeux peuvent ainsi **les reprendre plutôt que de les ressaisir** : **Fichier → Importer → Projet DiagFeux (.dfe)**.

La méthode de calcul reste celle du *Guide des carrefours à feux* du CERTU (débit de saturation 1800 uvp/h par voie, méthode de Webster), commune aux deux outils.

## Mode présentation

L'application est conçue pour s'adapter aux contextes de **présentation devant un auditoire** — comités techniques, formations internes, validations devant un client ou échanges pédagogiques avec des élus.

En réunion comme en visio, détachez la fenêtre **Image du carrefour** : c'est elle seule que vous partagez ou posez sur un second écran. Pendant la simulation, les flèches changent de couleur (vert / orange / rouge) seconde par seconde, en suivant le cycle et l'effet des actions de micro-régulation activées.

L'auditoire ne voit que l'essentiel — le carrefour qui « vit » au rythme du cycle — pendant que vous gardez le contrôle complet sur votre écran de travail (diagramme, matrice, panneau de simulation, micro-régulation) et commentez en direct les actions que vous activez et leur effet sur la dynamique du carrefour.

Le survol fait le lien pendant que vous commentez. Posez la souris sur une flèche de la fenêtre partagée : la ligne du groupe s'allume dans votre diagramme, ainsi que sa ligne dans le formulaire et dans les données trafic. Survolez une ligne de votre diagramme : c'est la flèche correspondante qui s'allume sous les yeux de l'auditoire, entourée d'un halo. « Ce groupe-là, c'est cette flèche-là » se montre au lieu de se décrire.

## Fonctionnalités principales

### Module Diagramme de Feux

- Définition des groupes de feux (VL, TC, Cycliste, Piéton) avec durées vert/orange/rouge
- Matrice d'intervert avec détection automatique des conflits
- Diagramme temporel horizontal avec tête de lecture
- **Assistant de construction** — nouveau plan de feu vierge, chemin critique, cycle de Webster arrondi à la dizaine supérieure, pré-remplissage du diagramme et du phasage bulle, placement des groupes associés avec la source de chaque déduction, le tout appliqué en un clic ([en savoir plus](#assistant-de-construction-de-diagramme))
- **Multiprogrammation** — plans de feux multiples (PF) gérés par onglets : un même carrefour décliné en plusieurs programmes (pointe du matin, pointe du soir, heure creuse, nuit, événementiel…), chacun avec son cycle, ses durées de vert, ses offsets, sa matrice intervert et sa micro-régulation propres
- Table d'actions de micro-régulation par plan (escamotage, ouverture/fermeture anticipée, etc.)
- **Mode simulation** — les actions cochées se combinent et le diagramme se redessine sur le cycle recalculé, sans toucher au plan d'origine : les actions qui chevauchent la fin du cycle sont prises en compte, le vert escamotable est barré d'un bandeau hachuré, et survoler une action allume ses flèches dans l'image du carrefour
- **Scénarios de micro-régulation** — plusieurs combinaisons d'actions par plan de feu, chacune nommée et enregistrée avec le projet. La simulation en montre le cycle recalculé, les conflits restants et l'effet sur la capacité ; le dossier imprimé les compare dans un tableau par plan, puis détaille chaque scénario, actions retenues et écartées à l'appui ([voir la FAQ](FAQ.md#peut-on-construire-et-justifier-un-scénario-de-micro-régulation))
- Fond de plan personnalisable (photo aérienne, plan CAO, schéma au trait) avec flèches d'animation des groupes — optimisé automatiquement à l'import (redimensionnement + WebP) pour alléger le projet

### Capacité et diagnostic

- **Réserve de capacité** — panneau détachable : capacité offerte (uvp/h), degré de saturation, réserve, **temps d'attente moyen (Webster)** et file d'attente, courant par courant
- Synthèse « diagnostic carrefour » : courant dimensionnant et réserve globale
- **Capacité des plans de feu et scénarios** — plans de la journée, versions de diagramme et scénarios de micro-régulation côte à côte, à l'écran et au dossier imprimé
- Méthode conforme au *Guide des carrefours à feux* (débit de saturation 1800 uvp/h par voie)

### Interopérabilité

- **Import de projets DiagFeux (`.dfe`)** *(en cours de développement)* — reprise des études réalisées avec le logiciel du CERTU/Cerema (voir [Reprendre les études DiagFeux](#reprendre-les-études-diagfeux))
- Import Excel / CSV, export JSON
- Export PDF et PNG du diagramme, dossier d'impression complet, en A4 paysage ou portrait au choix ; l'impression se fait dans un onglet à part, sans figer l'application

### Module Onde verte

- Coordination de plusieurs carrefours sur un axe routier
- Visualisation espace-temps avec bandes passantes (sens montant et descendant)
- Réglage interactif des décalages, vitesses et plans de feux
- Synchronisation unidirectionnelle : rafraîchissement des données depuis les projets du module principal vers l'onde verte

### Transverse

- Thèmes (sombre, clair, haut contraste, ambre, daltonien, sépia, bleu nuit)
- **Détachement de fenêtres** — à partager en visio ou à poser sur un second écran : matrice, formulaire, propriétés, données trafic, conflits, réserve de capacité, conditions et variables de micro-régulation, remarques, image du carrefour, et **miroir du diagramme en lecture seule**. Les fenêtres détachées suivent le projet : elles se rouvrent à sa réouverture, ce qui suppose d'avoir autorisé les fenêtres contextuelles pour le site — les navigateurs n'en ouvrent qu'une par action de l'utilisateur ([voir la FAQ](FAQ.md#à-la-réouverture-dun-projet-mes-fenêtres-détachées-ne-reviennent-pas-toutes-pourquoi))
- Application installable (PWA), fonctionne hors ligne, avec bandeau « nouvelle version disponible »
- Commentaires et remarques du diagramme : **Afficher**, **Masquer** ou **Automatique** (seulement pour les plans de feu qui en ont), réglage enregistré avec le projet
- **Navigateurs** — Chrome et Edge ouvrent et enregistrent les projets dans le dossier de votre choix ; Firefox, Safari et Brave passent par le sélecteur de fichier classique pour ouvrir et par un téléchargement du `.json` pour enregistrer
- **Utilisable sur smartphone et tablette** — sur un écran étroit ou bas, la mise en page s'empile et la page défile latéralement pour dérouler tout le diagramme ; éprouvé sur le terrain pour consulter un plan, la saisie restant l'affaire d'un poste de travail ([voir la FAQ](FAQ.md#puis-je-lutiliser-sur-un-smartphone-ou-une-tablette))
- Rapport de diagnostic pour signalement de bug (local, sans envoi réseau)

## Développement

Pour travailler sur le code. L'usage courant ne demande rien de tout cela — voir [Essayer TraCflux](#essayer-tracflux).

Prérequis : [Node.js](https://nodejs.org/) 20.19 ou plus (22.12 ou plus pour la branche 22), exigé par Vite.

```bash
git clone https://github.com/ThierryClm/TraCflux.git
cd TraCflux
npm install
npm run dev
```

L'application s'ouvre à `http://localhost:3000`.

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement (rechargement à chaud) |
| `npm run build` | Build de production dans `dist/` ; régénère d'abord la FAQ et cette présentation (`docs:build`) |
| `npm run preview` | Aperçu local du build de production, à `http://localhost:4173` |
| `npm run serve` | Reconstruit `dist/`, démarre le serveur d'aperçu s'il ne tourne pas, puis **vérifie qu'il sert bien ce build** |
| `npm test` | Les tests (Vitest), en mode surveillance |
| `npm run test:run` | Les tests, une seule fois |
| `npm run test:coverage` | Les tests avec la mesure de couverture ; échoue sous les seuils fixés dans `vite.config.ts` |
| `npm run test:ui` | Les mêmes tests dans l'interface graphique de Vitest |
| `npm run types` | Vérification des types TypeScript, de l'application et des parcours (`e2e/`) |
| `npm run lint` | Analyse du code par Oxlint (`.oxlintrc.json`) : les erreurs bloquent l'intégration continue, les avertissements sont une dette à réduire |
| `npm run e2e` | Parcours réels (Playwright) sur la version compilée : ouvrir et sauvegarder, projet exemple, couleurs de la matrice, ajout de condition, fenêtre détachée, export PNG, dossier imprimé. Navigateurs : Chromium, Edge, Firefox et WebKit (le moteur de Safari), plus Brave s'il est installé (ou désigné par `BRAVE_PATH`). Première fois : `npx playwright install --with-deps chromium msedge firefox webkit`. Un seul navigateur : `npm run e2e -- --project=firefox` |
| `npm run docs:build` | Régénère la FAQ (`public/faq/`) et la présentation détaillée (`public/presentation/details.html`) à partir de `FAQ.md` et de ce README ; lancée automatiquement avant chaque build |
| `npm run check` | Rapport de santé des dépendances : vulnérabilités et versions obsolètes, celles qui atteignent le navigateur étant séparées de celles confinées à la chaîne de compilation |
| `npm run release` | Incrémente la version, met à jour `src/version.ts` et `package.json`, crée le commit et le tag (voir [VERSIONING.md](VERSIONING.md)) |

Le projet passant parfois plusieurs semaines sans modification, `npm run check` est la commande à lancer en reprenant : de nouvelles alertes de sécurité peuvent être apparues sans qu'une seule ligne de code ait bougé.

### Intégration continue

À chaque pull request vers `master`, GitHub vérifie les types, le lint, les tests avec leurs seuils de couverture et le build, puis joue les parcours dans les navigateurs. Une fusion dans `master` publie l'application sur [tracflux.com](https://tracflux.com) après avoir rejoué les tests.

Le poste du mainteneur (aperçu local de la PWA, dépannage du cache, lanceurs Windows, prévisualisation d'une branche) est décrit dans [DEVELOPPEMENT.md](DEVELOPPEMENT.md).

## Exemple

Un projet d'exemple est fourni dans le dossier [`examples/`](examples/). Ouvrez l'application, puis utilisez **Fichier → Ouvrir un projet** et sélectionnez `examples/Carrefour_exemple.json`.

## Architecture

Application React + TypeScript (strict) + Vite, état centralisé dans [`src/hooks/useTrafficLight.ts`](src/hooks/useTrafficLight.ts), découpé en sous-modules dans [`src/hooks/trafficLight/`](src/hooks/trafficLight/). Voir [`CLAUDE.md`](CLAUDE.md) pour les détails d'implémentation (structures de données, rendu du timeline, détection de conflits).

## Comptes utilisateurs

L'application embarque un système de comptes à 3 niveaux de permissions (lecture seule, modification partielle, modification totale), avec mots de passe hachés en SHA-256.

**Il est désactivé par défaut** : à l'ouverture, on entre directement dans l'application, sans écran de connexion. Il s'adresse aux postes partagés et s'active depuis **À propos → Utilisateurs → Activer les comptes**. Une fois activé, l'application demande une connexion à chaque ouverture ; on peut le désactiver au même endroit, les comptes créés étant conservés.

**Important — ce que ce système est, et n'est pas :**

- **Ce que c'est** : une convention de travail pour organiser le partage d'un poste entre plusieurs utilisateurs (par exemple un PC partagé en agence). Empêche les manipulations involontaires (un visiteur en mode lecture ne peut pas accidentellement écraser un projet).
- **Ce que ce n'est pas** : une protection cryptographiquement forte. L'application étant 100 % côté navigateur, sans serveur, n'importe qui ayant accès au poste peut techniquement contourner les comptes (DevTools, modification du code livré, etc.). Le code source étant publié sous licence AGPL v3, le mécanisme est de toute façon visible publiquement.

**Sécurité réelle des fichiers projet** : à assurer au niveau du système d'exploitation et du réseau local — droits NTFS / ACL sur le partage réseau, comptes Windows / Active Directory, permissions de dossier sur le serveur de fichiers. C'est ce niveau qui décide qui peut lire, écrire ou supprimer les `.json` exportés par l'application.

## Sécurité et limites connues

### Import Excel — fichiers d'origine externe

La bibliothèque utilisée pour lire les fichiers Excel (`xlsx` / SheetJS, version `0.18.5`) comporte deux vulnérabilités connues, sans correctif diffusé sur le registre npm officiel :

- **Prototype Pollution** ([GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6)) — CVSS 7.8
- **ReDoS** (Regular Expression Denial of Service, [GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9)) — CVSS 7.5

Les versions corrigées existent uniquement sur `cdn.sheetjs.com` (SheetJS a retiré son édition communautaire du registre npm en 2023).

**Recommandation utilisateur :** n'importer que des fichiers `.xls` / `.xlsx` d'**origine connue** (feuilles produites par vous ou par des collègues identifiés). Un fichier malveillant ouvert via l'import pourrait perturber l'onglet du navigateur.

**Note sur les macros :** la lecture se fait via une bibliothèque JavaScript côté navigateur, qui n'extrait que les **valeurs des cellules** et **n'exécute aucune macro (VBA)**. Le risque d'exécution de macro à l'ouverture (propre à Excel bureautique) n'existe pas ici. La vigilance porte donc sur l'**origine du fichier** (contenu potentiellement malformé), indépendamment de la présence ou non de macros.

**Évaluation du risque dans l'usage prévu :** faible. TraCflux est un outil **local mono-utilisateur** ; `xlsx` n'est sollicité qu'au moment où l'utilisateur sélectionne manuellement un fichier ([`src/utils/excelImporter.js`](src/utils/excelImporter.js)). Aucun risque pour le système d'exploitation, aucun risque pour les autres projets enregistrés. Seul vecteur résiduel : phishing ciblé.

**Décision actuelle :** statu quo tant que l'usage reste local. Une migration vers `xlsx-js-style`, `exceljs` ou la version corrigée hors-npm de SheetJS sera envisagée si l'app évolue vers un déploiement multi-utilisateurs.

## Questions fréquentes

Une [FAQ](FAQ.md) répond aux questions courantes (confidentialité des données, formats d'import/export, licence, partage de projets, etc.).

## Avec un agent IA

TraCflux est un outil de conception, et le concepteur, c'est vous. Un agent IA, par exemple un [agent Molted](https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design), peut s'en servir à votre demande, dans un navigateur, pour préparer et contrôler le travail.

**Ce qu'il apporte**

- Il reporte dans un projet les groupes, les trafics et les temps interverts que vous lui fournissez.
- Il lance l'assistant de conception, la détection des conflits et l'analyse du diagramme, puis vous résume les résultats.
- Il compare la capacité utilisée entre plusieurs plans de feux et scénarios.
- Il prépare le dossier imprimé.

**Ses limites**

- Il peut se tromper : mal lire un comptage ou un plan, inverser deux groupes, combler une donnée absente par une hypothèse.
- Il ne connaît pas le site : visibilité, usages réels, contraintes de l'exploitant.
- TraCflux contrôle le plan par rapport aux données saisies. Si un temps intervert est faux, l'absence de conflit ne prouve rien.
- Ni l'agent ni TraCflux ne certifient la conformité d'un plan à la réglementation.
- TraCflux garde vos projets sur votre poste, mais les fichiers que vous confiez à un agent en sortent. Vérifiez que vous pouvez les partager.

**Vous gardez la main**

Le phasage, les verts minimaux, les temps interverts, les priorités et les conditions de micro-régulation restent vos décisions. Demandez à l'agent la source de chaque valeur et la liste de ses hypothèses, puis relisez le projet dans TraCflux. Ce qu'il produit reste une ébauche tant qu'une personne compétente ne l'a pas vérifiée et validée.

## Services & accompagnement

Un service d'accompagnement à la conception de diagrammes de feux est **envisagé pour une étape ultérieure** du projet. L'idée : proposer, pour les carrefours complexes, une aide tirant parti des capacités combinées de gestion par phase et par groupe de feux qu'offre l'outil.

Deux modes de prestation sont pressentis — **assistance technique à la carte** ou **prise en charge complète du projet** à partir des données fournies par l'utilisateur — mais **cette offre n'est pas encore opérationnelle**.

*(Les modalités et coordonnées de contact seront précisées lorsque le service sera disponible.)*

## Journal des versions

Les évolutions notables sont consignées dans le [CHANGELOG](CHANGELOG.md). Le projet suit le [versionnage sémantique](VERSIONING.md).

## Contribuer

Les contributions sont les bienvenues. Pour un bug ou une suggestion, ouvrez une [issue GitHub](https://github.com/ThierryClm/TraCflux/issues). Pour proposer un patch, forkez puis ouvrez une pull request.

Un rapport de diagnostic peut être généré depuis l'app (**À propos → Rapport de diagnostic**) et joint à une issue pour faciliter le débogage.

## Licence

Ce projet est distribué sous licence **GNU Affero General Public License v3.0 ou ultérieure** (AGPL-3.0-or-later). Voir le fichier [`LICENSE`](LICENSE) pour le texte complet.

En résumé :
- Vous pouvez utiliser, modifier et redistribuer le logiciel.
- Si vous distribuez une version modifiée (y compris en la rendant accessible sur un réseau), vous devez publier le code source correspondant sous la même licence.
- Aucune garantie n'est fournie.

© 2026 Thierry Colmon
