# Atelier 3D — identité visuelle

![Planche d’identité Atelier 3D](planche-identite.png)

## Le concept : « Le A stratifié »

Le symbole est un **A majuscule en volume**, construit comme une pièce sortie d’une imprimante 3D :

- **Un A** : l’initiale de l’atelier, immédiatement lisible, y compris en favicon.
- **18 stries horizontales** : elles rappellent les couches déposées par la buse et donnent sa matière au monogramme.
- **Un relief terre cuite** : une extrusion dégradée du pêche vers le brun profond projette le A dans le volume.
- **Un écrin forêt** : l’icône d’application installe le symbole sur un carré aux coins très arrondis, avec un halo terre cuite et des orbites discrètes.

L’ensemble reprend la palette et les typographies de l’interface : papier chaud, encre forêt, terre cuite, Bricolage Grotesque et IBM Plex Mono.

## Fichiers livrés

### Sources vectorielles (SVG)

| Fichier | Usage |
| --- | --- |
| `logo-app.svg` | Icône d’application : carré forêt arrondi + symbole. Utilisée comme favicon et pour les icônes web. |
| `logo-marque.svg` | Symbole seul, fond transparent, recadré au plus juste. |
| `logo-horizontal.svg` | Verrouillage horizontal pour fonds clairs : symbole + « atelier » + pastille « 3D » + signature. |
| `logo-horizontal-inverse.svg` | Même verrouillage pour fonds sombres : texte craie, signature sauge. |

Les verrouillages horizontaux embarquent leurs polices (Bricolage Grotesque et IBM Plex Mono) en base64 : ils s’affichent correctement dans un navigateur sans installer de police. Pour Illustrator, Figma ou InDesign, utilisez les PNG haute résolution ou les polices du projet.

### Exports PNG (`branding/png/`)

| Fichier | Dimensions |
| --- | --- |
| `atelier3d-icone-1024.png`, `-512`, `-256`, `-192`, `-128`, `-64`, `-48`, `-32`, `-24`, `-16` | Icône d’application, coins transparents |
| `atelier3d-logo-horizontal-clair.png` | 1436 × 504, fond transparent |
| `atelier3d-logo-horizontal-sombre.png` | 1436 × 504, fond transparent |
| `atelier3d-marque.png` | 1024 × 1024, fond transparent |
| `atelier3d-marque-16.png` … `atelier3d-marque-256.png` | Symbole seul aux tailles natives, fond transparent |

### Documents de présentation

- `planche-identite.png` — planche complète : concept, verrouillages, icône, palette, typographies.
- `logo-banniere.png` — bandeau 1600 × 560 pour README, GitHub ou présentation.

### Icônes Windows (`branding/windows/`)

| Fichier | Usage |
| --- | --- |
| `atelier3d.ico` | **Icône recommandée pour les raccourcis Windows** : carré forêt arrondi + A terre cuite, 7 tailles natives (16, 24, 32, 48, 64, 128, 256 px). |
| `atelier3d-marque.ico` | Variante fond transparent avec le symbole seul, pour un raccourci sur fond clair ou une barre des tâches sombre. |

Windows n’accepte ni SVG ni PNG dans **Propriétés du raccourci → Changer d’icône** : il faut choisir un fichier `.ico`.

#### Changer l’icône manuellement

1. Clic droit sur le raccourci → **Propriétés** → onglet **Raccourci** → **Changer d’icône…**
2. **Parcourir…** puis sélectionnez `branding\windows\atelier3d.ico` (ou `atelier3d-marque.ico`).
3. Validez avec **OK**, puis **Appliquer**.
4. Si le raccourci est épinglé à la barre des tâches, désépinglez-le puis réépinglez-le pour actualiser l’icône.

#### Créer ou mettre à jour automatiquement

Le script fourni met à jour l’icône de tous les raccourcis du Bureau qui pointent vers `Lancer Atelier 3D.bat` et crée `Atelier 3D.lnk` dans le dossier de l’application :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\creer-raccourci.ps1
```

Ajoutez `-Bureau` pour créer en plus un raccourci propre **`Atelier 3D.lnk`** sur le Bureau :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\creer-raccourci.ps1 -Bureau
```

Le raccourci local `Atelier 3D.lnk` contient des chemins absolus : il n’est pas inclus dans l’archive de partage ni dans Git. Chaque personne crée le sien avec le script ci-dessus.

## Palette

| Couleur | Hex | Rôle |
| --- | --- | --- |
| Forêt | `#14231E` | Encre principale, fonds sombres, icône |
| Forêt profond | `#0B1512` | Fond profond de l’icône |
| Terre cuite | `#E86F42` | Accent principal, relief du symbole, pastille 3D |
| Pêche | `#FFC491` | Lumière du dégradé, héros de la palette |
| Craie | `#F7F1E6` | Texte sur fond sombre |
| Papier | `#F3F0E9` | Fond général de l’application et des planches |
| Céladon | `#79B49D` | Accent secondaire (matières, succès) |

Dégradé du symbole : `#FFD3AA → #FBA26F → #F07B4B → #D95A30`. Relief : `#D2572E → #6E2611`.

## Typographies

- **Bricolage Grotesque** (variable, 650 pour la signature et les titres) — le « atelier » de la marque, les grands titres de l’interface.
- **Manrope** (variable) — textes courants et interface.
- **IBM Plex Mono** (500) — signature « BIBLIOTHÈQUE D’IMPRESSION 3D », étiquettes techniques, compteurs et données de l’inspecteur.

Les polices sont fournies par les paquets `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/manrope` et `@fontsource/ibm-plex-mono` (licences OFL).

## Règles d’usage

- **Zone de respiration** : laissez au moins la largeur d’une jambe du A (environ 60 px à l’échelle 512) autour du symbole ou du verrouillage.
- **Taille minimale** : 24 px pour l’icône d’application, 32 px pour le symbole seul, 160 px de large pour le logo horizontal.
- **Fonds clairs** : utilisez `logo-horizontal.svg`. **Fonds sombres** : utilisez `logo-horizontal-inverse.svg`. Ne posez pas la version claire sur un fond forêt.
- **Ne pas** déformer, incliner, ajouter d’ombre portée lourde, changer la couleur de la pastille « 3D », ni recomposer le mot « atelier » dans une autre police.
- **Monochrome** (gravure, tampon) : utilisez le symbole seul en aplat forêt ou craie ; les stries peuvent être omises en dessous de 16 px.
- **Favicon** : `public/favicon.svg` est une copie de `logo-app.svg` ; `public/icone-192.png` est généré par l’export.

## Intégration dans l’application

- La barre latérale affiche le symbole recadré via `src/logo-mark.generated.js`, injecté par `src/icons.js`.
- `public/favicon.svg` et `public/icone-192.png` habillent l’onglet et la fenêtre Chrome.
- Le mot « atelier » et la pastille « 3D » de la barre latérale restent du texte HTML pour suivre la police et les tailles de l’interface.

## Régénérer les fichiers

```powershell
npm run logo:svg     # régénère les SVG, le favicon et le symbole de l’interface
npm run logo:png     # exporte les PNG, la bannière et la planche (Chrome requis)
npm run logo:ico     # assemble les fichiers .ico multi-tailles à partir des PNG
npm run build        # recompile l’interface avec le nouveau favicon / symbole
```

Le générateur se trouve dans `tools/generer-logo.mjs`, l’export dans `tools/exporter-logo.mjs`, l’assembleur `.ico` dans `tools/generer-ico.mjs` et le créateur de raccourci dans `tools/creer-raccourci.ps1`. Les identifiants de dégradés sont préfixés pour éviter toute collision lorsque plusieurs logos sont intégrés dans une même page.
