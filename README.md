# G.E.N.I.S

**Gestionnaire d'Environnement Numérique Intégré et Synchronisé** — l'assistant personnel qui fait les choses à votre place.

> *Je demande. G.E.N.I.S s'en occupe.*

G.E.N.I.S n'est pas un chatbot : c'est un **orchestrateur**. Vous parlez ou vous écrivez ; elle comprend l'intention, choisit les bons outils, agit, demande une confirmation quand la sécurité l'exige, **vérifie** que l'action a réellement eu lieu, puis vous répond. Une action qu'elle ne peut pas faire, elle le dit (« Je peux préparer la recherche, pas lire les résultats : veux-tu que j'ouvre la page ? ») — **rien n'est simulé**.

C'est une application web installable (PWA) : ordinateur, téléphone, tablette. Une interface noire, une onde blanche vivante au centre qui réagit à la voix, une navigation permanente.

### Organisation de l'écran (v4.2)

| Zone | Ordinateur (≥ 900 px) | Téléphone / tablette étroite |
|---|---|---|
| **Barre supérieure** | Marque, espaces de travail (onglets), vue d'ensemble, état du système groupé (IA · micro · SENSE · heure) | Marque, espaces, état en icônes |
| **Navigation** | Rail vertical à gauche, libellés courts ; Mémoire/Routines séparés, Alertes/Réglages en bas | Barre d'onglets en bas : Accueil, Fil, Atelier, Alertes, **Plus** (Applications, Mémoire, Routines, Réglages) |
| **Scène** | Panneau encadré : la matière au centre, état + réponse + actions en cours + suggestions dessous, télémétrie dans les coins si la place le permet | Plein écran ; en paysage, les suggestions s'effacent pour laisser la matière |
| **Barre de commande** | Une seule barre : pièce jointe · saisie · micro · envoi, raccourcis clavier affichés dessous. Un seul bouton principal à la fois : le micro quand le champ est vide, l'envoi dès qu'on écrit, l'arrêt pendant une action | Identique, invite raccourcie |
| **Conversation** | Colonne à droite de la scène | Entre la matière (réduite en haut) et la barre de commande : on écrit en lisant le fil |
| **Panneaux** | Feuille à droite, alignée sur la scène | Feuille qui monte au-dessus des onglets |

### Direction artistique (v4.1) : une seule matière, le ferrofluide

**Thèmes** (*Réglages › Apparence › Thème*) : **sombre par défaut**, avec un ferrofluide argent très clair ; **clair** en option (interface blanche, encre graphite, matière gris mercure, contrastes WCAG AA) ; **automatique** pour suivre l'appareil.

Tout ce qui « vit » à l'écran est fait de la même matière : un **ferrofluide argenté** (presque blanc sur fond sombre, gris mercure sur fond clair), un métal liquide que le son et l'activité de G.E.N.I.S modèlent en temps réel (rendu WebGL2, `ferrofluid.js`).

- **Le cœur** : une goutte de métal liquide dont la surface hérisse de pics (comme un vrai ferrofluide sous un aimant) au rythme des fréquences de votre voix ou de la sienne.
- **L'orbite** : en veille, quelques gouttelettes tournent autour du cœur sur un anneau incliné ; à l'écoute et pendant la réponse, elles forment un égaliseur (une bande de fréquences par goutte) et la voix tire des filaments hors du cœur.
- **Le réseau neuronal** : quand G.E.N.I.S réfléchit, les gouttes se détachent et se relient par des **filaments liquides** que parcourent des impulsions. Chaque action réellement en cours allume un nœud ; une fois terminée, son résultat redescend vers le cœur par le filament.
- **États** : compréhension (les gouttes sont absorbées), confirmation (un **anneau liquide** fermé, reflets ambrés), erreur (elles se dispersent, reflets corail). La couleur ne sert qu'à signaler un état.
- **Champ magnétique** : une limaille de fer discrète, alignée autour du cœur, se dresse avec le son ; des ondes de surface s'en échappent quand G.E.N.I.S écoute ou parle.
- Le reste suit : palette noir/graphite/argent (plus de turquoise), fenêtres en verre fumé qui s'ouvrent comme une goutte qui s'étale, curseur SENSE en goutte de métal, Atelier 3D en rendu « Ferrofluide », démarrage où la matière se forme puis déploie son réseau. Sans WebGL2, la même chorégraphie est dessinée en Canvas 2D.

### Nouveau dans la v4 : le fonctionnement d'un JARVIS

- **HUD** : la matière ferrofluide réagit à chaque état (écoute, réflexion, réponse, confirmation, erreur), télémétrie discrète dans les coins (IA, réseau, stockage, micro, caméra, batterie, minuteurs… toutes **mesurées**, rien de décoratif inventé), séquence de démarrage qui affiche de vraies vérifications, salutation à la manière de JARVIS (« Bonsoir, Monsieur. Il est 21 h 04… » : la formule d'adresse se règle dans *Réglages › Profil*).
- **Personnalité JARVIS** : calme, précise, vouvoiement, humour pince-sans-rire très léger, propose une seule suite utile, annonce ce qu'elle fait (« Rendu terminé. »). Toujours aucune réussite simulée.
- **Fenêtres flottantes** : G.E.N.I.S ouvre de vraies fenêtres flottantes (déplacer, redimensionner, réduire, agrandir, organiser en mosaïque/cascade/colonne, **jeter dans la corbeille** en les glissant vers le bas, comme Tony Stark). Elles se restaurent au prochain lancement.
- **Atelier 3D et modélisation** : « Modélise une molécule d'eau », « Montre-moi le système solaire », « Dessine-moi une maison », « Surface z = sin(x)·cos(y) », « Trace sin(x) et x²/4 de −5 à 5 »… Visionneuse holographique interactive (rotation, zoom, **vue éclatée**, sélection des pièces, modes holographique / solide / filaire, capture PNG), ouverture de vos fichiers **GLB, glTF, OBJ, STL** (lus localement). Avec une IA connectée, G.E.N.I.S **construit des modèles sur mesure** (« modélise un pont suspendu », « une chaise de bureau ») et les modifie à la voix (« éclate le modèle », « passe la roue en rouge », « mode filaire »).
- **SENSE mode** (le « JARVIS mode ») : pilotez l'interface avec les mains devant la webcam. Curseur en goutte de métal liquide qui suit l'index, pincer pour cliquer, pincer-glisser pour déplacer, deux mains pour zoomer, main ouverte pour le menu rapide et la pause, balayage pour naviguer. Calibration, sensibilité réglable, traitement **100 % local**, caméra jamais allumée sans votre clic.
- **Sécurité renforcée** : plus aucun script chargé depuis un CDN (toutes les bibliothèques sont auto-hébergées et vérifiées par empreinte), télémétrie MediaPipe neutralisée, bibliothèque XLSX vulnérable remplacée, CSP resserrée. Détails : `SECURITY.md`.

---

## Démarrer en 10 minutes

### 1. Publier l'interface (GitHub Pages)

Le dépôt est **plat** (aucun dossier) pour pouvoir être envoyé depuis le site GitHub, sans outil.

1. Décompressez l'archive, puis sur `github.com/sopp24/G.E.N.I.S` : **Add file › Upload files** et glissez **tous les fichiers** (pas le dossier lui-même). Validez (*Commit changes*). GitHub accepte 100 fichiers par envoi : le dépôt en compte un peu moins, mais si l'envoi échoue, faites-le en **deux fois** (d'abord tous les fichiers `vendor-*`, `tesseract-core-*` et `*.traineddata`, puis le reste). Aucun fichier ne dépasse la limite de 25 Mo.
2. **Settings › Pages › Build and deployment** : *Source* = **Deploy from a branch**, branche **main**, dossier **/ (root)**.
3. Au bout d'une minute : `https://sopp24.github.io/G.E.N.I.S/`. Ouvrez-la ; installez-la (menu du navigateur › *Installer l'application*, ou sur iPhone/iPad *Partager › Sur l'écran d'accueil*).
4. *Facultatif* : les vérifications automatiques. Aucun workflow GitHub Actions n'est inclus dans ce dépôt plat (il exigerait un dossier `.github/workflows/`) ; `npm run verify` exécute les mêmes contrôles en local. Les fichiers commençant par un point (`.gitignore`, `.dev.vars.example`) peuvent être masqués par votre système : ils sont bien dans le dépôt.

Sans rien d'autre, G.E.N.I.S fonctionne déjà : minuteurs, rappels, réveils, calculs, météo, itinéraires, Wikipédia, mémoire, historique, automatisations, espaces de travail, lecture de pièces jointes. Les demandes complexes (« organise mon week-end à Lyon ») demandent une IA : étape suivante.

### 2. Brancher la passerelle (recommandé)

La **passerelle** (`worker.js`, un Cloudflare Worker gratuit) garde vos clés secrètes — le navigateur n'en détient aucune — et relaie l'IA, la voix neuronale, les actualités, Deezer et Google.

1. Compte gratuit sur cloudflare.com › **Workers & Pages › Create › Hello World**, nommez-le `genis-gateway`, *Deploy*, puis **Edit code**, remplacez tout par le contenu de `worker.js`, *Deploy*. (Ou, avec Node : `npx wrangler login` puis `npm run worker:deploy`.)
2. **Settings › Variables and Secrets** : ajoutez les valeurs du tableau ci-dessous. Minimum : `APP_SECRET` (une longue phrase aléatoire, en *Secret*), `ALLOWED_ORIGIN` = `https://sopp24.github.io` (en *Text*), et **une** clé d'IA (`ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`, en *Secret*).
3. Dans G.E.N.I.S : **Réglages › Passerelle IA** : collez l'adresse du Worker (`https://genis-gateway.<vous>.workers.dev`) et le `APP_SECRET`, puis **Tester la connexion**.

| Variable | Type | Rôle |
|---|---|---|
| `APP_SECRET` | secret, **obligatoire** | Secret partagé avec l'application (il protège toutes les routes) |
| `ALLOWED_ORIGIN` | texte, **obligatoire** | Origine(s) autorisée(s), ex. `https://sopp24.github.io` (sans chemin, séparées par des virgules) |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | secret | Au moins une. Gemini est expérimental |
| `AI_PROVIDER` | texte | `anthropic` (défaut), `openai` ou `gemini` |
| `MODEL_ANTHROPIC_FAST` / `_SMART`, `MODEL_OPENAI_*`, `MODEL_GEMINI_*` | texte | Remplacent les modèles par défaut (rapide pour les demandes simples, avancé pour les tâches complexes) |
| `OPENAI_TTS_VOICE`, `OPENAI_TTS_MODEL`, `OPENAI_STT_MODEL` | texte | Voix neuronale et transcription via OpenAI (la clé OpenAI suffit) |
| `ELEVENLABS_API_KEY` (secret), `ELEVENLABS_VOICE_ID`, `TTS_PROVIDER` | | Voix ElevenLabs à la place d'OpenAI |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENC_KEY` + KV `GENIS_KV` | | Agenda et Gmail (voir ci-dessous) |
| `NEWS_FEEDS` | JSON | Remplace/étend les flux d'actualité : `{"lemonde":["https://…"]}` |

**Google Agenda / Gmail** (facultatif) : console.cloud.google.com › nouveau projet › activer *Google Calendar API* et *Gmail API* › *Écran de consentement OAuth* (externe ; **passez-le en « Production »** sinon Google invalide la connexion au bout de 7 jours) › *Identifiants › ID client OAuth › Application Web*, URI de redirection autorisée : `https://genis-gateway.<vous>.workers.dev/oauth/google/callback`. Créez un espace KV (`npx wrangler kv namespace create GENIS_KV`) et liez-le au Worker sous le nom `GENIS_KV`, ajoutez `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et `TOKEN_ENC_KEY` (longue phrase aléatoire). Puis **Réglages › Comptes connectés › Connecter Google**. Vous choisissez les permissions ; vous pouvez les révoquer à tout moment.

### 3. Parler à G.E.N.I.S

Touchez le micro sous l'onde (ou `Alt+M`), ou écrivez dans la barre du bas. Exemples : *« Mets un minuteur de 10 minutes »*, *« Quelle est la météo demain à Lyon ? »*, *« Mets du R&B »*, *« Réveille-moi à 7h30 »*, *« Itinéraire de Paris à Lyon en train »*, *« Quand je dis bonne nuit, mets ma playlist de nuit »*, *« Organise-moi une semaine à Athènes avec 1 500 € »*.

Atelier : *« Modélise une double hélice d'ADN »*, *« Trace sin(x) de −pi à pi »*, *« Éclate le modèle »*, *« Range les fenêtres »*, *« Lance un diagnostic »*, ou l'icône cube du dock. Glissez un fichier `.glb`, `.obj` ou `.stl` sur la barre de saisie (ou dans une visionneuse) pour l'ouvrir en 3D.

Raccourcis : `Alt+M` micro · `/` saisie · `Ctrl/Cmd+K` vue d'ensemble des espaces · `Alt+1…8` changer d'espace · `Alt+W` Atelier · `Alt+J` SENSE mode · `Alt+P` pause SENSE · `Échap` interrompre ou fermer. Barre de titre d'une fenêtre sélectionnée : flèches = déplacer, `Maj`+flèches = redimensionner, `Entrée` = agrandir, `Suppr` = fermer.

### 4. SENSE mode : piloter avec les mains

Touchez **SENSE** en haut à droite (ou *Réglages › SENSE mode*, ou `Alt+J`), lisez l'explication, puis **Activer la caméra**. Une courte calibration vous fait pointer deux coins de l'écran (vous pouvez la passer et garder les réglages par défaut).

| Geste | Comment | Effet |
|---|---|---|
| Pointer | Index levé, autres doigts repliés | Le curseur (goutte de métal) suit le bout de l'index ; l'élément visé s'illumine |
| Pincer | Pouce et index se touchent, puis s'écartent | Clic sur l'élément visé (le clic part de là où vous visiez **avant** de pincer : pas de dérapage) |
| Pincer-glisser | Pincer, déplacer, relâcher | Déplacer une fenêtre (par sa barre de titre), faire tourner un modèle 3D, déplacer un graphique, faire défiler une liste, régler un curseur |
| Zoom | Les deux mains pincent puis s'écartent / se rapprochent | Zoom avant / arrière sur le modèle 3D ou le graphique visé |
| Main ouverte immobile (≈ 1 s) | Les cinq doigts tendus, sans bouger | Menu rapide : pause, micro, accueil, ranger les fenêtres, calibrer, quitter. En pause, le même geste relance le suivi |
| Balayage | Main ouverte, mouvement horizontal rapide | Espace de travail (ou panneau) suivant / précédent — désactivable |

Les actions importantes (boutons de confirmation, suppressions) demandent un **pincement maintenu 1,5 s** (une jauge apparaît) ; les actions sensibles de niveau 4 (paiement, effacement) restent **impossibles au geste** : clavier ou écran obligatoires. Réglages : fluidité, amplitude, sensibilité du pincement, main principale, miroir, aperçu caméra, repère du doigt, balayage, zoom, sons, mise en évidence.

Ce qu'il faut pour que ça marche : une webcam, un navigateur récent (Chrome, Edge, Safari 17+, Firefox), HTTPS (GitHub Pages l'est). Le premier lancement télécharge ~23 Mo (moteur de vision + modèle), ensuite tout est en cache. Si G.E.N.I.S est affichée dans un cadre qui interdit la caméra (certains aperçus ou « artefacts »), elle le dit précisément au lieu de simuler : ouvrez-la directement ou installez-la.

#### Référence des commandes SENSE

Une fois la caméra activée et le suivi démarré, vous pouvez utiliser les gestes ci-dessous. Le curseur suit l'index ; lorsqu'un élément interactif est reconnu, il est mis en évidence.

| Commande | Geste | Résultat |
|---|---|---|
| **Pointer** | Levez l'index et repliez les autres doigts. | Déplace le curseur à l'écran. Approchez-le d'un bouton, d'un onglet ou d'un contrôle pour le viser. |
| **Cliquer** | Touchez brièvement le pouce et l'index, puis séparez-les. | Déclenche un clic sur l'élément visé. La position retenue est celle du curseur juste avant le pincement. |
| **Déplacer une fenêtre** | Pincez, gardez le pincement et déplacez la main depuis la barre de titre de la fenêtre ; relâchez pour terminer. | Déplace la fenêtre à l'écran. |
| **Redimensionner une fenêtre** | Pincez et faites glisser sa poignée de redimensionnement ; relâchez pour terminer. | Change la taille de la fenêtre. |
| **Manipuler / faire défiler** | Pincez et faites glisser sur un modèle 3D, un graphique, un curseur ou une liste déroulante. | Fait tourner ou déplacer le contenu prévu, règle le curseur ou fait défiler la liste. L'effet dépend de l'élément visé. |
| **Zoomer** | Pincez simultanément avec les deux mains, puis écartez-les pour agrandir ou rapprochez-les pour réduire. | Zoom avant / arrière sur un modèle 3D ou un graphique. Ce geste ne zoome pas toute la page. |
| **Naviguer** | Ouvrez la main et balayez horizontalement. | Balayez vers la **gauche** pour passer à l'espace ou au panneau suivant ; vers la **droite** pour revenir au précédent. Cette navigation peut être désactivée dans les réglages. |
| **Ouvrir le menu rapide** | Présentez la main ouverte, doigts tendus, et restez immobile environ **0,9 seconde**. | Affiche le menu circulaire SENSE. Refaites le geste pour le fermer. |

#### Les six commandes du menu rapide

Le menu circulaire apparaît autour du curseur. Pointez une commande et pincez pour la sélectionner.

| Commande | Fonction |
|---|---|
| **Pause** | Suspend le suivi des gestes. La caméra reste active ; présentez de nouveau la main ouverte et immobile pour reprendre le suivi. |
| **Micro** | Active ou coupe le microphone de G.E.N.I.S. |
| **Accueil** | Revient à l'espace d'accueil. |
| **Ranger** | Réorganise les fenêtres ouvertes en mosaïque. |
| **Calibrer** | Relance la calibration : pointez successivement la cible en haut à gauche puis celle en bas à droite, et pincez sur chacune. Vous pouvez également conserver les réglages par défaut ou annuler. |
| **Quitter** | Désactive le SENSE mode et arrête la caméra. |

#### Maintien, saisie et sécurité

- **Clic normal :** un pincement bref suivi d'un relâchement suffit.
- **Confirmation importante :** pour les boutons de confirmation, les suppressions et les commandes protégées, maintenez le pincement **1,5 seconde** jusqu'à la jauge de validation. Un pincement bref ne valide pas ces actions.
- **Actions sensibles :** l'authentification forte et les actions de niveau 4 (par exemple paiement ou effacement) ne peuvent pas être validées avec SENSE. Utilisez le clavier ou l'écran tactile.
- **Champs de texte :** pincez le champ pour lui donner le focus, puis saisissez le texte au clavier ou dictez-le. Un sélecteur peut avancer à l'option suivante au pincement.
- **Choix de fichier :** le navigateur exige un vrai clic pour ouvrir la fenêtre de sélection ; utilisez la souris ou l'écran tactile.
- **Raccourcis clavier :** `Alt+J` ouvre SENSE ; `Alt+P` met le suivi en pause ou le reprend. Les autres raccourcis généraux restent disponibles.

SENSE reste facultatif : vous pouvez à tout moment reprendre la souris, le clavier, l'écran tactile ou la voix.

### 5. L'installer comme une application de bureau

**Choix retenu : rester une PWA hébergée sur GitHub Pages, installable.** Une application Electron/Tauri n'apporterait rien d'utile ici : la PWA tourne déjà dans sa propre fenêtre avec une icône sur le bureau, fonctionne aussi sur téléphone et tablette (une app de bureau non), se met à jour toute seule, et la caméra, le micro, la 3D (WebGL) et la vision (WebAssembly) y sont aussi rapides. Une app native ajouterait de la surface d'attaque (accès au système de fichiers, Node.js) et des binaires à signer pour Windows et macOS. En revanche, pour la sécurité, **donnez à G.E.N.I.S sa propre origine** (voir `SECURITY.md › Isoler G.E.N.I.S`) : c'est ce qui compte vraiment pour la caméra et le micro.

- **Windows / macOS / Linux (Chrome ou Edge)** : ouvrez G.E.N.I.S, puis menu ⋮ › *Caster, enregistrer et partager › Installer la page en tant qu'application* (Chrome) ou ⋯ › *Applications › Installer ce site en tant qu'application* (Edge), ou *Réglages › Application › Installer*. Une icône G.E.N.I.S apparaît sur le bureau et dans le menu Démarrer / le Launchpad ; l'application s'ouvre dans sa propre fenêtre, avec une barre de titre intégrée au HUD.
- **macOS (Safari 17+)** : *Fichier › Ajouter au Dock*.
- **iPhone / iPad** : Safari › *Partager › Sur l'écran d'accueil*. **Android** : Chrome › *Installer l'application*.
- Raccourcis de l'icône (clic droit / appui long) : *Atelier 3D* et *SENSE mode* (qui affiche la demande de consentement, jamais la caméra directement).

---

## Mise à jour depuis la version précédente

**Depuis la v3** : envoyez tous les fichiers de l'archive (ils remplacent ceux du même nom ; deux envois si GitHub refuse le premier, voir plus haut). Aucun fichier n'est à supprimer et **`worker.js` n'a pas changé** : inutile de redéployer la passerelle. Vos conversations, souvenirs, règles, permissions et réglages sont conservés. Au premier lancement, le service hors ligne se met à jour (« Une mise à jour est prête : rechargez la page »).

**Depuis une version plus ancienne** : même chose, puis **supprimez** ces fichiers devenus inutiles (ouvrir le fichier › icône corbeille › *Commit*) : `index.html.orig`, `index.js`, `tools.js`, `README-ARCHITECTURE.md`, et **redéployez `worker.js`**.

---

## Développement

```bash
npm install          # outils de test et de construction des bibliothèques : l'application n'a aucune dépendance à l'exécution
npm run serve        # http://localhost:8080 (ou : python3 -m http.server 8080) — la caméra fonctionne sur localhost
npm run verify       # syntaxe + 22 tests (métier, sécurité, Atelier, gestes, intégrité des bibliothèques, passerelle) + test de fumée de l'interface
npm run vendor       # régénère les fichiers vendor-* depuis les versions épinglées (empreintes mises à jour dans vendor-manifest.json)
npm run worker:dev   # passerelle en local (copiez .dev.vars.example en .dev.vars)
```

Il n'y a **pas d'étape de build** : ce que vous voyez dans le dépôt est exactement ce que le navigateur charge. Après avoir ajouté ou renommé un fichier `.js`, ajoutez-le à la liste `SHELL` de `sw.js` (un test vous prévient si vous l'oubliez) et changez `VERSION` pour forcer la mise à jour du cache. Les bibliothèques lourdes (`vendor-*`) ne sont pas préchargées : elles sont mises en cache à leur première utilisation ; changez `LIB` dans `sw.js` si vous les régénérez.

## Où se trouve quoi

| Rôle | Fichiers |
|---|---|
| Interface | `index.html`, `styles.css`, `ui.js`, `panels.js`, `cards.js`, `modals.js`, `waveform.js`, `app.js` |
| Matière ferrofluide, HUD, fenêtres | `waveform.js` (simulation : cœur, gouttelettes, réseau), `ferrofluid.js` (rendu WebGL2), `hud.js` (télémétrie, démarrage, diagnostic), `windows.js` (gestionnaire de fenêtres), `atelier.js` (types de fenêtres) |
| Atelier 3D / graphiques | `model-spec.js` (langage de scène et expressions sûres), `modeler.js` (visionneuse three.js), `plotter.js`, `connector-studio.js` |
| SENSE mode | `gestures.js` (reconnaissance des gestes, module pur et testé), `sense.js` (caméra, consentement, curseur, calibration, menu) |
| Bibliothèques auto-hébergées | `vendor-*`, `tesseract-core-*`, `*.traineddata`, `vendor-manifest.json`, `vendor-build.mjs`, `THIRD_PARTY_NOTICES.md` |
| Voix | `voice.js` (écoute), `tts.js` (voix : prosodie + moteurs interchangeables), `audio.js` |
| Cerveau | `brain.js` (orchestrateur), `nlu-local.js` (compréhension hors ligne), `agents.js`, `datetime-fr.js` |
| Sécurité | `permissions.js`, `security.js` (niveaux 1–4), `executor.js`, `strong-auth.js`, `vault.js`, `sopp-gate.js` (verrou d'accès SOPP Agents) |
| Données | `storage.js`, `memory.js`, `spaces.js`, `legacy.js` |
| Automatisation | `automations.js`, `scheduler.js`, `notifications.js` |
| Connecteurs | `connectors.js` (registre), `connector-*.js` (un par service), `connectors-prepared.js`, `services.js`, `geo.js`, `files.js`, `gateway.js` |
| Passerelle | `worker.js`, `wrangler.toml`, `.dev.vars.example` |
| PWA | `manifest.webmanifest`, `sw.js`, `favicon.svg`, `genis-*.png`, `apple-touch-icon.png` |
| Qualité | `test.mjs`, `smoke.mjs`, `check.mjs`, `package.json` |
| Docs | `README.md`, `ARCHITECTURE.md`, `SECURITY.md`, `INTEGRATIONS.md`, `FEATURES.md` |

## Verrouillage d'accès

Cette application est conçue pour être ouverte **depuis SOPP Agents** (<https://sopp24.github.io/SOPP-agents/>), qui se déverrouille par Face ID / Touch ID puis ouvre l'application avec un jeton signé dans le fragment d'URL. Un accès direct affiche un écran de verrouillage (« Ouvrir SOPP Agents ») ; le verrou est assuré par `sopp-gate.js`, chargé en premier dans `index.html`. Il est ignoré sur `localhost`, `127.0.0.1` et `file:` pour le développement et les tests (`?soppgate=force` force son activation). Le paramètre `?from=sopp-agents` et le bouton de retour vers SOPP Agents ne sont pas modifiés.

Limite à connaître : un dépôt statique public ne peut pas cacher son code. Ce verrou empêche l'usage normal en dehors de SOPP Agents, pas la lecture des fichiers ; une vraie protection demande un dépôt privé servi derrière le Worker authentifié (voir `SOPP-agents/cloudflare-auth`).

Licence : tous droits réservés (voir `LICENSE`).

## Limites connues (dites sans détour)

- **Testé** : toute la logique avec des simulations réseau (dates, mémoire, sécurité, exécuteur, orchestrateur, passerelle, OAuth) et l'interface complète dans un DOM simulé. **Non testé en conditions réelles** : les appels vers les services tiers (Anthropic, OpenAI, Gemini, ElevenLabs, Google, Deezer, Open-Meteo, OpenStreetMap, flux RSS) et le rendu sur de vrais appareils. Les premiers essais révéleront peut-être des ajustements (formats de flux, noms de modèles, etc.).
- Une PWA **ne se réveille pas toute seule** : minuteurs et réveils sonnent tant que G.E.N.I.S est ouverte. Pour un réveil fiable, utilisez l'export `.ics` vers l'agenda de l'appareil.
- Le micro et la reconnaissance vocale dépendent du navigateur (sur Chrome, l'audio est traité par le service du navigateur). Sur iPhone, l'écoute continue est limitée par iOS.
- Vinted, Leboncoin, Amazon, Doctolib, Ameli, Pronote, Netflix… n'ont **pas d'API publique** : G.E.N.I.S prépare et ouvre, elle ne lit ni n'achète à votre place. Voir `INTEGRATIONS.md`.
- Aucun paiement réel n'est branché : l'authentification forte est prête, mais « payer » n'existe pas encore comme action.
- Toutes les apps hébergées sur `sopp24.github.io` **partagent la même origine navigateur** — stockage **et autorisations caméra/micro** : voir `SECURITY.md › Isoler G.E.N.I.S` (une organisation GitHub gratuite suffit).
- **SENSE mode** : testé dans Chrome avec de vraies vidéos de mains (détection, curseur, menu main ouverte) et avec des mains simulées (clic, glisser une fenêtre, confirmation par maintien) ; la qualité dépend de la lumière, de la caméra et de la puissance de l'appareil (G.E.N.I.S choisit automatiquement le moteur le plus rapide, carte graphique ou processeur, et saute des images plutôt que de figer l'interface). Le suivi s'arrête quand l'onglet est caché. Le zoom « pousser-tirer » à une main est expérimental.
- **Atelier 3D** : glTF uniquement autonome (`.glb`, ou `.gltf` aux ressources intégrées) ; les compressions Draco/KTX2 ne sont pas prises en charge ; 60 Mo et 3 millions de triangles maximum. Sans IA, seuls les modèles prêts à l'emploi, les courbes et les surfaces sont disponibles (les modèles sur mesure demandent la passerelle).
- La lecture de l'ancien format Excel `.xls` a été retirée (bibliothèque vulnérable) : utilisez `.xlsx` ou `.csv`.
