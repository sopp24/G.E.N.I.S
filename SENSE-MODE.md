# SENSE mode

> Référence utilisateur et technique du pilotage de G.E.N.I.S par gestes. Ce document décrit l'implémentation du dépôt : activation, commandes, réglages, sécurité, fonctionnement interne et dépannage.

## 1. Présentation

Le SENSE mode permet de piloter une partie de l'interface avec une ou deux mains placées devant la webcam. Il complète la souris, le clavier, l'écran tactile et la voix ; il ne les remplace pas.

Le principe :
1. La caméra observe les mains, uniquement après une activation explicite.
2. Le moteur de vision local repère jusqu'à deux mains et calcule 21 points de repère par main.
3. Le moteur de gestes interprète les positions et les mouvements : pointer, pincer, glisser, maintenir, ouvrir la main, balayer ou zoomer.
4. G.E.N.I.S transforme ces événements en actions d'interface : clic, déplacement de fenêtre, défilement, changement d'espace, manipulation d'un modèle 3D ou d'un graphique, etc.

Le curseur prend la forme d'une goutte métallique. Tant que SENSE est actif, **le pointeur de la souris est masqué** : il réapparaît dès que vous touchez au pavé tactile ou à la souris (déplacement, clic, défilement), puis disparaît de nouveau après 2,5 secondes sans y toucher. L'élément visé peut être mis en évidence. Les états du système (démarrage, suivi, calibration, pause, erreur) sont indiqués dans l'interface.

## 2. Conditions nécessaires

- **Une caméra** accessible par le navigateur. Le mode demande un flux vidéo ; il ne demande pas l'accès au microphone.
- **Un contexte sécurisé** : HTTPS, ou localhost pour le développement.
- **Un navigateur récent** qui prend en charge `navigator.mediaDevices.getUserMedia` et WebAssembly.
- **Une autorisation caméra** accordée au site dans le navigateur ou le système.
- **Un accès direct à l'application** si un aperçu intégré ou une iframe ne transmet pas l'autorisation caméra.

Le dépôt utilise GitHub Pages en HTTPS. Les environnements d'aperçu intégrés qui bloquent la caméra peuvent rendre le mode indisponible : dans ce cas, ouvrir l'application directement dans le navigateur ou l'installer comme PWA.

Au premier chargement du moteur et de son modèle, le téléchargement peut représenter environ **23 Mo**. Les bibliothèques et le modèle sont hébergés dans le dépôt ; le service worker les met en cache à leur première utilisation.

## 3. Activer, mettre en pause et quitter

### Activation manuelle

- Touchez le bouton **SENSE** dans la barre supérieure.
- Ou ouvrez **Réglages** puis la section **SENSE mode (gestes)** et choisissez **Activer le SENSE mode**.
- Raccourci clavier : **`Alt+J`**. Ce raccourci active ou désactive le mode.

Lors de la première activation, une fenêtre explique l'utilisation de la caméra et les gestes. Cliquez sur **Activer la caméra** pour poursuivre. La case *Ne plus afficher cette explication* mémorise le choix d'affichage de cette explication sur cet appareil ; elle ne permet pas à la caméra de se lancer toute seule. Une activation manuelle reste nécessaire.

### Activation par commande vocale ou textuelle

Le traitement local des commandes de G.E.N.I.S reconnaît notamment :

| Demande | Effet |
|---|---|
| « Active le mode SENSE » ; « Allume le suivi des mains » ; « Lance le mode gestuel » | Ouvre la demande de consentement avant l'activation. |
| « Désactive le mode SENSE » ; « Coupe la caméra » ; « Arrête le suivi des mains » | Désactive le mode et coupe la caméra. |
| « Calibre le mode SENSE » ; « Recalibre le curseur » | Lance la calibration si le mode est actif. |

Une demande vocale, textuelle ou un lien externe ne peut jamais allumer directement la caméra : la fenêtre de consentement est imposée et exige un clic explicite. Aucun fournisseur d'IA distant n'est nécessaire pour ces commandes locales simples.

Un lien contenant `?action=sense` peut également ouvrir la demande de consentement ; il ne démarre pas la caméra à lui seul.

### États visibles

Le bouton d'état dans la barre supérieure reste visible pendant l'utilisation de la caméra. Il indique notamment :

- **Désactivé** : aucune caméra utilisée par le SENSE mode.
- **Démarrage** : ouverture du flux vidéo et chargement du modèle.
- **Actif / main détectée** : le suivi fonctionne.
- **Calibration** : les cibles de calibration sont affichées.
- **En pause** : le suivi des gestes est suspendu, mais le flux caméra reste actif pour reconnaître le geste de reprise.
- **Erreur** : le démarrage ou le suivi a échoué ; le message indique la cause détectée.

### Pause et reprise

- Menu rapide **Pause** : arrête l'interprétation normale des gestes.
- **`Alt+P`** : met en pause ou reprend le suivi lorsque le mode est actif.
- Pour reprendre avec la main : présentez la main ouverte et immobile environ 0,9 seconde.

En pause, le flux caméra reste actif ; le moteur vérifie périodiquement si la main ouverte est présentée afin de permettre la reprise.

### Désactivation

Choisissez **Quitter** dans le menu rapide, touchez le bouton SENSE actif, utilisez `Alt+J` ou demandez « Désactive le mode SENSE ». La désactivation arrête les pistes vidéo, ferme le moteur de vision, enlève le curseur et l'aperçu.

Le flux est également arrêté lorsque la page est quittée. Si l'onglet passe en arrière-plan, la caméra est coupée ; au retour dans l'onglet, le suivi redémarre automatiquement si le mode était toujours actif. Si le verrou d'accès SOPP Agents se referme, G.E.N.I.S coupe immédiatement la caméra et le microphone.

## 4. Commandes gestuelles

Les gestes sont reconnus uniquement lorsque le centre de la paume reste dans le cadre pointillé. Une main dont la paume sort de cette zone cesse immédiatement de piloter SENSE ; un appui en cours est annulé, jamais converti en clic. La **main droite** reste toujours le pointeur principal (clic, glisser, survol, menu et navigation), même lorsque la gauche est visible. La **main gauche ne clique jamais** : elle conserve les commandes secondaires comme le zoom à deux mains, le zoom pousser-tirer expérimental et le rapprochement des pièces. Pour éviter les déclenchements involontaires, le moteur confirme le pincement sur plusieurs images, applique un filtrage du curseur et impose un court délai entre deux clics.

| Commande | Geste | Action |
|---|---|---|
| **Pointer** | Levez l'index et repliez les autres doigts. | Le curseur suit le bout de l'index. Visez un bouton, un onglet, un lien ou un autre élément interactif. |
| **Cliquer** | Avec la **main droite**, touchez le pouce et l'index, puis séparez-les sans déplacer sensiblement la main. | Déclenche un clic sur l'élément visé. La main gauche ne déclenche jamais de clic. La position du clic est mémorisée juste avant le pincement pour limiter les dérapages. |
| **Cliquer au survol** | Gardez l'index levé **immobile sur un bouton pendant 0,7 seconde**. | Un anneau se remplit autour du curseur, puis le bouton est cliqué. Fonctionne sur les boutons, onglets, liens, interrupteurs et cases à cocher. Voir les précisions ci-dessous. |
| **Glisser** | Avec la **main droite**, pincez, maintenez le pincement, déplacez la main, puis relâchez. | Déplace une fenêtre depuis sa barre de titre, fait glisser un élément compatible, fait défiler une zone ou règle un curseur. |
| **Redimensionner** | Avec la **main droite**, pincez la poignée en bas à droite de la fenêtre, maintenez le pincement, puis faites glisser en diagonale avant de relâcher. | Modifie la taille de la fenêtre sélectionnée, y compris sur téléphone en mode compact. Le contenu (3D, graphique ou page) est recalculé à la nouvelle taille. |
| **Manipuler un modèle ou un graphique** | Pincez puis déplacez la main au-dessus du contenu. | Transmet le déplacement au contenu lorsqu'il prend en charge cette interaction : rotation d'un modèle 3D (y compris les modèles GLB du catalogue de l'Atelier) ou déplacement d'un graphique, par exemple. |
| **Régler la vue éclatée** | Placez la **main droite** en V (index et majeur levés, annulaire et auriculaire repliés), stable **0,7 seconde** au-dessus du modèle, puis gardez le V pour augmenter progressivement l'écartement. Utilisez le même geste avec la **main gauche** pour réduire l'écartement et rapprocher les pièces. | Après le délai initial de 0,7 s, l'écartement évolue tant que le V est maintenu. Dès que le V est relâché, la progression s'arrête et la position atteinte est conservée. Le geste ne clique pas et ne déplace pas le modèle ; il fonctionne sur un modèle 3D composé de plusieurs pièces. |
| **Zoom à deux mains** | Pincez avec les deux mains en même temps. Écartez-les pour agrandir ; rapprochez-les pour réduire. | Les deux mains contribuent au zoom d'un modèle 3D ou d'un graphique compatible, sans donner de capacité de clic à la main gauche. Cela ne zoome pas toute la page. |
| **Zoom « pousser-tirer »** | Avec une main pincée, avancez ou reculez la main pour modifier la profondeur apparente. | Zoom expérimental sur un contenu compatible. Cette option est désactivée par défaut. |
| **Balayer / naviguer** | Ouvrez la main et effectuez un mouvement horizontal rapide. | Balayez vers la gauche pour passer à l'espace ou au panneau suivant ; vers la droite pour revenir au précédent. |
| **Ouvrir le menu rapide** | Présentez la main ouverte, doigts tendus, sans mouvement marqué pendant environ **0,9 seconde**. | Ouvre le menu circulaire autour du curseur. Refaire le geste ferme le menu. |

### Précisions sur les gestes

**Clic au survol — règles de fonctionnement**

- Seul l'**index levé** compte : main ouverte, poing ou pincement n'ont aucun effet.
- Il faut rester dans un **petit rayon** (environ 50 px) : traverser un grand bouton sans s'y arrêter ne clique pas. Un tremblement très bref ne remet pas le compteur à zéro.
- Après un clic, le bouton est **verrouillé** : pas de second clic tant que vous n'avez pas quitté l'élément. Les boutons à bascule ne s'ouvrent donc pas et ne se referment pas en boucle. Même règle après un clic par pincement.
- **Jamais sur les actions importantes** : confirmations, suppressions, effacements et pavé de l'authentification forte restent réservés au pincement maintenu 1,5 s (ou au clavier ou à l'écran pour le niveau 4).
- **Jamais sur les champs qui changent de valeur** (listes déroulantes, curseurs, zones de saisie) : ils restent au pincement.

- Un pincement devient un clic au relâchement s'il n'y a pas eu de déplacement significatif.
- Si la main se déplace pendant le pincement, le moteur passe en glisser-déposer ; il ne produit alors pas de clic à la fin.
- Si la main disparaît pendant un appui, le geste est annulé après le délai de perte de suivi : le moteur évite de transformer une disparition en clic.
- Fermer simplement le poing n'est pas un clic.
- Le balayage est activable ou désactivable dans les réglages. Le sens du balayage est celui du mouvement de la main à l'écran.
- Le zoom à deux mains nécessite deux pincements détectés simultanément ; il prend pour cible le modèle 3D ou le graphique situé sous le centre du geste.
- Le **geste V** règle la vue éclatée en continu sur un modèle 3D multi-pièces. Gardez l'index et le majeur levés, l'annulaire et l'auriculaire repliés, et stabilisez la main pendant **700 ms** : l'ajustement commence ensuite. Le **V de la main droite** écarte progressivement les pièces ; le **V de la main gauche** les rapproche. Relâcher le V arrête immédiatement l'ajustement sans rassembler automatiquement le modèle : l'écartement atteint est conservé. Pour reprendre ou inverser le mouvement, reformez simplement le V avec la main souhaitée.
- Dans la barre d'outils du modèle 3D, le bouton **Éclater / Rassembler** est volontairement plus grand, aimanté par le curseur SENSE comme les autres boutons interactifs et animé lorsque la vue éclatée est active. Le curseur **Amplitude** permet ensuite de régler finement l'écartement.

## 5. Les six commandes du menu rapide

Le menu circulaire se présente autour du curseur. Visez l'une des commandes, puis pincez pour la sélectionner. Si aucune commande n'est choisie, le menu se ferme automatiquement après environ **7 secondes**.

| Commande | Fonction |
|---|---|
| **Pause** | Suspend le suivi normal. La caméra reste active afin de détecter la main ouverte qui permet de reprendre. |
| **Micro** | Active ou coupe le microphone de G.E.N.I.S. |
| **Accueil** | Ferme le panneau ouvert et revient à la conversation / l'écran d'accueil. |
| **Ranger** | Réorganise les fenêtres ouvertes en mosaïque. |
| **Calibrer** | Lance la calibration des coordonnées du curseur. |
| **Quitter** | Désactive le mode et coupe le flux caméra. |

## 6. Calibration du curseur

La calibration adapte les coordonnées détectées par la caméra à la zone d'écran utilisée.

À la première activation, si aucune calibration n'est enregistrée, G.E.N.I.S ouvre automatiquement cette étape :

1. Pointez la cible affichée **en haut à gauche** avec l'index.
2. Pincez pour enregistrer le premier point.
3. Pointez la cible **en bas à droite**.
4. Pincez une seconde fois pour enregistrer le point.

Le moteur calcule la zone utile et l'étend à l'écran. Si les deux points sont trop proches ou inversés, la calibration demande de recommencer.

Seule une partie centrale de cette zone (78 %) couvre tout l'écran : un geste plus court suffit pour aller d'un bord à l'autre, et la main reste au centre de l'image, là où la détection est la plus fiable. Cette zone est dessinée en pointillés dans l'aperçu caméra. Le moteur n'accepte une main que si ses 21 points sont à l'intérieur du cadre ; dès qu'un doigt ou le poignet franchit la bordure, la main entière disparaît de l'aperçu et ses commandes sont coupées. Un appui droit en cours est annulé immédiatement.

Dans la fenêtre de calibration, deux options sont proposées :

- **Réglages par défaut** : applique la calibration standard.
- **Annuler** : ferme l'étape sans enregistrer une nouvelle calibration.

Vous pouvez relancer la calibration depuis **Réglages › SENSE mode (gestes) › Calibrer** ou depuis le menu rapide. **Réinitialiser la calibration** efface la valeur enregistrée ; une nouvelle calibration sera proposée à la prochaine activation.

## 7. Réglages disponibles

Les réglages se trouvent dans **Réglages › SENSE mode (gestes)**. Ils sont mémorisés dans les paramètres locaux de l'application.

| Réglage | Fonction |
|---|---|
| **Repère du doigt** | Affiche ou masque le curseur visuel qui suit l'index. |
| **Aperçu caméra** | Affiche une miniature locale de la vidéo avec le squelette des points de la main détectée et, en pointillés, la zone qui couvre l'écran. |
| **Fluidité du curseur** | De **1 (très réactif)** à **10 (très lisse)**. Une valeur élevée stabilise davantage le curseur ; une valeur basse le fait réagir plus vite. |
| **Amplitude** | Règle l'échelle du déplacement. Une valeur plus élevée réduit la zone de la caméra qui couvre l'écran : un mouvement de main plus petit traverse l'écran. Plage : 0,6 à 2,2. |
| **Clic au survol** | Active ou désactive le clic par immobilité de l'index (activé par défaut). |
| **Durée du survol** | Temps d'immobilité avant le clic : de **0,4 s** (rapide) à **1,5 s** (prudent). Valeur par défaut : **0,7 s**. |
| **Sensibilité du pincement** | De **1 (pincement franc)** à **10 (plus léger)**. Réduisez la valeur si les clics se déclenchent trop facilement ; augmentez-la si vous avez du mal à pincer. |
| **Main de commande** | Fixe : main droite. |
| **Image miroir** | Activée par défaut : un mouvement de la main vers la droite déplace le curseur vers la droite à l'écran. |
| **Navigation par balayage** | Autorise ou interdit le changement d'espace/panneau par mouvement horizontal de la main ouverte. |
| **Zoom à deux mains** | Active ou désactive le zoom en écartant ou rapprochant les mains pincées. |
| **Zoom « pousser-tirer »** | Active le zoom à une main expérimental, par changement de profondeur de la paume pendant le pincement. Désactivé par défaut. |
| **Confirmer par geste** | Autorise les confirmations protégées par pincement maintenu. Activé par défaut. |
| **Mise en évidence** | Souligne l'élément interactif visé par le curseur. |
| **Sons de retour** | Émet un petit son lors de la reconnaissance d'un geste ou d'un état. |

La section propose aussi **Calibrer**, **Réinitialiser la calibration** et, lorsque l'explication a été masquée, **Réafficher l'explication**.

## 8. Sécurité et confidentialité

La caméra est facultative. Le système est conçu pour qu'aucune activation ne se fasse sans action explicite de l'utilisateur.

- La caméra est demandée via l'API du navigateur avec un flux **vidéo uniquement** ; le microphone est indépendant.
- Les images sont analysées sur l'appareil par MediaPipe et WebAssembly auto-hébergés. Elles ne sont ni enregistrées, ni envoyées à une API, à la passerelle ou à un fournisseur d'IA.
- Le moteur utilise les points de repère de la main pour les gestes ; il ne conserve pas les images d'une image à l'autre.
- L'aperçu caméra, s'il est activé, est une miniature locale. Il n'est pas transmis.
- Un indicateur d'état signale lorsque la caméra est active.
- La caméra s'arrête à la désactivation, à la fermeture de la page, au verrouillage de l'application ou lorsque l'onglet passe en arrière-plan.
- La préférence qui permet de ne plus afficher l'explication de consentement n'est pas importée depuis une sauvegarde : le consentement est propre à l'appareil.
- SENSE ne donne pas accès à un outil permettant à l'IA distante d'allumer la caméra.

### Actions protégées

Les confirmations sensibles ne doivent pas être déclenchées par inadvertance :

- Les boutons protégés (confirmations, suppressions et éléments marqués comme sensibles) nécessitent un pincement maintenu **1,5 seconde**. Une jauge visuelle indique la progression.
- Un pincement bref sur un élément protégé ne le valide pas.
- Si **Confirmer par geste** est désactivé, les confirmations protégées doivent être effectuées avec la souris, le clavier ou l'écran tactile.
- L'authentification forte et les actions sensibles de niveau 4 ne peuvent pas être validées par geste. Le clavier ou l'écran réel est requis.
- Le pavé d'authentification forte ne peut pas être piloté par le curseur gestuel.

## 9. Fonctionnement technique

### Chaîne de traitement

1. **Acquisition vidéo** — `sense.js` ouvre la caméra frontale avec une définition idéale de 640 × 480 et une cadence cible de 30 images/seconde.
2. **Chargement du modèle** — le module charge le modèle Hand Landmarker et les fichiers MediaPipe auto-hébergés depuis le dépôt.
3. **Détection** — MediaPipe fonctionne en mode vidéo, avec un maximum de deux mains et des seuils de confiance pour la détection, la présence et le suivi.
4. **Analyse des mains** — `gestures.js` reçoit les 21 points de chaque main et calcule les poses, la position du poignet, le bout de l'index et le rapport de distance pouce-index.
5. **Filtrage et calibration** — le filtre One Euro stabilise le curseur, puis la transformation applique le miroir, la calibration et l'amplitude.
6. **Interprétation** — le moteur émet des événements comme `press`, `click`, `drag`, `zoom`, `swipe`, `palm` ou `explode`. Les événements de pointeur proviennent exclusivement de la main droite ; les deux mains peuvent contribuer au zoom et chaque main garde son sens propre pour la vue éclatée (droite : écarter, gauche : rapprocher).
7. **Action** — `sense.js` transmet l'événement au contrôle visé, au gestionnaire de fenêtres ou au contenu 3D/graphique.

### Performances

- Le moteur essaie d'abord le GPU lorsqu'il est disponible ; il bascule sur le CPU si le GPU échoue.
- Si le GPU paraît trop lent, l'application compare le temps de détection sur CPU et GPU et conserve le plus rapide.
- Le traitement limite la part de temps prise au fil principal ; sur un appareil lent, des images sont sautées plutôt que de bloquer l'interface.
- En pause, la détection est ralentie : elle continue juste assez pour reconnaître la main ouverte qui reprend le suivi.

### Résilience aux erreurs

- Le pincement doit être confirmé sur plusieurs images et utilise une hystérésis pour éviter les bascules rapides.
- Un délai réfractaire limite les clics répétés.
- La position du clic est prise avant le pincement.
- Si la main disparaît pendant un appui, l'action est annulée ; aucune activation de remplacement n'est envoyée.
- Les actions de choix de fichier nécessitent une interaction réelle avec le navigateur. SENSE affiche un avertissement et demande d'utiliser la souris ou l'écran tactile.
- Lorsqu'un champ texte est visé, le geste lui donne le focus ; la saisie se fait ensuite au clavier ou par dictée. Un menu déroulant peut avancer à l'option suivante au pincement.

## 10. Dépannage

| Symptôme | Cause possible | À faire |
|---|---|---|
| Le mode est déclaré indisponible | La page n'est pas en HTTPS, le navigateur ne propose pas `getUserMedia` ou WebAssembly, ou une iframe bloque la caméra. | Ouvrez l'application directement en HTTPS dans un navigateur récent. |
| La caméra ne démarre pas | Permission refusée, caméra absente, caméra occupée par une autre application ou restriction système. | Autorisez la caméra dans les paramètres du navigateur, fermez les applications qui l'utilisent puis réessayez. |
| Le modèle ne se charge pas | Téléchargement interrompu, fichier en cache incomplet ou blocage réseau. | Rechargez l'application et laissez le modèle se télécharger ; le premier chargement peut être plus long. |
| La main n'est pas détectée | Lumière insuffisante, main partiellement hors champ, trop proche ou trop éloignée. | Éclairez la main, gardez-la entière dans l'image et présentez-la face à la caméra. |
| Le curseur tremble | Filtrage trop réactif ou vidéo de mauvaise qualité. | Augmentez **Fluidité du curseur** et vérifiez la lumière. |
| Le curseur semble trop lent | Filtrage élevé. | Réduisez **Fluidité du curseur**. |
| Les clics partent trop facilement | Sensibilité du pincement trop légère. | Réduisez **Sensibilité du pincement** pour demander un pincement plus franc. |
| Le clic vise à côté | Calibration inadaptée ou main éloignée de la zone calibrée. | Relancez **Calibrer** et pointez précisément les deux cibles. |
| Le glisser se transforme en clic ou l'inverse | Le pincement ou le déplacement n'est pas suffisamment stable. | Pincez plus franchement, gardez le pincement pendant le mouvement et relâchez seulement à la fin. |
| Le zoom à deux mains ne fait rien | La cible n'est pas un modèle 3D ou un graphique compatible, ou le zoom est désactivé. | Placez le curseur au-dessus d'un contenu compatible et vérifiez le réglage **Zoom à deux mains**. |
| Le suivi s'arrête en changeant d'onglet | Comportement prévu pour couper la caméra en arrière-plan. | Revenez à l'onglet ; le flux redémarre si le mode est toujours actif. |

## 11. Fichiers du projet

| Fichier | Responsabilité |
|---|---|
| `sense.js` | Demande de consentement, prise en charge caméra, démarrage/arrêt, aperçu, curseur, calibration, menu rapide et traduction des gestes en actions d'interface. |
| `gestures.js` | Moteur pur de reconnaissance des poses et des gestes ; ne dépend ni du DOM ni de la caméra. |
| `panels.js` | Présentation des réglages et de l'état dans le panneau Réglages. |
| `ui.js` | Bouton d'état, raccourcis clavier et navigation entre panneaux/espaces. |
| `app.js` | Connexion des commandes vocales/textuelles, callbacks d'accueil/navigation et arrêt au verrouillage de l'application. |
| `storage.js` | Valeurs par défaut et persistance des préférences. |
| `styles.css` | Curseur, aperçu, menu rapide, calibration et états visuels. |
| `vendor-mediapipe.js`, `vendor-mediapipe.wasm`, `vendor-mediapipe-wasm.js`, `vendor-hand-landmarker.task` | Bibliothèque, moteur WebAssembly et modèle de détection auto-hébergés. |
| `sw.js` | Mise en cache des ressources de l'application et blocage de l'hôte de télémétrie MediaPipe identifié dans le projet. |
| Fichiers attendus : `models/*.glb` | Modèles 3D du catalogue de l'Atelier, disponibles lorsque les binaires correspondants sont présents dans le dépôt ; chargement à la demande sur la même origine. SENSE peut ensuite piloter la vue du modèle ouvert. |

---

Ce mode est une aide de pilotage facultative. La souris, le clavier, l'écran tactile et la voix restent disponibles à tout moment.

## Réactivité et détection

- **Caméra à 60 images par seconde** quand la webcam le permet (30 sinon) : deux fois moins d'attente entre deux images analysées.
- **Suivi tenace** : une main déjà trouvée est suivie d'image en image plutôt que redétectée, ce qui évite les pertes passagères et les sauts du curseur.
- **Filtre adaptatif** : le curseur est très stable quand la main est immobile et suit sans retard dès qu'elle bouge.
- **Anticipation** : entre deux images analysées, le curseur prolonge le mouvement en cours (au plus 70 ms, jamais pendant un pincement, pour ne pas fausser un clic).
- **Aide** : si aucune main n'est détectée pendant quelques secondes, G.E.N.I.S indique comment se placer (main face à la caméra, paume visible, 40 à 80 cm, bon éclairage).

## 12. Navigateur complet dans la fenêtre « Page Web » — évolution demandée

> **Statut : cahier des charges, pas encore une fonctionnalité livrée.** Dans la version actuelle, `webview.js` ouvre l'adresse dans un nouvel onglet du navigateur avec `window.open()`. Cette section décrit le comportement attendu pour la prochaine évolution.

### Objectif

La tuile **Atelier › Page Web** doit devenir un véritable espace de navigation utilisable **à l'intérieur d'une fenêtre G.E.N.I.S**. L'utilisateur ne doit pas être envoyé dans un onglet Chrome extérieur pour consulter un site.

La fenêtre doit afficher les vraies pages web, et pas seulement leur texte extrait en mode lecture. Elle doit permettre de naviguer librement sur Internet, comme dans un navigateur classique :

- Saisir une adresse URL ou des mots-clés dans une barre de recherche.
- Effectuer une recherche web générale (Google par défaut, ou moteur choisi dans les préférences).
- Ouvrir les résultats, suivre les liens, revenir en arrière, avancer, actualiser et revenir à la page d'accueil.
- Consulter des sites différents, et pas uniquement Wikipédia.
- Conserver la navigation dans la fenêtre G.E.N.I.S ; l'ouverture d'un lien ne doit pas provoquer systématiquement l'ouverture d'un onglet externe.

### Recherches et fenêtres G.E.N.I.S

La navigation web doit pouvoir travailler avec les capacités de G.E.N.I.S :

- Une demande comme **« cherche les dernières informations sur … »** lance une recherche web réelle.
- Les résultats utiles peuvent être présentés dans des fenêtres flottantes G.E.N.I.S, avec leur titre, leur source, un aperçu et un accès à la page complète.
- L'utilisateur peut demander d'ouvrir un résultat, un article ou plusieurs sources dans des fenêtres distinctes, sans quitter l'espace de travail.
- Une recherche lancée depuis la barre de commande de G.E.N.I.S et une recherche saisie dans la barre du navigateur doivent rester deux entrées compatibles vers le même espace de navigation.
- Les fenêtres ouvertes doivent rester déplaçables, redimensionnables, maximisables et organisables avec le gestionnaire de fenêtres existant.

Exemples de demandes attendues :

| Demande | Résultat attendu |
|---|---|
| « Ouvre Wikipédia » | Wikipédia s'affiche dans la fenêtre Page Web de G.E.N.I.S. |
| « Cherche les actualités de l'intelligence artificielle » | Une vraie recherche web est lancée ; les résultats peuvent être consultés dans G.E.N.I.S. |
| « Ouvre ce résultat dans une fenêtre » | La page complète s'ouvre dans une fenêtre flottante G.E.N.I.S. |
| « Ouvre ces trois sources dans trois fenêtres » | Trois fenêtres distinctes sont créées, chacune avec sa page. |
| « Va sur Google et cherche … » | Le moteur de recherche s'affiche dans la fenêtre Page Web et la requête est exécutée. |

### Connexion Google et mémorisation de session

L'objectif est que l'utilisateur puisse se connecter une seule fois à Google depuis l'espace de navigation, puis retrouver sa session lors des utilisations suivantes.

- La session doit être conservée par le profil du moteur de navigation, sur l'appareil de l'utilisateur.
- Les cookies, jetons et données d'authentification restent dans le stockage privé du navigateur ; ils ne sont pas copiés dans la mémoire, le stockage applicatif, les conversations ou le cloud de G.E.N.I.S.
- G.E.N.I.S ne demande jamais le mot de passe Google et ne tente pas de le mémoriser.
- La fermeture puis la réouverture de la fenêtre Page Web ne doit pas déconnecter l'utilisateur. Une commande explicite de déconnexion ou l'effacement des données du profil doit rester possible.
- Le comportement doit être expliqué clairement si l'utilisateur utilise plusieurs appareils : une session conservée localement n'est pas automatiquement synchronisée entre eux.

### Architecture et limites à respecter

G.E.N.I.S est actuellement une PWA servie depuis GitHub Pages. Une page web exécutée dans Chrome ne peut pas intégrer l'interface native de Chrome ni accéder librement au profil Chrome de l'utilisateur. `window.open()` ouvre un onglet extérieur ; une iframe ne constitue pas un navigateur complet et certains sites la refusent ou limitent leur connexion, notamment à cause de leurs règles d'intégration et de cookies.

Une vraie expérience de navigation intégrée nécessite donc une architecture dédiée, à choisir avant l'implémentation :

1. **Conteneur de bureau avec moteur Chromium** et profil persistant propre à G.E.N.I.S. C'est l'approche adaptée pour afficher les vrais sites dans les fenêtres flottantes de l'application et conserver une session Google dans ce profil.
2. **Intégration via une extension Chrome** si la priorité est d'utiliser le navigateur Chrome déjà installé et son profil existant. L'extension doit fournir un canal contrôlé entre les pages/onglets Chrome et G.E.N.I.S ; elle ne doit pas exposer les cookies ou mots de passe au code de l'application.

Un moteur Chromium intégré avec son propre profil conserve une session d'une utilisation à l'autre, mais **ne réutilise pas automatiquement le profil Chrome habituel**. Pour retrouver exactement le profil Chrome déjà connecté, l'intégration doit passer par un mécanisme Chrome explicitement autorisé, par exemple une extension. Ne pas promettre le partage du profil avec une simple iframe ou une PWA.

### Sécurité du navigateur intégré

- Le contenu d'un site externe est considéré comme non fiable.
- Une page consultée ne reçoit jamais un accès direct aux fonctions internes de G.E.N.I.S, à ses fichiers, à sa mémoire ou à ses connecteurs.
- Les actions qui créent des fenêtres ou déclenchent des recherches passent par une interface contrôlée et une liste d'actions autorisées.
- Les permissions caméra, microphone, fichiers et presse-papiers restent séparées et ne sont jamais accordées automatiquement à une page visitée.
- Les données d'authentification restent dans le profil privé du navigateur et ne sont jamais incluses dans les journaux, les rapports ou les appels à l'IA.
- Le mode lecture textuelle peut rester disponible comme solution de repli, mais il ne doit pas remplacer le navigateur complet.

### Compatibilité SENSE

Quand SENSE est actif, le navigateur intégré doit être utilisable avec les mêmes gestes que le reste de G.E.N.I.S :

- Pointer un champ d'adresse, une zone de recherche, un lien ou un bouton.
- Pincer pour appuyer, maintenir le pincement pour garder le bouton enfoncé, puis ouvrir les doigts pour relâcher.
- Glisser pour sélectionner ou déplacer lorsque le site le permet ; faire défiler une page avec le geste de défilement prévu.
- Afficher le clavier virtuel SENSE lors de la sélection d'un champ de texte.
- Respecter les pages de connexion et les étapes de sécurité : SENSE ne doit pas contourner les contrôles d'authentification.

