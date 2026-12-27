# Atelier 3D

<p align="center"><img src="branding/logo-banniere.png" alt="Atelier 3D — Bibliothèque d’impression" width="760"></p>

**Votre bibliothèque locale de fichiers d’impression 3D.** Atelier 3D parcourt les dossiers que vous lui indiquez, affiche des aperçus 3D réels de vos modèles et vous laisse les regrouper en projets — sans jamais déplacer, renommer ni supprimer vos fichiers.

![Bibliothèque Atelier 3D](docs/captures/bibliotheque.png)

## Ce que vous pouvez faire

- **Surveiller vos dossiers** : ajoutez un ou plusieurs dossiers locaux (ou réseau), choisissez d’inclure ou non les sous-dossiers. La bibliothèque se met à jour automatiquement.
- **Tout voir d’un coup d’œil** : grille de modèles avec vignettes 3D générées à partir de vos propres fichiers, format, taille, date, dossier d’origine et appartenance aux projets.
- **Grandes bibliothèques sans ralentissement** : la grille est paginée par 48 modèles (Précédent / Suivant), les vignettes ne sont générées que pour les fiches visibles, et les fichiers très volumineux affichent un substitut au lieu d’être analysés en arrière-plan.
- **Rechercher, filtrer, trier** : recherche par nom, dossier ou format (accents ignorés), filtres STL / OBJ / 3MF / PLY / GLB / GLTF, tri par date, nom ou taille.
- **Visualiser en grand** : aperçu 3D interactif (pivoter, zoomer, déplacer), matières d’aperçu, mode fil de fer, rotation automatique, cadrage automatique et mode agrandi. Les dimensions et le nombre de facettes sont calculés à partir du modèle.
- **Créer des projets** : regroupez les modèles d’une même idée, d’un client ou d’une prochaine impression. Un modèle peut appartenir à plusieurs projets.
- **Ajouter des modèles à un projet de trois façons** :
  1. en cochant le projet dans l’inspecteur du modèle ;
  2. avec le bouton **Ajouter des fichiers** dans un projet (sélection multiple, filtre, tout sélectionner) ;
  3. en **glissant-déposant** une fiche de modèle sur un projet dans la barre latérale.
- **Gérer sans risque** : retirer un dossier, un projet ou un modèle d’un projet ne supprime **jamais** de fichier sur le disque. La suppression d’un projet n’efface que le regroupement.
- **Ouvrir ou retrouver un fichier** : bouton **Ouvrir** (application associée à Windows) et **Voir dans le dossier** (Explorateur).

| Projets | Détail d’un projet |
| --- | --- |
| ![Projets](docs/captures/projects.png) | ![Détail d’un projet](docs/captures/project-detail.png) |

| Aperçu agrandi | Nouveau projet |
| --- | --- |
| ![Aperçu agrandi](docs/captures/viewer-expanded.png) | ![Nouveau projet](docs/captures/modal-project.png) |

| Ajouter un dossier | Ajouter des fichiers |
| --- | --- |
| ![Ajouter un dossier](docs/captures/modal-folder.png) | ![Ajouter des fichiers](docs/captures/modal-add-files.png) |

## Identité visuelle — « Le A stratifié »

![Planche d’identité Atelier 3D](branding/planche-identite.png)

Le logo représente un **A majuscule en volume**, strié de 18 couches comme une pièce imprimée en 3D, dans un relief terre cuite. Il se décline en icône d’application sur fond forêt, en symbole autonome et en logo horizontal clair/sombre. Tous les fichiers SVG, PNG, les icônes Windows `.ico`, la bannière et la planche sont dans [`branding/`](branding/README.md), avec le détail de la palette, des typographies et des règles d’usage. Pour appliquer l’icône à un raccourci Windows : `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\creer-raccourci.ps1 -Bureau` (ou choisir manuellement `branding\windows\atelier3d.ico` dans les propriétés du raccourci).

## Démarrage rapide

> Prérequis : **Node.js 20 ou supérieur** (déjà installé sur ce poste). Aucun compte, aucun service en ligne, aucune donnée envoyée sur Internet.

1. Double-cliquez sur **`Lancer Atelier 3D.bat`**.
2. Une fenêtre de journal s’ouvre et l’application se lance dans une fenêtre Chrome/Edge dédiée (ou dans votre navigateur par défaut).
3. Au premier lancement, Atelier 3D installe un dossier **Échantillons** avec six modèles de démonstration et trois projets pour découvrir l’interface.
4. Cliquez sur **Ajouter un dossier** (ou sur le **+** de la section *Accès rapide*), choisissez votre dossier de modèles 3D, puis validez.

L’interface est également accessible à l’adresse **http://127.0.0.1:4317** tant que le serveur local est ouvert. Laissez la fenêtre du journal ouverte ; `Ctrl+C` ou sa fermeture arrête le serveur. Si Atelier 3D est déjà lancé, un nouveau lancement réutilise le serveur existant.

Pour partir d’un dossier vierge : retirez le dossier **Échantillons** depuis l’onglet **Dossiers**. Vos éventuels projets créés sont conservés, mais leurs liens vers les modèles de démonstration sont retirés. Pour restaurer la démonstration, utilisez **Charger les modèles de démonstration** sur l’écran d’accueil vide.

### En ligne de commande

```powershell
npm install
npm run build
npm start              # démarre sur http://127.0.0.1:4317 et ouvre la fenêtre
node server.js --no-open --port 4317 --data-dir .\data
```

Autres scripts :

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur Vite avec rechargement à chaud (lancer `node server.js --no-open` en parallèle pour l’API). |
| `npm run build` | Compile l’interface dans `dist/`. |
| `npm run samples` | Régénère les six modèles de démonstration procéduraux dans `echantillons/`. |
| `npm run logo:svg` | Régénère les logos vectoriels, le favicon et le symbole intégré à l’interface. |
| `npm run logo:png` | Exporte les PNG, la bannière et la planche d’identité (Chrome requis). |
| `npm run logo:ico` | Assemble les icônes Windows multi-tailles `.ico` à partir des PNG. |
| `npm run test:api` | 89 vérifications d’intégration de l’API (serveur réel, données jetables). |
| `npm run test:e2e` | 94 vérifications de bout en bout dans Chrome headless (parcours complets). |

## Formats pris en charge

| Format | Extension | Aperçu | Remarques |
| --- | --- | --- | --- |
| STL | `.stl` | Oui | Binaire ou ASCII. Lissage respectueux des arêtes vives. |
| OBJ | `.obj` | Oui | Géométrie uniquement (les matériaux et textures ne sont pas repris dans l’aperçu). |
| 3MF | `.3mf` | Oui | Maillages du cœur 3MF ; les couleurs d’origine sont remplacées par la matière d’aperçu. |
| PLY | `.ply` | Oui | Maillages et nuages de points. |
| GLB | `.glb` | Oui | glTF binaire. |
| glTF | `.gltf` | Oui | Fichiers autonomes avec ressources intégrées (les ressources externes ne sont pas chargées). |

- Les extensions sont reconnues sans tenir compte de la casse (`.STL`, `.3mf`, etc.).
- Les fichiers sont indexés dans les dossiers surveillés et leurs sous-dossiers (hors dossiers cachés et `node_modules`).
- **Unités et orientation** : STL, OBJ, 3MF et PLY sont supposés en millimètres avec l’axe Z vers le haut ; GLB/glTF suit la convention Y vers le haut. Les dimensions affichées sont celles du fichier, sans conversion d’unité.
- Les formats de CAO natifs (STEP, IGES, FCStd…), les G-code, images et archives ne sont pas indexés. Les convertir en STL, 3MF ou OBJ les rend visibles dans Atelier 3D.

## Utilisation détaillée

### Dossiers

- **Ajouter un dossier** : saisissez ou collez un chemin local, un chemin UNC (`\\serveur\partage`) ou utilisez `%USERPROFILE%`. Le bouton **Parcourir…** ouvre un **explorateur de dossiers intégré à l’application** (aucune fenêtre Windows séparée) :
  1. cliquez sur un emplacement rapide (Accueil, Bureau, Documents, Téléchargements, Images, OneDrive) ou sur un disque ;
  2. ouvrez les sous-dossiers par simple clic, ou remontez d’un niveau avec la flèche ↑ ou `Retour` ;
  3. cliquez sur **Choisir ce dossier** : le chemin est reporté dans le formulaire, avec l’option *Inclure les sous-dossiers* conservée, puis validez avec **Ajouter le dossier**.
  - Si le chemin saisi au départ est introuvable, l’explorateur s’ouvre sur un dossier accessible en l’indiquant clairement. Échap ou **Retour** revient au formulaire sans perdre la saisie.
- **Sous-dossiers inclus** : activez ou désactivez l’analyse récursive dossier par dossier depuis l’onglet **Dossiers**.
- **Voir les modèles** : ouvre la bibliothèque filtrée sur ce dossier. Un clic sur un dossier dans *Accès rapide* filtre la bibliothèque ; un second clic retire le filtre.
- **Retirer** : retire le dossier de la surveillance et ses modèles de la bibliothèque et des projets. **Aucun fichier n’est supprimé du disque.**
- Un dossier momentanément introuvable (disque débranché, dossier renommé) est signalé et peut être retiré sans risque.

### Bibliothèque et aperçu 3D

- Cliquez sur une fiche pour l’afficher dans l’inspecteur à droite. Le modèle est recentré et cadré automatiquement.
- **Souris** : glisser pour pivoter, molette pour zoomer, clic droit ou `Ctrl` + glisser pour déplacer.
- **Matières** : Argile, Céladon, Ambre, Givre, Ivoire (pastilles sous l’aperçu). L’aperçu est monochrome, indépendamment des couleurs d’origine du fichier.
- **Commandes** : fil de fer, rotation automatique, **Recentrer**, et **Agrandir** l’aperçu (bouton en haut à droite de la visionneuse ou `Échap` pour fermer).
- **Raccourcis clavier** : `Ctrl+K` (ou `/`) place le focus dans la recherche ; `Échap` efface la recherche ou ferme l’aperçu agrandi / la modale ouverte.
- La recherche et les filtres de format s’appliquent immédiatement. Les compteurs par format reflètent le périmètre affiché.
- **Pagination** : au-delà de 48 résultats, une barre indique la plage affichée (par exemple « 1–48 sur 14 624 modèles ») et propose **Précédent / Suivant** en haut et en bas de la grille. Changer de page sélectionne le premier modèle de la nouvelle page. Toute recherche, tout filtre ou changement de tri revient automatiquement à la première page ; les pages suivantes sont accessibles par les boutons de pagination.

### Projets

- Créez un projet avec un nom, une description facultative et une couleur parmi sept teintes.
- Dans l’inspecteur d’un modèle, la section **Ranger dans un projet** permet de l’ajouter ou de le retirer d’un ou plusieurs projets. Le bouton **Nouveau projet** crée un projet et y ajoute immédiatement le modèle en cours.
- Dans un projet, **Ajouter des fichiers** propose les modèles de la bibliothèque qui n’y sont pas encore. La recherche interne filtre la liste ; **Tout sélectionner** ne sélectionne que les lignes visibles.
- Le bouton en croix sur une fiche d’un projet (au survol) retire le modèle du projet sans toucher au fichier.
- La suppression d’un projet est confirmée dans une modale et n’efface aucun fichier.

### Mises à jour automatiques

Le serveur réanalyse les dossiers à la demande. L’interface vérifie régulièrement une **révision légère** (sans retransférer la liste complète des fichiers) : toutes les 5 secondes pour une bibliothèque courante, environ toutes les 15 secondes au-delà de 3 000 modèles pour laisser le disque et le navigateur respirer. Un fichier ajouté, modifié ou supprimé dans un dossier surveillé apparaît ou disparaît sans redémarrage. Le bouton d’actualisation (barre supérieure ou carte *Surveillance active*) force une analyse immédiate. Les vignettes sont invalidées automatiquement quand un fichier change (clé = identifiant + date de modification + taille).

### Vignettes et fichiers volumineux

- Les vignettes sont générées à la demande, uniquement pour les fiches qui approchent de la zone visible, puis mises en cache PNG côté serveur.
- Au-delà de **30 Mo**, une fiche affiche un substitut « Fichier volumineux » : le fichier n’est pas chargé en arrière-plan. Cliquez dessus pour l’afficher dans l’aperçu 3D interactif.
- Au-delà de **300 Mo**, l’aperçu 3D interactif est désactivé par sécurité avec un message explicite ; le fichier reste visible dans la bibliothèque et peut être ouvert dans votre logiciel d’impression via **Ouvrir**.
- Un fichier 3MF d’impression contenant des données de tranchage (par exemple `*.gcode.3mf`) peut ne pas être lisible par le moteur d’aperçu : sa fiche affiche alors « Aperçu indisponible », sans bloquer le reste de la bibliothèque.

## Données et confidentialité

- Tout fonctionne **localement** : le serveur écoute uniquement sur `127.0.0.1`. Aucune télémétrie, aucun appel réseau sortant n’est effectué par l’application.
- Les fichiers 3D restent dans vos dossiers. Atelier 3D ne fait que les lire pour l’analyse et l’aperçu.
- Les projets, la liste des dossiers et les réglages sont enregistrés dans `data/store.json`.
- Les vignettes PNG sont mises en cache dans `data/thumbnails/` (supprimables sans risque, elles seront régénérées).
- Le dossier de données est configurable avec `--data-dir` ou la variable `ATELIER3D_DATA_DIR`. Supprimer entièrement `data/` remet l’application dans son état de premier lancement.

## Architecture

```
Atelier3D/
├─ Lancer Atelier 3D.bat        lanceur Windows (double-clic)
├─ server.js                    serveur HTTP local, API, scan, stockage, explorateur de dossiers, actions Windows
├─ shared/catalog.js            formats, matières, couleurs (partagé serveur/interface)
├─ src/
│  ├─ main.js                   état, événements, navigation, modales
│  ├─ templates.js              gabarits HTML (bibliothèque, projets, dossiers, inspecteur…)
│  ├─ styles.css                design complet, animations, responsive
│  ├─ icons.js / utils.js       icônes SVG et utilitaires de formatage
│  ├─ logo-mark.generated.js    symbole « A stratifié » injecté dans l’interface
│  ├─ thumbnails.js             rendu hors écran + file d’attente des vignettes
│  └─ viewer/
│     ├─ modelLoader.js         chargement STL/OBJ/3MF/PLY/GLB/GLTF, orientation, statistiques
│     ├─ ModelViewer.js         visionneuse Three.js (caméra orbitale, matières, ombres)
├─ echantillons/                six modèles de démonstration (générés par tools/)
├─ branding/                    identité visuelle : SVG, PNG, planche, bannière, guide
├─ tools/                       générateurs des échantillons et du logo, export PNG
├─ tests/                       tests API, E2E, contrôle grande bibliothèque, captures
├─ docs/captures/               captures d’écran de cette documentation
├─ dist/                        interface compilée servie par server.js
└─ data/                         créé au premier lancement (projets + vignettes)
```

Le serveur n’a **aucune dépendance npm à l’exécution** : uniquement les modules natifs de Node.js. Les dépendances de développement servent à compiler l’interface (Vite, Three.js, polices) et aux tests (Playwright pilotant le Chrome installé).

### API locale (résumé)

| Méthode | Chemin | Rôle |
| --- | --- | --- |
| `GET` | `/api/health` | état et identité du serveur |
| `GET` | `/api/state` | état complet : dossiers, fichiers, projets, statistiques |
| `GET` | `/api/revision` | révision et date d’analyse seules (synchronisation légère) |
| `POST` | `/api/refresh` | réanalyse immédiate des dossiers |
| `POST` | `/api/folders` | ajouter un dossier (`{ path, recursive }`) |
| `PATCH` / `DELETE` | `/api/folders/:id` | modifier l’analyse récursive / retirer le dossier |
| `GET` | `/api/fs/list?path=…` | lister les sous-dossiers, emplacements rapides et disques pour l’explorateur intégré |
| `POST` | `/api/demo` | réinstaller les modèles et projets de démonstration |
| `POST` | `/api/projects` | créer un projet |
| `PATCH` / `DELETE` | `/api/projects/:id` | modifier / supprimer un projet |
| `POST` | `/api/projects/:id/files` | ajouter des modèles (`{ fileIds: [...] }`) |
| `DELETE` | `/api/projects/:id/files/:fileId` | retirer un modèle du projet |
| `GET` | `/api/files/:id/content` | flux brut du modèle (mis en cache par le navigateur) |
| `GET` / `POST` | `/api/files/:id/thumb` | lire / enregistrer la vignette PNG |
| `POST` | `/api/files/:id/open` | ouvrir le fichier ou le révéler dans l’Explorateur (`{ mode }`) |

## Tests et vérifications

```powershell
npm run test:api     # 89 vérifications : validation, scan, formats, vignettes, projets, persistance
npm run test:e2e     # 94 vérifications : parcours réel dans Chrome headless
node tests/large-check.mjs http://127.0.0.1:4317   # contrôle lecture seule d’une grande bibliothèque réelle
```

Les tests créent leurs propres données temporaires et les suppriment à la fin. Le test E2E couvre notamment : premier lancement, recherche, filtres, tris, états vides, chargement réel des six formats, matière, fil de fer, rotation, aperçu agrandi, création/édition/suppression de projets, ajout multiple, cases d’appartenance, retrait rapide, glisser-déposer, ajout de dossier (validation vide/invalide, explorateur intégré avec navigation réelle, emplacement rapide, Retour, choix du dossier, bascule sous-dossiers), retrait sans suppression disque, restauration de la démonstration, et pagination sur une bibliothèque de 60 modèles (48 fichesmaximum dans le DOM, page suivante, retour, recherche qui réinitialise la pagination). Il vérifie aussi l’absence d’erreur JavaScript inattendue.

Le script `tests/large-check.mjs` a été exécuté sur une bibliothèque réelle de **14 624 modèles (190 Go)** : 48 fiches rendues sur 305 pages, filtre par dossier et recherche ciblée fonctionnels, chargement d’un modèle 3MF réel de 41 052 facettes, sans erreur JavaScript.

- Les navigateurs pilotés sont ceux installés sur le poste (Chrome par défaut). Définissez `CHROME_PATH` si Chrome est installé ailleurs.
- Les captures de contrôle sont dans `tests/captures/`. Les captures finales de cette documentation sont dans `docs/captures/`.
- Les tests ont été exécutés avec succès sur Node.js 24.19, Chrome 159 (mode headless, WebGL logiciel) sous Windows.

## Partager l’application

### À un ami : l’archive prête à envoyer

Une archive autonome est fournie à côté du dossier de l’application : **`Partage/Atelier3D-v1.0.0.zip`**. Elle contient le code, l’interface déjà compilée (`dist/`), les modèles de démonstration, la documentation et les tests — **sans** `node_modules`, sans `data/` et sans les captures contenant des informations personnelles.

1. Envoyez le fichier ZIP (OneDrive, e-mail, clé USB…).
2. Votre ami installe **Node.js 20 ou supérieur** depuis [nodejs.org](https://nodejs.org) s’il ne l’a pas déjà, puis décompresse l’archive.
3. Il double-clique sur **`Lancer Atelier 3D.bat`**. Aucun `npm install` n’est nécessaire : le serveur n’a aucune dépendance à l’exécution et l’interface compilée est déjà présente.
4. Il ajoute ensuite ses propres dossiers de modèles 3D. L’application fonctionne entièrement hors ligne.

> Windows est requis pour le lanceur `.bat`, les actions **Ouvrir** / **Voir dans le dossier** et les chemins de lecteurs. Node.js est la seule dépendance à installer.

Pour refaire l’archive soi-même, incluez `Lancer Atelier 3D.bat`, `server.js`, `dist/`, `shared/`, `src/`, `public/`, `branding/`, `tools/`, `echantillons/`, `tests/*.mjs`, `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `README.md`, `.gitignore` et les captures de démonstration sûres de `docs/captures/`. Excluez impérativement `data/`, `node_modules/`, `.npm-cache/`, `tests/captures/`, `tests/.tmp-*/`, `tests/e2e-tmp/`, `docs/captures/grande-bibliotheque.png`, `docs/captures/modal-browser.png`, `docs/captures/folders.png` et `docs/captures/library-pawn.png`.

### Sur GitHub

GitHub sert à partager le **code source**. L’application ne peut pas tourner directement sur GitHub Pages : elle a besoin d’un serveur Node.js local pour lire les dossiers du disque. Les personnes qui récupèrent le dépôt lancent l’application avec `Lancer Atelier 3D.bat` (ou `npm start`).

Le dépôt est prêt : `dist/` est volontairement versionné pour qu’un clone fonctionne immédiatement, et `.gitignore` exclut `data/`, `node_modules/`, les caches, les données temporaires de test et les captures personnelles. **Ne publiez jamais `data/`** : il contient vos chemins locaux, vos projets, la liste de vos dossiers et les vignettes de vos modèles.

#### Méthode simple : GitHub Desktop (sans ligne de commande)

1. Installez [GitHub Desktop](https://desktop.github.com) et connectez-vous à votre compte GitHub.
2. **File → Add Local Repository…**, choisissez le dossier `Atelier3D`.
3. GitHub Desktop propose de créer un dépôt local : acceptez. Vérifiez que `data/`, `node_modules/` et les captures personnelles ne figurent pas dans les fichiers à valider (ils sont normalement ignorés).
4. Renseignez le résumé de commit `Atelier 3D 1.0.0`, cliquez sur **Commit to main**, puis sur **Publish repository**.
5. Cochez ou décochez **Keep this code private** selon que vous voulez un dépôt privé (invitez alors votre ami via *Settings → Collaborators*) ou public.
6. Pour offrir un téléchargement sans Git, créez une **Release** (`v1.0.0`) et joignez-y `Atelier3D-v1.0.0.zip`.

#### Méthode en ligne de commande (Git pour Windows)

Après avoir installé [Git pour Windows](https://git-scm.com/download/win) et créé un dépôt vide sur GitHub (sans README ni licence, pour éviter un conflit) :

```powershell
cd "C:\chemin\vers\Atelier3D"
git init
git branch -M main
git add .
git status              # vérifiez qu'aucun data/, node_modules/ ni capture perso n'apparaît
git commit -m "Atelier 3D 1.0.0"
git remote add origin https://github.com/VOTRE-COMPTE/atelier-3d.git
git push -u origin main
```

Remplacez `VOTRE-COMPTE` par votre identifiant GitHub. Sans licence explicite, le code reste « tous droits réservés » ; ajoutez un fichier `LICENSE` (par exemple MIT) si vous souhaitez autoriser la réutilisation et la modification.

## Dépannage

| Symptôme | Piste |
| --- | --- |
| Le lanceur indique que Node.js est introuvable | Installez Node.js 20+ depuis le site officiel, puis relancez le `.bat`. |
| Le port 4317 est occupé | Atelier 3D tente automatiquement les ports suivants (4318…). Si un Atelier 3D y tourne déjà, il ouvre simplement une nouvelle fenêtre sur l’instance existante. |
| L’aperçu reste noir / « WebGL indisponible » | Activez l’accélération matérielle dans Chrome/Edge ou utilisez un navigateur récent. Les vignettes affichent alors un substitut et le reste de l’application demeure utilisable. |
| Un modèle affiche « Aperçu impossible » | Le fichier est peut-être corrompu ou utilise une variante non prise en charge. Le bouton **Réessayer** relance le chargement ; le reste de la bibliothèque n’est pas affecté. |
| Un dossier ajouté affiche 0 modèle | Vérifiez que les extensions font partie de la liste prise en charge et que **Sous-dossiers inclus** est activé si besoin, puis cliquez sur **Actualiser**. |
| **Parcourir…** n’ouvre rien | Vérifiez que la fenêtre affiche bien la version avec l’explorateur intégré (rechargez avec `Ctrl+R` ou relancez le lanceur). Vous pouvez aussi saisir ou coller directement le chemin dans le champ. |
| La bibliothèque semble lente avec des dizaines de milliers de fichiers | Utilisez la recherche, les filtres de format et le filtre par dossier ; la grille est déjà limitée à 48 fiches par page. Les fichiers de plus de 30 Mo ne sont volontairement pas prévisualisés en vignette. |
| Repartir de zéro | Retirez les dossiers depuis l’onglet **Dossiers**, supprimez les projets souhaités, ou fermez le serveur et supprimez le dossier `data/`. |

## Limites connues

- L’aperçu 3D est destiné à la visualisation rapide : ce n’est pas un slicer. Atelier 3D n’analyse pas la manifoldité, les surplombs, les supports ou les réglages d’impression.
- Les textures et couleurs d’origine (OBJ/MTL, 3MF, glTF) ne sont pas rendues ; une matière d’aperçu unique est appliquée.
- Les très gros modèles (plusieurs centaines de milliers de facettes) peuvent demander quelques secondes de chargement ; les STL de plus de 180 000 triangles ne sont pas lissés. Les fichiers de plus de 300 Mo ne sont pas ouverts dans l’aperçu 3D interactif.
- Les vignettes automatiques sont limitées aux fichiers de 30 Mo ou moins ; au-delà, l’aperçu se fait à la sélection.
- glTF avec ressources externes (`.bin`, textures) : utiliser GLB ou un glTF à ressources intégrées.
- L’interface est pensée d’abord pour un écran de bureau (≥ 1 280 px de large). Entre 980 et 1 180 px, la barre latérale se réduit en rail d’icônes ; en dessous de 760 px, l’inspecteur est masqué.

---

Atelier 3D 1.0.0 — conçu pour garder vos fichiers là où ils sont.
