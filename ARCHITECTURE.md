# Architecture de G.E.N.I.S

## Choix techniques (décidés, justifiés)

| Sujet | Choix | Pourquoi |
|---|---|---|
| Interface | **JavaScript natif, modules ES, sans build** | Les modules applicatifs restent principalement à la racine et GitHub Pages sert directement le dépôt, sans étape de build. Les ressources qui gagnent à être regroupées peuvent utiliser des sous-dossiers (par exemple `models/` pour les fichiers 3D). React/Vite/TypeScript imposeraient un build sans bénéfice nécessaire à cette application. |
| Application | **PWA** (manifest + service worker) | Une base pour Windows, macOS, Linux, iOS, Android ; installable ; hors ligne partiel. |
| Backend | **Un Cloudflare Worker** (`worker.js`, sans dépendance) | Il faut un endroit pour les secrets, OAuth et les appels refusant le navigateur (CORS). Gratuit, collable dans l'éditeur Cloudflare, ou `wrangler deploy`. Séparation nette : **frontend = GitHub Pages, backend = Worker**. |
| Stockage | **IndexedDB** + cache mémoire synchrone, coffre **AES-GCM** pour les secrets | Plus de 5 Mo (localStorage), lectures synchrones dans l'interface, écritures différées. |
| Voix | **Web Speech API** + moteur neuronal serveur interchangeable | Gratuit et immédiat ; la voix neuronale (OpenAI/ElevenLabs) apporte l'expressivité. Le moteur se change en une fonction (`tts.js › pickEngine`). |
| Bureau | **PWA installable, pas d'Electron/Tauri** | Même code sur ordinateur, téléphone et tablette ; fenêtre dédiée, icône sur le bureau, barre de titre intégrée (`window-controls-overlay`), mises à jour automatiques. Caméra, micro, WebGL et WebAssembly y sont aussi performants qu'en natif. Une app native ajouterait une surface d'attaque (Node.js, système de fichiers) et des binaires à signer, sans gain fonctionnel. Le vrai enjeu de sécurité, l'**origine dédiée**, se règle côté hébergement (voir `SECURITY.md`). |
| 3D | **three.js auto-hébergé, chargé à la demande** (`vendor-three.js`) | Les scènes procédurales et les scènes de l'IA passent par le langage déclaratif validé de `model-spec.js`. Les modèles GLB du catalogue sont des ressources statiques rangées dans `models/` et chargées à leur ouverture par `modeler.js` ; les fichiers importés ou intégrés restent soumis aux limites et contrôles du chargeur. L'IA ne produit jamais de code exécuté pour le rendu. |
| Gestes | **MediaPipe Hand Landmarker** (WebAssembly + modèle auto-hébergés) + **moteur de gestes maison** (`gestures.js`) | Détection des 21 points de la main en local, GPU ou processeur (choix automatique du plus rapide). La reconnaissance des gestes est un module pur, testé avec des mains simulées ; le moteur de vision est interchangeable. |
| IA | **Boucle d'outils pilotée par le modèle, exécutée côté navigateur** | La plupart des actions sont locales (ouvrir une page, minuteur, mémoire) ou demandent la confirmation de l'utilisateur : l'exécution doit se faire là où la sécurité s'applique. Le Worker ne fait que relayer le modèle (Claude, ChatGPT, Gemini, format normalisé). |

## Le trajet d'une demande

```
voix / texte ─► brain.runRequest ─► règle utilisateur ? ─► automations.runRule
                      │
                      ├─► nlu-local (commande courante, hors ligne) ─► executor.execute
                      │
                      └─► agents.routeAgents (outils utiles seulement) ─► gateway.chat ─► modèle
                                 ▲                                              │ appels d'outils
                                 └──── résultats réels (status, verified) ◄─────┘ executor.execute
                                                                                  │
                         validation des arguments ─► statut du connecteur ─► security.evaluate
                         ─► permission ? ─► aperçu + confirmation (niveau 3) / authentification forte (niveau 4)
                         ─► capability.run ─► vérification ─► historique des actions
                      │
                 claimGuard : aucune réussite annoncée sans confirmation réelle ─► réponse + voix + cartes
```

Le même trajet sert le texte et la voix (même contexte) et les automatisations (sans jamais contourner les confirmations : en l'absence de l'utilisateur, une action de niveau 3 attend dans les notifications, une action de niveau 4 n'est jamais exécutée).

## Un connecteur = un fichier

```js
// connector-spotify.js  (+ une ligne dans MODULES de connectors.js — rien d'autre)
import { ok, fail, manual } from './connectors.js';
export default {
  id: 'spotify', name: 'Spotify', icon: 'music', category: 'Musique', agent: 'media',
  auth: { type: 'oauth2', provider: 'Spotify' },
  status: () => (connecté ? 'ready' : { state: 'needs_auth', detail: 'Connectez Spotify dans Réglages.' }),
  limits: ['Lecture : Spotify Premium requis pour piloter la lecture.'],
  capabilities: {
    play: { label: 'Lancer sur Spotify', description: '…', level: 1, permission: 'media.control',
            params: { query: { type: 'string' } }, required: ['query'],
            run: async ({ query }, ctx) => ok('Lecture lancée.', { /* … */ }) }
  }
};
```

Un connecteur déclare : **capacités, permissions, authentification, actions, limites, erreurs**. Il retourne toujours un résultat normalisé : `status` (`done`, `unverified`, `needs_manual`, `needs_config`, `needs_auth`, `needs_confirmation`, `denied`, `cancelled`, `failed`) et `verified` (vrai seulement si le service ou une mesure locale confirme). Une action de niveau ≥ 3 dont le succès n'est pas vérifié est automatiquement rétrogradée en `unverified`. Les connecteurs « préparés » (`connectors-prepared.js`) n'exposent **aucun outil** : l'IA ne peut donc pas prétendre les utiliser.

## Sécurité en couches (détails : `SECURITY.md`)

Niveau 1 lecture · 2 préparation · 3 action (confirmation, configurable par permission) · 4 action sensible (phrase secrète + deux touches maintenues, toujours). Le modèle ne peut ni contourner la politique, ni fabriquer un jeton d'authentification forte (jetons à usage unique émis uniquement par le flux d'interface), ni recevoir un secret (`sanitizeForModel`). Les contenus venus d'outils, de pages, de mails, de documents et de la mémoire sont marqués « données non fiables ».

## Mise en page

Une grille CSS unique (`styles.css`, section « MISE EN PAGE ») : barre supérieure · navigation · scène. Sur ordinateur, la navigation est un rail vertical et la scène un panneau encadré dont la grille interne place la matière, la barre de commande et la conversation (colonne de droite). Sous 900 px, la navigation passe en barre d'onglets ; sous 560 px, les onglets secondaires se regroupent derrière « Plus ». La télémétrie dépend de la taille de la scène (requête de conteneur), pas de celle de la fenêtre. La matière se place au-dessus du bloc de texte grâce à `wave.reservePx`, mesuré en continu (`ResizeObserver`) : elle ne recouvre jamais la légende, quelle que soit sa hauteur.

## Thèmes

Toutes les couleurs passent par des variables (`--paper`, `--mist`, `--ink-rgb`, `--panel-rgb`, `--shadow-rgb`…). Les valeurs de base de `:root` sont l'ancienne palette sombre (repli) ; `:root[data-theme=doom|light|jarvis]` (fin de `styles.css`) les redéfinissent. **JARVIS est le thème par défaut** (v4.18) ; le thème sombre d'origine a disparu et `storage.getSettings` migre tout ancien réglage inconnu (dont `dark`) vers `jarvis`. `ui.applyAppearance` résout le réglage (`jarvis` par défaut, `doom`, `light`, `auto` = `prefers-color-scheme` → JARVIS si sombre) et le transmet à l'onde (`wave.setTheme`) : le shader passe ses effets de lumière à encre (`uLight`), reflète un studio adapté au fond. Le thème **Doom** n'utilise plus le ferrofluide : `magic.js` (`MagicRenderer`, comme `holo.js` pour JARVIS, sur le contexte WebGL2 partagé) dessine la magie dans un seul fragment shader plein écran (plasma à bruit fractal déformé, tentacules, hexagramme, `runeRing` = bandes de runes procédurales, taches « Krackle », éclairs entre nœuds, braises), palettes `PAL_DOOM` (vert / or / rouge) ; repli `drawDoom2d` sans WebGL. Doom et JARVIS partagent le matériau holographique des modèles 3D (`modeler.js` : `isHolo()`, couleur `holoDefault()`) ; les textures de Doom sont des data: URI SVG (bruit `feTurbulence`) autorisées par la CSP. Les graphiques (`plotter.js`) lisent le thème à chaque tracé.

### Navigation dans la vue 3D (v4.15)

`model-view.js` (pur, testé) : `focusPlan` calcule la position de caméra exacte qui garde dans le champ les coins des boîtes de **chaque pièce** (pas une sphère englobante, ni une boîte globale aux coins vides), selon le ratio de la fenêtre, et recentre sur le milieu du visible ; `panAmounts` (déplacement proportionnel à la distance : un pas reste de même taille à l'écran), `keepInside` (garde-fou anti-perte), `easeInOut`. `modeler.js` branche la molette sur le zoom ancré à la **surface touchée** (`sense.zoom`, déjà utilisé par SENSE ; au-delà de 400 000 triangles, plan de la cible pour éviter un lancer de rayon par cran), ajoute la croix de navigation, le clavier, Alt/Maj + molette, le double-clic, et un vol de caméra animé (désactivé avec « animations réduites »). La boîte du modèle est mise en cache et invalidée à chaque modification ou éclatement.

### Édition 3D, pages web, constats (v4.7)

- **`model-edit.js`** (pur, sans three.js) : `applyEdits(scene, edits)` applique des opérations validées à la scène déclarative (`move`, `rotate`, `scale`, `color`, `opacity`, `rename`, `delete`, `duplicate`, `add`, `set`) sans jamais modifier l'entrée, avec verrous (liaisons, orbites) ; `History` (annuler/rétablir par instantanés JSON) ; `analyzeParts` (constats chiffrés à partir de boîtes englobantes). `model-editor.js` n'est que l'interface (panneau, glisser-déplacer, clavier) : elle passe toujours par `ctx.edit()` fourni par `modeler.js`. Les modèles importés (sans scène) ont un chemin réduit (`editFile`) : transformations par pièce, « supprimer » = masquer, réversible.
- **`web-url.js`** (pur) : validation d'adresses (https public, pas d'IP ni de réseau local, même origine signalée). **`web-read.js`** : lecture de texte (Wikipédia en direct par l'API, le reste par `gateway.page` → route `/proxy/page` du Worker, qui extrait le texte sans DOM et revalide chaque redirection). **`webview.js`** : fenêtre (iframe `sandbox` ou mode lecture). **`connector-web.js`** : `web_open_page` (permission `web.open`), `web_read_page` (permission `web.read`, *Demander*).
- **`findings.js`** : rapport local borné (200 constats), textes nettoyés, sources validées, export Markdown. **`report.js`** : la fenêtre. Alimenté par l'utilisateur, par `analyze()` du modèle (`studio_model_inspect`) ou par `studio_finding_add`.

### Catalogue de modèles GLB locaux (v4.14.12)

Le catalogue de l'Atelier est partagé par `PRESETS` et `presetList()` dans `model-spec.js`. Il contient des scènes procédurales ainsi que six entrées fichier : **Cerveau**, **ADN**, **Cœur**, **Réacteur ARC**, **Armure Mark LXXXV** et **E.D.I.T.H.**. `presetFile(id)` associe ces entrées aux chemins `models/Cerveau.glb`, `models/DNA (2).glb`, `models/Cœur.glb`, `models/Réacteur ARC.glb`, `models/Armure Mark LXXXV.glb.gz` et `models/E.D.I.T.H.glb`.

`modeler.js` repère une entrée fichier, récupère le GLB sur la même origine au moment de son ouverture (`fetch` avec `credentials: 'same-origin'`), puis le traite par le même chargeur que les fichiers GLB locaux. L'archive gzip de l'armure est décompactée en mémoire avant le chargement glTF. Les modèles ne sont donc pas téléchargés au démarrage de l'application. Le contrôle GLB/glTF refuse les ressources externes non intégrées ; le chargeur conserve les plafonds de **60 Mio** et **3 millions de triangles**.

**Distinction importante :** `Atelier > Modèles` est l'emplacement dans l'interface, pas un chemin GitHub. Les fichiers statiques sont rangés à la racine du dépôt dans `models/`. Les six ressources 3D y sont suivies par Git et le catalogue les charge à l'ouverture. Le chemin relatif est résolu depuis `modeler.js`, ce qui fonctionne également sous le chemin GitHub Pages `/G.E.N.I.S/`.

### Thème JARVIS

`waveform.js` reste le seul endroit où vit la simulation (spectre, états, nœuds, filaments, actions en cours) ; `setTheme('jarvis')` change seulement le dessin. `holo.js` (`HoloRenderer`) partage le contexte WebGL2 de `ferrofluid.js` (chaque moteur a son propre VAO, sinon le passage d'un thème à l'autre corromprait les attributs) et dessine en additif trois passes : un triangle plein écran pour la lueur et les cercles fins ; ~9 000 particules dont **la position est calculée dans le vertex shader** à partir de leur seul numéro (hachage entier PCG : coque, anneaux, poussière, cœur ; aucun tampon de positions) ; et quelques milliers de points calculés en JavaScript pour les éclairs, les filaments du réseau et les nœuds. La qualité baisse comme pour le métal (`w.low` : moitié moins de particules, résolution réduite). Le thème est un attribut `data-theme` sur `<html>` ; l'interface ne change que par des variables et un bloc de règles en fin de `styles.css`. `bus.emit('theme')` permet aux fenêtres déjà ouvertes (Atelier 3D) de changer de matériau en direct.

## HUD, fenêtres et Atelier

`hud.js` affiche la télémétrie (mesures réelles toutes les 5 s, en pause si l'onglet est caché), la séquence de démarrage (vraies vérifications, avec une petite scène ferrofluide) et le diagnostic ; il n'y a plus d'anneaux décoratifs : tout ce qui vit est fait de la matière de l'onde. `windows.js` est le gestionnaire commun de toutes les fenêtres : ouverture animée, déplacement et redimensionnement indépendant à la souris, au doigt, au clavier ou par SENSE, mosaïque/cascade/colonne, corbeille et persistance des contenus sérialisables. Chaque fenêtre possède une poignée de redimensionnement en bas à droite ; en mode compact, la géométrie est bornée à l'écran et la poignée reste disponible. Les changements de taille appellent `resize()` sur le contenu pour adapter les vues 3D, graphiques et pages. Chaque type de fenêtre (`atelier.js`) fournit `mount()` et, s'il le souhaite, `serialize`, `update`, `sense` (réactions aux gestes), `beforeClose`.

```
« modélise une molécule d'eau » / « ouvre le Cerveau » ─► nlu-local (hors ligne) ou IA ─► studio_model_preset / studio_model_scene
     ─► executor (niveau 1, aucune permission) ─► windows.openWindow('model3d') ─► modeler (three.js à la demande)
     ─► preset procédural : model-spec.presetScene ; preset GLB : model-spec.presetFile ─► models/ (ressources statiques chargées à l'ouverture)
     ─► vérification : la fenêtre existe et le rendu a démarré, sinon échec dit clairement (ex. pas de WebGL ou GLB manquant)
```

## SENSE mode

```
caméra (après clic) ─► <video> ─► MediaPipe detectForVideo (≤ 30 i/s, ≤ ~50 % du fil principal)
     ─► gestures.GestureEngine : 21 points → pose (pointer, pincer, poing, main ouverte) → filtre One Euro → calibration/miroir
        → événements (press, click, dragstart/drag/dragend, hold, zoom, swipe, palm, lost)
     ─► sense.handle : survol, clic (MouseEvent sur l'élément visé), glisser (fenêtre, modèle, liste, curseur), zoom (cible sous les mains),
        garde « maintien 1,5 s » pour les confirmations, refus pour l'authentification forte, menu rapide, pause, navigation
```

## Mémoire et historique

`memory.js` : souvenirs typés (préférence, information, projet, tâche, habitude, lieu, important, style), importance, épinglage, source (utilisateur / appris), quotas (300 souvenirs, 1 200 caractères chacun, 600 messages par conversation). Recherche pondérée (BM25 simplifié, accents ignorés, récence). « Hier », « lundi dernier » → rappel par date. « Comme la dernière fois » → dernières actions réussies (arguments conservés). Les habitudes observées 3 fois sont **proposées**, jamais retenues sans accord (sauf mode « automatique » choisi). Tout est visible, modifiable, supprimable dans le panneau Mémoire.

## Voix et onde (matière ferrofluide)

`tts.js` : `cleanForSpeech` → `planProsody` (rythme, hauteur, pauses selon info / réussite / confirmation / erreur / urgence) → moteur (`browser` ou `gateway`). L'onde reçoit un spectre : réel (AnalyserNode) pour le micro et la voix neuronale, simulé à partir des événements de mots pour la voix du navigateur (qui n'expose pas son audio).

L'onde est séparée en deux :

- `waveform.js` — **simulation**, sans dépendance au rendu (testée sous Node) : contour du cœur en ressorts amortis piloté par le spectre ; 16 gouttelettes et leurs filaments, dont la disposition dépend de l'état (veille : orbite ; écoute/réponse : égaliseur ; compréhension : absorption ; réflexion : réseau neuronal ; confirmation : anneau liquide ; erreur : dispersion). `setTask(id, status)` relie le réseau aux événements `step` de l'exécuteur : une action en cours allume un nœud, son résultat revient au cœur.
- `ferrofluid.js` — **rendu WebGL2** : un triangle plein écran, champ de distance « liquide » (cœur + pics de Rosensweig, gouttes, ponts qui s'amincissent, perles-impulsions) fusionné par union douce, éclairage de métal liquide, limaille et ondes de surface. Si WebGL2 manque ou refuse le shader, `waveform.js` dessine la même chorégraphie en Canvas 2D.

États : veille, écoute, compréhension, réflexion, réponse, erreur, confirmation ; le micro coupé est visuellement distinct (matière plus petite et atténuée, pastille « Micro coupé ») et le flux audio est réellement fermé. La couleur (glace, ambre, corail) ne teinte que les reflets, pour signaler un état.

## Multitâche

`spaces.js` : chaque espace a sa conversation, son statut et son exécution (plusieurs tournent en parallèle). Onglets en haut, vue d'ensemble (`Ctrl/Cmd+K`), lecteur Deezer global persistant.

## Performance

Une seule animation (shader WebGL2 évalué à résolution plafonnée — 1,5× au plus, 0,75× en mode économe —, zone de calcul bornée autour de la matière ; repli Canvas 2D), qualité adaptative si les images dépassent ~26 ms, pause si l'onglet est masqué, réduction automatique avec « animations réduites »), modules préchargés (`modulepreload`), bibliothèques lourdes (PDF, Office, OCR) chargées à la demande, aucune dépendance.

## Évolutions prévues (l'architecture ne les bloque pas)

Gestes personnalisés (enregistrer ses propres poses), suivi du visage/regard pour l'attention, modèles 3D générés en pièces articulées et animées, export glTF des scènes construites, streaming des réponses (voix dès la première phrase), notifications Push (Worker + VAPID) pour les réveils app fermée, Home Assistant, agent navigateur local pour les sites sans API, application native (la logique est découplée de l'interface), mémoire longue durée résumée, connecteurs Outlook/Slack/SNCF/banque (déjà déclarés).
