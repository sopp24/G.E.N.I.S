# G.E.N.I.S

**Gestionnaire d'Environnement Numérique Intégré et Synchronisé** — l'assistant personnel qui fait les choses à votre place.

> *Je demande. G.E.N.I.S s'en occupe.*

G.E.N.I.S n'est pas un chatbot : c'est un **orchestrateur**. Vous parlez ou vous écrivez ; elle comprend l'intention, choisit les bons outils, agit, demande une confirmation quand la sécurité l'exige, **vérifie** que l'action a réellement eu lieu, puis vous répond. Une action qu'elle ne peut pas faire, elle le dit (« Je peux préparer la recherche, pas lire les résultats : veux-tu que j'ouvre la page ? ») — **rien n'est simulé**.

C'est une application web installable (PWA) : ordinateur, téléphone, tablette. Une interface noire, une onde blanche vivante au centre qui réagit à la voix, une navigation permanente.

### Organisation de l'écran (v4.2)

| Zone | Ordinateur (≥ 900 px) | Téléphone / tablette étroite |
|---|---|---|
| **Barre supérieure** | Marque, espaces de travail (onglets), vue d'ensemble, état du système groupé (IA · micro · heure) | Marque, espaces, état en icônes |
| **Navigation** | Rail vertical à gauche, libellés courts ; Mémoire/Routines séparés, Alertes/Réglages en bas | Barre d'onglets en bas : Accueil, Fil, Atelier, Alertes, **Plus** (Applications, Mémoire, Routines, Réglages) |
| **Scène** | Panneau encadré : la matière au centre, état + réponse + actions en cours + suggestions dessous, télémétrie dans les coins si la place le permet | Plein écran ; en paysage, les suggestions s'effacent pour laisser la matière |
| **Barre de commande** | Une seule barre : pièce jointe · saisie · micro · envoi, raccourcis clavier affichés dessous. Un seul bouton principal à la fois : le micro quand le champ est vide, l'envoi dès qu'on écrit, l'arrêt pendant une action | Identique, invite raccourcie |
| **Conversation** | Colonne à droite de la scène | Entre la matière (réduite en haut) et la barre de commande : on écrit en lisant le fil |
| **Panneaux** | Feuille à droite, alignée sur la scène | Feuille qui monte au-dessus des onglets |

### Direction artistique (v4.1) : une seule matière, le ferrofluide

**Thèmes** (*Réglages › Apparence › Thème*) : **JARVIS** (par défaut) · **Doom** (v4.16) · **Clair** (interface blanche, matière gris mercure, contrastes WCAG AA) · **Automatique** (suit l'appareil).

**Thème Doom** (v4.16, refondu en v4.17) — l'armure et la sorcellerie du Docteur Fatalis ([références](https://thedirect.com/article/avengers-doomsday-theory-doctor-doom-red-green-magic) : magie verte, runes, « Kirby Krackle »).
- **La matière est de la magie verte**, plus du ferrofluide : un cœur de plasma vert dont les flammes se dressent avec le son, des tentacules d'énergie, un hexagramme gravé et deux **cercles de runes** de type nordique qui tournent en sens inverse, des taches d'encre noire dans l'énergie (Kirby Krackle), des braises vertes. Le réseau neuronal devient des **éclairs** entre des feux follets, une action en cours allume un nœud. Les états changent la couleur : **rouge** (l'autre magie de Fatalis) pour une erreur, **or** pour une confirmation. Sans WebGL2, un repli Canvas 2D dessine la même scène.
- **L'interface est une armure** : plaques d'acier gris-vert **biseautées** (angles taillés quand le navigateur gère `corner-shape`), cadre à double filet de laiton et **rivets**, barre du haut en acier brossé, navigation en **drap vert plissé** comme la cape, masque de fer en emblème (logo, démarrage, filigrane de la scène), titres en capitales gravées à empattements, boutons à voyant vert, curseurs verts. Tout ce qui est actif est vert « magie » ; le laiton est réservé aux rivets et aux plaques gravées.
- Les **modèles 3D de l'Atelier restent holographiques** (vert Doom), comme dans JARVIS (cyan). « Automatique » choisit JARVIS quand l'appareil est en mode sombre.

**Thème JARVIS** (v4.6) — la matière et l'interface sont pensées comme l'hologramme de J.A.R.V.I.S. dans Iron Man :
- **La matière** devient un **hologramme de particules** (~9 000 points lumineux calculés sur le GPU) : une sphère dense orange/ambre dont certaines particules dessinent des parallèles et des méridiens (aspect circuit imprimé), sept **anneaux concentriques en arcs** qui tournent en sens inverse, un **cœur blanc**, de la poussière en spirale, une lueur chaude et des cercles fins.
- **Des éclairs cyan et blancs** jaillissent de la sphère jusqu'aux bords de l'écran : discrets au repos, nombreux et longs quand G.E.N.I.S écoute ou parle (leur nombre suit le volume), avec des perles lumineuses qui les parcourent et un fin réseau de fils entre leurs extrémités. Ils s'effacent vers le bas pour ne pas gêner la lecture.
- **Les états** : réflexion = les nœuds et leurs filaments forment le réseau neuronal (chaque action réellement en cours allume un nœud en orange) ; compréhension = la sphère se contracte et tourne vite ; confirmation = tout passe à l'or ; erreur = tout passe au rouge et les éclairs se déchirent.
- **L'interface** : fond bleu nuit, traits cyan, orange pour la matière et les états actifs ; scène encadrée par des **angles HUD** sur une grille discrète ; états, télémétrie et navigation en capitales techniques ; fenêtres à coins avec balayage lumineux à l'ouverture ; boutons et saisie qui s'illuminent ; l'Atelier 3D passe en rendu **holographique** (cyan, additif) et le curseur SENSE devient une goutte orange. L'accent choisi dans les réglages est ignoré dans ce thème (cyan).
- Sans WebGL2, la même chorégraphie est dessinée en Canvas 2D (anneaux, particules, filaments). Changer de thème s'applique immédiatement, sans recharger.

Tout ce qui « vit » à l'écran est fait de la même matière : un **ferrofluide argenté** (presque blanc sur fond sombre, gris mercure sur fond clair), un métal liquide que le son et l'activité de G.E.N.I.S modèlent en temps réel (rendu WebGL2, `ferrofluid.js`).

- **Le cœur** : une goutte de métal liquide dont la surface hérisse de pics (comme un vrai ferrofluide sous un aimant) au rythme des fréquences de votre voix ou de la sienne.
- **L'orbite** : en veille, quelques gouttelettes tournent autour du cœur sur un anneau incliné ; à l'écoute et pendant la réponse, elles forment un égaliseur (une bande de fréquences par goutte) et la voix tire des filaments hors du cœur.
- **Le réseau neuronal** : quand G.E.N.I.S réfléchit, les gouttes se détachent et se relient par des **filaments liquides** que parcourent des impulsions. Chaque action réellement en cours allume un nœud ; une fois terminée, son résultat redescend vers le cœur par le filament.
- **États** : compréhension (les gouttes sont absorbées), confirmation (un **anneau liquide** fermé, reflets ambrés), erreur (elles se dispersent, reflets corail). La couleur ne sert qu'à signaler un état.
- **Champ magnétique** : une limaille de fer discrète, alignée autour du cœur, se dresse avec le son ; des ondes de surface s'en échappent quand G.E.N.I.S écoute ou parle.
- Le reste suit : palette noir/graphite/argent (plus de turquoise), fenêtres en verre fumé qui s'ouvrent comme une goutte qui s'étale, Atelier 3D en rendu « Ferrofluide », démarrage où la matière se forme puis déploie son réseau. Sans WebGL2, la même chorégraphie est dessinée en Canvas 2D.

### Atelier 3D, pages web et constats (v4.7)

**Éditer un modèle** — dans la fenêtre du modèle, le bouton ✎ ouvre l'éditeur :
- **Sélectionner** une pièce dans la vue ou dans la liste ; **glisser** pour la déplacer (au sol, ou en hauteur avec l'option ; « Aimanter » cale sur une grille de 0,25).
- **Inspecteur** : nom, position, rotation, échelle, couleur, opacité, saisis au chiffre près.
- **Clavier** (vue active) : flèches = déplacer, Page haut/bas = hauteur, Maj = ×5, `Ctrl+Z` / `Ctrl+Y` = annuler / rétablir, `Ctrl+D` = dupliquer, `Suppr` = supprimer, `Échap` = désélectionner.
- **Ajouter** une forme (cube, sphère, cylindre, cône, pyramide, tore, capsule, plan, anneau, icosaèdre, texte), **dupliquer**, **supprimer**, **annuler / rétablir** (60 pas).
- **Exporter** en **STL** (impression 3D), **OBJ** ou **scène JSON** ; les fichiers importés (GLB, OBJ, STL) se déplacent, pivotent, se redimensionnent, se recolorent et se masquent aussi.
- **Analyser** : mesure réellement les pièces (boîtes englobantes) et note des constats chiffrés : dimensions, chevauchements, pièces isolées ou minuscules, noms en double, modèle lourd.
- À la voix ou à l'écrit : *« déplace la pièce Mur de 2 vers la droite »*, *« ajoute une sphère rouge »*, *« supprime la pièce Toit »*, *« annule la dernière modification »*, *« mesure le modèle »*.

**Catalogue GLB (v4.14.12)** — dans **Atelier > Modèles**, six ressources 3D sont disponibles sans IA : **Cerveau**, **ADN**, **Cœur**, **Réacteur ARC**, **Armure Mark LXXXV** et **E.D.I.T.H.**. Le catalogue les charge à la demande depuis le dossier technique `models/` à la racine du dépôt. Ce dossier de ressources n'est pas l'arborescence de l'interface ; voir `models/README.md`.


**Se déplacer dans la vue 3D** (v4.15) — en vue éclatée ou très zoomé, on atteint toujours chaque pièce :
- **Molette / pincement : zoom vers la surface sous le pointeur** (et non plus vers le centre du modèle).
- **Croix de navigation** en bas à gauche de la vue : ↑ ↓ ← → pour se déplacer à la verticale et à l'horizontale (un appui = un pas, maintenu = continu), **+ / −** pour zoomer, **◎ cadrer** la pièce sélectionnée (ou tout), **▣ tout voir**. Fonctionne au pavé tactile et au doigt.
- **Clavier** (vue active) : flèches = se déplacer (Maj = plus vite), `+` / `-` = zoom, `F` = cadrer la sélection (sinon tout), `Origine` ou `0` = tout voir. En édition, les flèches déplacent la *pièce* : `Alt` + flèches déplacent la *vue*.
- **SENSE (v4.19)** : **pincez en gardant le petit doigt levé** et déplacez la main : la vue se déplace à la verticale et à l'horizontale, le modèle suit la main (une info-bulle « Déplacer » s'affiche près du curseur). Pincement simple + glisser = pivoter. Le « OK » à main ouverte (majeur et annulaire levés) reste une rotation ; le geste est lissé pour ne pas basculer d'un mode à l'autre par accident.
- **Figer le curseur (SENSE, v4.20)** : main **gauche** pouce et index pincés + **auriculaire levé** → le curseur de la main droite reste immobile (info-bulle « Figé », anneau ambre) : vous pouvez pincer pour cliquer sans dériver. Lissé comme le déplacement ; le « OK » (majeur et annulaire levés) ne fige rien, et le zoom à deux mains est suspendu pendant le gel.
- **Souris / pavé tactile** : `Alt` + molette = se déplacer partout (pavé tactile : deux doigts), `Maj` + molette = horizontalement, clic droit ou milieu + glisser = se déplacer.
- **Double-clic** sur une pièce = la **cadrer** et la sélectionner ; double-clic dans le vide = tout voir.
- **Après un éclatement**, la vue se réajuste d'elle-même pour montrer toutes les pièces ; on ne peut pas se perdre dans le vide (la cible reste dans le modèle, marge comprise).
- À la voix : *« cadre la pièce Toit »*, *« zoome sur la pièce Moteur »*, *« montre tout »*.

**Pages web** — fenêtre « Page web » (tuile *Atelier › Page web*, ou *« ouvre wikipedia.org/wiki/Paris »*) : la page s'ouvre dans un onglet du navigateur courant (Chrome si G.E.N.I.S y est ouverte), avec le profil et la session Google de ce navigateur. Elle n'est pas intégrée dans une iframe. Le **mode lecture** (texte seul, liens cliquables) reste disponible dans G.E.N.I.S ; l'IA peut **ouvrir** une page (`web_open_page`) ou la **lire** (`web_read_page`) pour la résumer : Wikipédia se lit directement, les autres sites demandent la passerelle (voir ci-dessous) et l'autorisation « Lire le contenu de pages web ».

**Constats** — la fenêtre « Constats » (*« ouvre le rapport »*) rassemble vos observations : saisies à la main, notées depuis une page web (bouton 📌), issues de l'analyse d'un modèle, ou rédigées par l'IA (*« ouvre cette page et fais-moi un constat »*). Tri par gravité (information, à surveiller, critique), modification en place, copie et export **Markdown**. Stockage local uniquement.

> **Sécurité** : deux changements, expliqués dans `SECURITY.md` — `frame-src https:` (pour afficher des sites) compensé par un cadre `sandbox` sans `allow-same-origin`, et une route de passerelle `/proxy/page` à cible libre, très encadrée et désactivable (`DISABLE_PAGE_READER=1`). **Pour lire des pages hors Wikipédia, redéployez `worker.js`** (la lecture n'existe pas dans les anciennes versions).

### Nouveau dans la v4 : le fonctionnement d'un JARVIS

- **HUD** : la matière ferrofluide réagit à chaque état (écoute, réflexion, réponse, confirmation, erreur), télémétrie discrète dans les coins (IA, réseau, stockage, micro, batterie, minuteurs… toutes **mesurées**, rien de décoratif inventé), séquence de démarrage qui affiche de vraies vérifications, salutation à la manière de JARVIS (« Bonsoir, Monsieur. Il est 21 h 04… » : la formule d'adresse se règle dans *Réglages › Profil*).
- **Personnalité JARVIS** : calme, précise, vouvoiement, humour pince-sans-rire très léger, propose une seule suite utile, annonce ce qu'elle fait (« Rendu terminé. »). Toujours aucune réussite simulée.
- **Fenêtres flottantes** : G.E.N.I.S ouvre de vraies fenêtres flottantes (déplacer, redimensionner chaque fenêtre indépendamment, réduire, agrandir, organiser en mosaïque/cascade/colonne, **jeter dans la corbeille** en les glissant vers le bas, comme Tony Stark). La poignée de redimensionnement en bas à droite fonctionne à la souris, au doigt et au clavier, y compris en mode compact sur téléphone. Les fenêtres sérialisables se restaurent au prochain lancement.
- **Atelier 3D et modélisation** : « Modélise une molécule d'eau », « Montre-moi le système solaire », « Ouvre le Cerveau », « Montre le cœur », « Ouvre le Réacteur ARC », « Dessine-moi une maison », « Surface z = sin(x)·cos(y) », « Trace sin(x) et x²/4 de −5 à 5 »… Le catalogue comprend des préréglages procéduraux et six ressources 3D (ADN, Cerveau, Cœur, Réacteur ARC, Armure Mark LXXXV et E.D.I.T.H.), chargés à la demande sans IA depuis `models/`. Le Réacteur ARC conserve 150 composants répartis en 15 groupes que le curseur **Éclater** sépare et rassemble. Visionneuse holographique interactive (rotation, zoom, **vue éclatée**, sélection des pièces, modes holographique / solide / filaire, capture PNG), ouverture de vos fichiers **GLB, glTF, OBJ, STL** (lus localement). Avec une IA connectée, G.E.N.I.S **construit des modèles sur mesure** (« modélise un pont suspendu », « une chaise de bureau ») et les modifie à la voix (« éclate le modèle », « passe la roue en rouge », « mode filaire »).
- **Sécurité renforcée** : plus aucun script chargé depuis un CDN (toutes les bibliothèques sont auto-hébergées et vérifiées par empreinte), télémétrie MediaPipe neutralisée, bibliothèque XLSX vulnérable remplacée, CSP resserrée. Détails : `SECURITY.md`.

---

## Démarrer en 10 minutes

### 1. Publier l'interface (GitHub Pages)

Les modules applicatifs sont principalement à la racine pour être servis directement par GitHub Pages, sans build. Les ressources 3D sont rangées dans le dossier technique `models/` : c'est un chemin de ressources du dépôt, distinct de la rubrique **Atelier > Modèles** affichée sur le site. Conservez impérativement ce chemin relatif.

1. Décompressez l'archive à la racine de votre copie du dépôt en conservant l'arborescence. Ajoutez et poussez les fichiers avec Git (`git add -A`, `git commit`, `git push`), ou utilisez **Add file › Upload files** en veillant à conserver le chemin des sous-dossiers. Les modèles 3D sont déjà versionnés dans `models/` ; conservez ce chemin relatif lors du clonage ou de l'envoi du dépôt. GitHub accepte 100 fichiers par envoi ; si l'envoi échoue, faites-le en plusieurs fois. Aucun fichier applicatif du dépôt ne dépasse la limite de 25 Mo.
2. **Settings › Pages › Build and deployment** : *Source* = **Deploy from a branch**, branche **main**, dossier **/ (root)**.
3. Au bout d'une minute : `https://sopp24.github.io/G.E.N.I.S/`. Ouvrez-la ; installez-la (menu du navigateur › *Installer l'application*, ou sur iPhone/iPad *Partager › Sur l'écran d'accueil*).
4. Le workflow **Vérification** de GitHub Actions contrôle automatiquement les push sur `main` et les pull requests vers `main`. Lancez `npm run verify` en local pour exécuter les mêmes contrôles avant un envoi. Les fichiers commençant par un point (`.gitignore`, `.dev.vars.example`) peuvent être masqués par votre système.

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
| `DISABLE_PAGE_READER` | texte | `1` coupe la lecture de pages web (`/proxy/page`, v4.7). Redéployez `worker.js` pour l'activer. |

**Google Agenda / Gmail** (facultatif) : console.cloud.google.com › nouveau projet › activer *Google Calendar API* et *Gmail API* › *Écran de consentement OAuth* (externe ; **passez-le en « Production »** sinon Google invalide la connexion au bout de 7 jours) › *Identifiants › ID client OAuth › Application Web*, URI de redirection autorisée : `https://genis-gateway.<vous>.workers.dev/oauth/google/callback`. Créez un espace KV (`npx wrangler kv namespace create GENIS_KV`) et liez-le au Worker sous le nom `GENIS_KV`, ajoutez `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et `TOKEN_ENC_KEY` (longue phrase aléatoire). Puis **Réglages › Comptes connectés › Connecter Google**. Vous choisissez les permissions ; vous pouvez les révoquer à tout moment.

### 3. Parler à G.E.N.I.S

Touchez le micro sous l'onde (ou `Alt+M`), ou écrivez dans la barre du bas. Exemples : *« Mets un minuteur de 10 minutes »*, *« Quelle est la météo demain à Lyon ? »*, *« Mets du R&B »*, *« Réveille-moi à 7h30 »*, *« Itinéraire de Paris à Lyon en train »*, *« Quand je dis bonne nuit, mets ma playlist de nuit »*, *« Organise-moi une semaine à Athènes avec 1 500 € »*.

Atelier : *« Modélise une double hélice d'ADN »*, *« Trace sin(x) de −pi à pi »*, *« Éclate le modèle »*, *« Range les fenêtres »*, *« Lance un diagnostic »*, ou l'icône cube du dock. Glissez un fichier `.glb`, `.obj` ou `.stl` sur la barre de saisie (ou dans une visionneuse) pour l'ouvrir en 3D.

Raccourcis : `Alt+M` micro · `/` saisie · `Ctrl/Cmd+K` vue d'ensemble des espaces · `Alt+1…8` changer d'espace · `Alt+W` Atelier · `Échap` interrompre ou fermer. Barre de titre d'une fenêtre sélectionnée : flèches = déplacer, `Maj`+flèches = redimensionner, `Entrée` = agrandir, `Suppr` = fermer. Poignée en bas à droite : glisser à la souris ou au doigt ; une fois la poignée sélectionnée, flèches = ajuster la taille (`Maj` = pas accéléré).

### 4. L'installer comme une application de bureau

**Choix retenu : rester une PWA hébergée sur GitHub Pages, installable.** Une application Electron/Tauri n'apporterait rien d'utile ici : la PWA tourne déjà dans sa propre fenêtre avec une icône sur le bureau, fonctionne aussi sur téléphone et tablette (une app de bureau non), se met à jour toute seule, et le micro et la 3D (WebGL) y sont aussi rapides. Une app native ajouterait de la surface d'attaque (accès au système de fichiers, Node.js) et des binaires à signer pour Windows et macOS. En revanche, pour la sécurité, **donnez à G.E.N.I.S sa propre origine** (voir `SECURITY.md › Isoler G.E.N.I.S`) : c'est ce qui compte vraiment pour les autorisations du navigateur et le partage de stockage.

- **Windows / macOS / Linux (Chrome ou Edge)** : ouvrez G.E.N.I.S, puis menu ⋮ › *Caster, enregistrer et partager › Installer la page en tant qu'application* (Chrome) ou ⋯ › *Applications › Installer ce site en tant qu'application* (Edge), ou *Réglages › Application › Installer*. Une icône G.E.N.I.S apparaît sur le bureau et dans le menu Démarrer / le Launchpad ; l'application s'ouvre dans sa propre fenêtre, avec une barre de titre intégrée au HUD.
- **macOS (Safari 17+)** : *Fichier › Ajouter au Dock*.
- **iPhone / iPad** : Safari › *Partager › Sur l'écran d'accueil*. **Android** : Chrome › *Installer l'application*.
- Raccourci de l'icône (clic droit / appui long) : *Atelier 3D*.

---

## Mise à jour depuis la version précédente

**Depuis la v3** : envoyez tous les fichiers de l'archive (ils remplacent ceux du même nom ; deux envois si GitHub refuse le premier, voir plus haut). Aucun fichier n'est à supprimer et **`worker.js` n'a pas changé** : inutile de redéployer la passerelle. Vos conversations, souvenirs, règles, permissions et réglages sont conservés. Au premier lancement, le service hors ligne se met à jour (« Une mise à jour est prête : rechargez la page »).

**Depuis une version plus ancienne** : même chose, puis **supprimez** ces fichiers devenus inutiles (ouvrir le fichier › icône corbeille › *Commit*) : `index.html.orig`, `index.js`, `tools.js`, `README-ARCHITECTURE.md`, et **redéployez `worker.js`**.

---

## Développement

```bash
npm install          # outils de test et de construction des bibliothèques : l'application n'a aucune dépendance à l'exécution
npm run serve        # http://localhost:8080 (ou : python3 -m http.server 8080) — serveur local de test
npm run verify       # contrôle syntaxique + tests métier/sécurité/Atelier + test de fumée de l'interface
npm run vendor       # régénère les fichiers vendor-* depuis les versions épinglées (empreintes mises à jour dans vendor-manifest.json)
npm run worker:dev   # passerelle en local (copiez .dev.vars.example en .dev.vars)
```

Il n'y a **pas d'étape de build** : ce que vous voyez dans le dépôt est exactement ce que le navigateur charge. Après avoir ajouté ou renommé un fichier `.js`, ajoutez-le à la liste `SHELL` de `sw.js` (un test vous prévient si vous l'oubliez) et changez `VERSION` pour forcer la mise à jour du cache. Les bibliothèques lourdes (`vendor-*`) ne sont pas préchargées : elles sont mises en cache à leur première utilisation ; changez `LIB` dans `sw.js` si vous les régénérez.

## Où se trouve quoi

| Rôle | Fichiers |
|---|---|
| Interface | `index.html`, `styles.css`, `ui.js`, `panels.js`, `cards.js`, `modals.js`, `waveform.js`, `app.js` |
| Matière ferrofluide, HUD, fenêtres | `waveform.js` (simulation : cœur, gouttelettes, réseau), `ferrofluid.js` (rendu WebGL2), `hud.js` (télémétrie, démarrage, diagnostic), `windows.js` (gestionnaire de fenêtres), `atelier.js` (types de fenêtres) |
| Atelier 3D / graphiques | `model-spec.js` (scènes sûres et catalogue, y compris les six ressources 3D), `modeler.js` (visionneuse three.js et chargement à la demande), `plotter.js`, `connector-studio.js`, `models/` |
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
| Docs | `README.md`, `ARCHITECTURE.md`, `SECURITY.md`, `INTEGRATIONS.md`, `FEATURES.md`, `SENSE-MODE.md`, `THIRD_PARTY_NOTICES.md`, `models/README.md` |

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
- Toutes les apps hébergées sur `sopp24.github.io` **partagent la même origine navigateur** — stockage **et autorisations du navigateur** : voir `SECURITY.md › Isoler G.E.N.I.S` (une organisation GitHub gratuite suffit).
- **Atelier 3D** : glTF uniquement autonome (`.glb`, ou `.gltf` aux ressources intégrées) ; les compressions Draco/KTX2 ne sont pas prises en charge ; 60 Mo et 3 millions de triangles maximum. Sans IA, les préréglages procéduraux, les six ressources 3D du catalogue, déjà versionnés dans `models/`, les courbes et les surfaces restent disponibles ; les modèles sur mesure demandent la passerelle.
- La lecture de l'ancien format Excel `.xls` a été retirée (bibliothèque vulnérable) : utilisez `.xlsx` ou `.csv`.
