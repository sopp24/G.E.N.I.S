# État par rapport au cahier des charges

**Réel** : fonctionne et est testé (logique + interface simulée). **Partiel** : fonctionne avec des limites dites clairement. **Préparé** : architecture et déclaration prêtes, inactif. Voir `INTEGRATIONS.md` pour le détail par service.

| Exigence | État | Où |
|---|---|---|
| Orchestrateur (comprendre → planifier → agir → vérifier → répondre), pas un simple chat | Réel | `brain.js`, `executor.js`, `agents.js` |
| Onde blanche ferrofluide réactive (micro et voix), 7 états, mobile fluide | Réel | `waveform.js` |
| Voix expressive (intonation, pauses, émotions par contexte), moteur remplaçable | Réel (voix neuronale : à valider sur vos clés) | `tts.js`, `worker.js` |
| Micro activable/coupable, état très clair, jamais d'écoute simulée | Réel | `voice.js`, `ui.js` |
| Saisie texte + navigation permanente (rail vertical sur ordinateur, barre d'onglets + « Plus » sur téléphone), barre de commande unique (pièce jointe, saisie, micro, envoi), scène encadrée, conversation en colonne ou entre la matière et la saisie | Réel | `ui.js`, `styles.css`, `index.html` |
| Historique, recherche, mémoire structurée visible/modifiable, rappel par date | Réel | `memory.js`, `panels.js` |
| Commandes personnalisées (phrase → actions) et automatisations (heure, date, événement) | Réel | `automations.js`, `scheduler.js` |
| Multitâche : espaces parallèles, onglets, vue d'ensemble | Réel | `spaces.js`, `ui.js` |
| Contrôle d'apps : API officielles d'abord, jamais de simulation, repli « ouvrir la page » | Réel | `connectors.js`, `executor.js` |
| Architecture modulaire connecteurs/agents/outils | Réel | `connector-*.js`, `agents.js` |
| SOPP Language / Pharma SOPP / SOPP Agents | Partiel (pont à implémenter côté SOPP) | `connector-sopp.js` |
| Deezer | Partiel | `connector-deezer.js` |
| Météo | Réel | `connector-weather.js` |
| Module voyage (transport, logement, planning, budget) | Réel pour planning et budget ; prix et réservations : liens préparés | `connector-travel.js` |
| Maison connectée | Préparé | `connectors-prepared.js` |
| Google Agenda, Gmail | Réel (après configuration OAuth) | `connector-google.js`, `worker.js` |
| Google Maps | Partiel (OpenStreetMap + liens officiels) | `connector-maps.js` |
| Google Docs / Sheets / Slides | Préparé | `connectors-prepared.js` |
| Réservations (restaurant, coiffeur, cinéma, VTC) | Partiel (recherche réelle, réservation préparée) | `connector-booking.js` |
| Module IA multi-modèles, calcul, synthèse, rédaction, minuteurs | Réel | `worker.js`, `brain.js` |
| Slack, Discord, Outlook, Teams | Préparé | `connectors-prepared.js` |
| Divertissement vidéo | Partiel (ouverture) | `connector-media.js` |
| Achats (Vinted, Leboncoin, Amazon…) | Partiel (recherche filtrée + liste de souhaits) | `connector-shopping.js` |
| Santé/administratif, Pronote, BNP | Préparé / Prévu (règles renforcées) | `connectors-prepared.js` |
| Actualités multi-sources | Réel (via la passerelle) | `connector-knowledge.js` |
| SNCF | Préparé (+ liens) | `connectors-prepared.js` |
| Réveil et actions programmées | Partiel (limites des PWA, export `.ics`) | `scheduler.js` |
| Comptes connectés (voir, permissions, révoquer, reconnecter) | Réel pour Google ; autres préparés | `panels.js` |
| Niveaux 1–4, permissions centralisées, confirmations intelligentes | Réel | `security.js`, `permissions.js` |
| Authentification forte pour les paiements (phrase + deux touches, hash, récupération) | Réel (aucun paiement réel branché) | `strong-auth.js`, `modals.js` |
| Sécurité des fichiers (lire / modifier / supprimer séparés) | Réel | `connector-files.js`, `files.js` |
| Interface des actions en direct, historique des tâches, notifications | Réel | `ui.js`, `executor.js`, `notifications.js` |
| Erreurs compréhensibles, jamais de réussite fictive | Réel | `executor.js`, `brain.js` |
| Responsive (ordinateur, tablette, mobile), accessibilité | Réel | `styles.css`, `ui.js` |
| Réglages complets, PWA installable, hors ligne partiel | Réel | `panels.js`, `sw.js`, `manifest.webmanifest` |
| Dépôt prêt pour GitHub (modules à la racine, ressources regroupées en sous-dossiers), vérifications locales (`npm run verify`), variables d'environnement, docs | Réel | ce dépôt |
| **v4.14.12 — Catalogue GLB local** (ADN, Cerveau, Cœur, Réacteur ARC ; six ressources autonomes chargées à la demande depuis `models/`, sans IA) | Réel | `model-spec.js`, `modeler.js`, `models/` |
| **v4.20 — Gel du curseur SENSE** (main gauche pouce-index pincés + auriculaire levé : le curseur droit reste immobile pour cliquer précisément ; zoom à deux mains suspendu pendant le gel) | Réel | `gestures.js`, `sense.js` |
| **v4.19 — Déplacement SENSE dans la vue 3D** (pincement + petit doigt levé = se déplacer verticalement et horizontalement ; pincement seul = pivoter ; indication « Déplacer » près du curseur) | Réel | `gestures.js`, `sense.js`, `modeler.js` |
| **v4.15 — Navigation dans la vue 3D** (zoom vers la surface sous le pointeur, croix de navigation, clavier, Alt+molette, double-clic pour cadrer une pièce, cadrage exact par pièces, réajustement après éclatement, garde-fou anti-perte) | Réel | `model-view.js`, `modeler.js` |
| **v4.7 — Atelier 3D éditable** (sélection, glisser-déplacer, inspecteur, clavier, ajout, duplication, suppression, annuler/rétablir, aimantation, export STL/OBJ/JSON, analyse chiffrée) | Réel | `model-edit.js`, `model-editor.js`, `modeler.js` |
| **v4.7 — Pages web** (fenêtre isolée, mode lecture, plusieurs fenêtres ; l'IA ouvre ou lit une page ; Wikipédia en direct, autres sites via la passerelle) | Réel (lecture hors Wikipédia : passerelle à jour) | `webview.js`, `web-read.js`, `web-url.js`, `connector-web.js`, `worker.js` |
| **v4.7 — Constats** (rapport local modifiable, gravité, source page ou pièce, export Markdown ; alimenté par vous, l'analyse du modèle ou l'IA) | Réel | `findings.js`, `report.js` |
| **v4.6 — Thème JARVIS** (hologramme de particules orange avec anneaux, cœur blanc et éclairs cyan réactifs au son, réseau neuronal lié aux actions en cours, interface bleu nuit à cadres HUD, Atelier 3D holographique ; repli Canvas 2D) | Réel | `holo.js`, `waveform.js`, `styles.css`, `modeler.js` |
| **v4.17 — Thème Doom, magie verte** (la matière devient une énergie mystique : plasma, tentacules, hexagramme, cercles de runes, Kirby Krackle, éclairs entre les nœuds, magie rouge en erreur, or en confirmation ; interface en armure : plaques d'acier biseautées et rivetées, drap vert plissé, masque de fer, voyants verts ; repli Canvas 2D) | Réel | `magic.js`, `waveform.js`, `styles.css` |
| **v4.16 — Thème Doom** (remplace le thème sombre ; modèles 3D holographiques verts ; migration automatique de l'ancien réglage « Sombre ») | Réel | `styles.css`, `waveform.js`, `modeler.js`, `plotter.js`, `storage.js` |
| **v4.3 — Thèmes et confort de lecture** (sombre par défaut avec matière argent clair, clair en option avec interface blanche et matière grise, automatique, couleurs centralisées en variables, contrastes AA, état en phrase lisible, un seul bouton principal dans la barre de commande, onglet actif repéré par une pastille, graphiques et matière adaptés au thème) | Réel | `styles.css`, `ui.js`, `ferrofluid.js`, `plotter.js` |
| **v4.1 — DA ferrofluide** (une seule matière blanche/argent : cœur à pics réactif au son, orbite de gouttelettes, réseau neuronal liquide relié aux actions réellement en cours, anneau liquide de confirmation, limaille et ondes de surface ; WebGL2 avec repli Canvas 2D) | Réel | `waveform.js`, `ferrofluid.js`, `styles.css` |
| **v4 — HUD** (matière réactive aux états, télémétrie mesurée, démarrage avec vraies vérifications, salutation, formule d'adresse) | Réel | `hud.js`, `styles.css` |
| **v4 — Personnalité JARVIS** (majordome numérique, propositions de suite, annonces sobres) | Réel (avec IA) | `brain.js` |
| **v4 — Fenêtres flottantes** (ouvrir, déplacer et redimensionner chaque fenêtre indépendamment à la souris, au doigt ou au clavier, y compris en mode compact ; réduire, agrandir, organiser, corbeille, restauration) | Réel | `windows.js`, `styles.css`, `atelier.js` |
| **v4 — Modélisation 3D** (préréglages, scènes sur mesure par l'IA, surfaces z = f(x, y), fichiers GLB/glTF/OBJ/STL, vue éclatée, sélection, modes, capture) | Réel (sur mesure : avec IA) | `model-spec.js`, `modeler.js`, `connector-studio.js` |
| **v4 — Graphiques** (fonctions, séries, zoom, lecture des valeurs, export PNG) | Réel | `plotter.js` |
| **v4 — Diagnostic système** (mesures réelles, fenêtre et carte) | Réel | `hud.js`, `connector-studio.js` |
| **v4 — SENSE mode** : activation optionnelle, consentement, démarrage animé, indicateur, curseur en goutte de métal (halo, détection, réaction), 7 gestes, calibration, sensibilité, anti-déclenchements, menu rapide, pause, aperçu local | Réel (testé dans Chrome : vidéos de mains réelles et mains simulées) | `gestures.js`, `sense.js` |
| **v4 — Bibliothèques auto-hébergées, CSP sans CDN, télémétrie neutralisée, XLSX sans SheetJS** | Réel | `vendor-*`, `files.js`, `index.html`, `sw.js` |

## Non fait volontairement

Paiements réels, achats automatiques, lecture de Vinted/Leboncoin/Doctolib/Pronote/banque (aucune voie officielle ou trop risquée), contrôle de lecture Netflix/YouTube, commandes « suivant/volume » dans Deezer, réveil système natif, streaming des réponses (prévu), application native (jugée inutile : la PWA s'installe sur le bureau, voir `README.md`).
