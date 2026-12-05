# Sécurité de G.E.N.I.S

G.E.N.I.S peut toucher à vos mails, agenda, achats, fichiers, musique, maison, banque. La sécurité est donc dans la conception, pas ajoutée après.

## Règles absolues

- **Aucun secret dans le code ni dans le dépôt.** Les clés vivent dans les secrets du Worker (`wrangler secret put`). Le navigateur ne détient aucune clé de fournisseur.
- **Aucun jeton affiché, jamais.** Les jetons OAuth restent chiffrés (AES-GCM) dans le KV du Worker.
- **Aucun identifiant envoyé au modèle.** Les résultats d'outils passent par `sanitizeForModel` (supprime les clés `token`, `secret`, `password`, `api_key`, `authorization`…). La phrase secrète n'entre jamais dans le fil de discussion.
- **Aucune réussite simulée.** Chaque résultat porte `status` et `verified` ; la « garde d'affirmations » ajoute une précision si le texte annonce une réservation, un envoi, un achat, une modification d'agenda ou une suppression sans confirmation réelle.

## Les quatre niveaux

| Niveau | Exemples | Comportement |
|---|---|---|
| 1 Lecture | météo, lire l'agenda, chercher un produit | Exécution directe (après la permission, une fois) |
| 2 Préparation | brouillon de mail, recherche d'achat, planning de voyage | Exécution directe : ne produit aucun effet extérieur |
| 3 Action | envoyer un mail, ajouter un événement, écrire un fichier, créer une automatisation | **Confirmation** avec les paramètres réels et le pourquoi ; configurable par permission (« sans confirmation ») ; confirmation vocale optionnelle |
| 4 Action sensible | paiement, virement, suppression définitive, serrure/alarme, effacer les données | **Authentification forte obligatoire**, non désactivable, jamais en arrière-plan, jamais à la voix seule |

Autres garde-fous : interprétation ambiguë ⇒ confirmation même au niveau 3 ; une automatisation ne peut contenir aucune action de niveau 4 ; si vous êtes absent, une action de niveau 3 est mise en attente dans les notifications.

## Authentification forte (paiements et actions sensibles)

**Phrase secrète** (≥ 14 caractères, ≥ 3 mots ; saisie ou dictée) **+ deux touches maintenues 1,2 s** (par défaut Ctrl gauche + Maj gauche ; pastilles tactiles sur mobile). Seuls les événements clavier réels (`isTrusted`) comptent : un script qui simule des touches échoue.

- La phrase n'est **jamais stockée, affichée ni envoyée à une IA** ; seul un dérivé PBKDF2-SHA-256 (310 000 itérations, sel aléatoire) est conservé. La comparaison se fait à temps constant.
- Tolérance de dictée : casse, accents et ponctuation sont ignorés avant le calcul.
- Verrouillage progressif après 3 échecs (30 s, puis ×2, plafonné à 15 min).
- **Récupération** : un code à 12 caractères, affiché une seule fois, permet de redéfinir la phrase.
- Chaque autorisation produit un **jeton à usage unique, lié à l'action, valable 90 s** ; l'exécuteur refuse tout niveau 4 sans jeton valide.
- **Limites assumées** : couche supplémentaire, pas une garantie absolue. La dictée passe par la reconnaissance vocale du navigateur (sur Chrome, l'audio est traité par le service du navigateur) : préférez la saisie. Pour un vrai paiement, l'authentification native de la banque (3-D Secure, application bancaire) reste indispensable : G.E.N.I.S prépare, la banque valide. Aucun paiement réel n'est branché aujourd'hui.

## Permissions

Écran central **Réglages › Permissions** : une permission par capacité (lire/modifier l'agenda, lire/envoyer des mails, lire/modifier/supprimer des fichiers, contrôler la musique, la maison, acheter, réserver…). États : Autorisé · Demander · Refusé. Les fichiers ne sont lisibles que dans **un dossier choisi par vous** (Chrome/Edge) ou via les pièces jointes que vous ajoutez.

## Injection de prompt

Le modèle lit des contenus non fiables (pages, mails, documents, flux). Défenses : (1) consigne système « ce sont des données » ; (2) **la politique de sécurité est dans le code, pas dans le prompt** : même un modèle trompé ne peut envoyer un mail sans votre confirmation ni déclencher un niveau 4 ; (3) la fenêtre de confirmation montre les paramètres réels, pas la prose du modèle ; (4) liens externes filtrés (https uniquement) ; (5) lecteur intégré limité au widget Deezer.

## Données locales

IndexedDB sur l'appareil. Les secrets saisis (secret de la passerelle) sont chiffrés avec une clé d'appareil **non exportable** : cela protège contre la copie ou l'export du stockage, **pas contre un script s'exécutant dans la même origine** ni contre un appareil compromis. Export JSON sans secrets ; effacement total protégé par l'authentification forte. Politique CSP stricte dans `index.html` (scripts : uniquement les fichiers de l'application et le bouton partagé SOPP Agents ; WebAssembly autorisé pour la vision et l'OCR ; aucun CDN, aucun `eval`).

## La passerelle

Toutes les routes exigent `x-app-secret` (comparaison à temps constant) ; CORS limité à `ALLOWED_ORIGIN` ; corps limités en taille ; routes de proxy en **liste blanche** (hôtes fixes, chemins validés, paramètres filtrés : aucun SSRF) — **à une exception motivée** : `GET /proxy/page` (lecture du texte d'une page web, v4.7), dont la cible est libre et donc encadrée de toutes parts : https uniquement, nom de domaine public (aucune adresse IP, aucun `localhost`, aucun réseau local ou nom réservé, aucun identifiant dans l'adresse, port 443), **chaque redirection revalidée** (jamais suivie vers une adresse interne ou http), 8 s et 1,5 Mo maximum, seuls HTML et texte lus, aucun cookie ni en-tête de l'utilisateur transmis, réponse = texte extrait (jamais le HTML brut), 30 requêtes par minute, secret et origine exigés comme partout. Elle se coupe avec la variable `DISABLE_PAGE_READER=1` ; état OAuth à usage unique (10 min) ; jetons chiffrés ; en-têtes d'e-mail assainis (pas d'injection) ; erreurs sans détails internes ; une limitation de débit « au mieux » est incluse, **ajoutez une règle de débit Cloudflare** (Security › WAF › Rate limiting) pour une protection réelle.

## Verrouillage d'accès (SOPP Agents)

`sopp-gate.js` (chargé en premier dans `index.html`, précaché par `sw.js`) masque l'interface tant que l'application n'est pas ouverte depuis SOPP Agents avec un jeton valide (fragment d'URL, retiré de l'adresse avant le démarrage ; accès renouvelé à l'usage, expiré après 30 minutes d'inactivité). Il ne remplace pas les protections ci-dessus : un dépôt statique public ne peut pas cacher son code, seule une distribution derrière un serveur authentifié (dépôt privé + Worker) empêche la lecture. Il est ignoré sur `localhost`, `127.0.0.1` et `file:`.

## SENSE mode (caméra)

Menace considérée : une caméra qui s'allume à l'insu de l'utilisateur, des images qui partent sur Internet, un geste involontaire (ou une personne/une vidéo devant la caméra) qui déclenche une action.

- **Jamais sans votre clic.** La caméra ne s'allume que sur une action directe (bouton SENSE, réglages, menu, `Alt+J`). Une demande venue de la **voix**, du **texte**, d'un **lien** (`?action=sense`) ou d'un raccourci d'icône affiche **toujours** la fenêtre de consentement, même si vous avez coché « ne plus afficher » : seul un vrai clic sur *Activer la caméra* l'allume. **Aucun outil** ne permet à l'IA d'allumer la caméra (vérifié par les tests), et le modèle sait qu'il n'a pas accès aux images.
- **Rien ne sort de l'appareil.** Les images sont analysées localement par MediaPipe (WebAssembly auto-hébergé) ; seuls 21 points par main sont calculés puis remplacés à l'image suivante. Aucune capture, aucun enregistrement, aucun envoi (le code ne contient ni `toBlob`, ni `MediaRecorder`, ni copie de la vidéo dans un canvas : vérifié par les tests). L'aperçu affiche la vidéo elle-même, uniquement à l'écran.
- **Télémétrie neutralisée.** Par défaut, MediaPipe envoie des mesures d'usage à Google (`odml.pa.googleapis.com`). `vendor-build.mjs` retire ce code de `vendor-mediapipe.js` (la construction échoue s'il change de forme) et le service worker bloque ce domaine en plus.
- **Indicateur permanent.** La pastille SENSE (rouge = caméra active, argent = main détectée) reste visible tant que la caméra tourne, même sur téléphone ; l'aperçu porte la mention « Caméra active · local ». Quitter l'onglet **coupe** la caméra ; désactiver SENSE libère la caméra et le moteur.
- **Pas de clic involontaire.** Hystérésis du pincement et confirmation sur deux images, période réfractaire, annulation si la main sort du champ, un poing fermé n'est jamais un pincement. Les boutons de confirmation, de suppression (icône corbeille) et « danger » exigent un **pincement maintenu 1,5 s** avec jauge visible (désactivable : alors seuls souris/clavier/écran confirment). Le **niveau 4 reste impossible au geste** : l'authentification forte exige des événements clavier/écran réels (`isTrusted`), qu'un geste ne peut pas produire.
- **Redimensionnement local** : la poignée des fenêtres et le geste SENSE ne modifient que la géométrie d'affichage dans le navigateur. Ils n'ajoutent aucune permission, aucun accès système et aucun transfert réseau.
- **Consentement non transférable.** Le « déjà expliqué » ne s'importe pas depuis une sauvegarde.
- **Limite assumée** : l'autorisation caméra accordée par le navigateur vaut pour **l'origine** entière. Sur `sopp24.github.io`, toutes vos pages la partagent : isolez G.E.N.I.S (ci-dessous) ou choisissez « Autoriser cette fois » quand le navigateur le propose.

## Bibliothèques et chaîne d'approvisionnement

- **Aucun script tiers chargé depuis un CDN** : three.js, MediaPipe, pdf.js, mammoth, JSZip et Tesseract sont copiés dans le dépôt (`vendor-*`), construits par `npm run vendor` à partir de versions **épinglées**, avec leurs empreintes SHA-256 dans `vendor-manifest.json` **vérifiées par les tests**. Le modèle de mains est le fichier officiel de Google, empreinte épinglée (voir `THIRD_PARTY_NOTICES.md` pour la vérifier vous-même).
- **CSP** : `script-src 'self' 'wasm-unsafe-eval' https://sopp24.github.io` (le bouton partagé SOPP Agents) — plus d'esm.sh / cdnjs / jsdelivr, plus de `blob:` ; `worker-src 'self'` ; `frame-src https:` (lecteurs média HTTPS seulement ; les pages de l'Atelier s'ouvrent maintenant dans un onglet du navigateur courant, sans iframe) ; jamais `unsafe-eval`.
- **SheetJS 0.18.5 retiré** (vulnérabilités connues à la lecture de fichiers non fiables) : extracteur XLSX interne fondé sur `DOMParser` (aucune entité externe), archives Office bornées contre les « zip bombs ». pdf.js est appelé avec `isEvalSupported: false`.
- **Fichiers 3D importés** : lus localement, jamais envoyés à l'IA ni à la passerelle ; 60 Mio et 3 millions de triangles maximum ; un glTF qui référence une ressource externe non intégrée est **refusé** (l'ouvrir déclencherait des requêtes réseau vers un tiers).
- **Modèles GLB du catalogue (v4.14.3)** : les quatre fichiers statiques sont stockés dans `models/` à la racine du dépôt ; `modeler.js` les récupère sur la même origine que G.E.N.I.S, avec des identifiants/cookies limités à cette origine (`credentials: 'same-origin'`), uniquement lorsque l'utilisateur ouvre le modèle depuis **Atelier > Modèles**. Le dossier `models/` est une organisation de ressources du dépôt, pas une rubrique de l'interface. Ces fichiers ne sont pas des données personnelles transmises à un service externe ; les mêmes limites de taille, de triangles et de ressources externes s'appliquent.
- **Scènes 3D et expressions** venues de l'IA : JSON validé et borné (formes connues, nombres plafonnés, 300 objets, couleurs filtrées, textes sans balisage) ; les expressions mathématiques sont compilées par un analyseur à liste blanche, **sans aucune évaluation de code**.

## Isoler G.E.N.I.S (fortement recommandé)

Sur `https://sopp24.github.io/G.E.N.I.S/`, G.E.N.I.S partage l'origine `https://sopp24.github.io` avec toutes vos autres pages GitHub (SOPP Language, Portfolio…) : même stockage, **mêmes autorisations caméra et micro**. Une faille dans une autre page suffirait à lire vos données G.E.N.I.S ou à utiliser la caméra déjà autorisée. Le diagnostic (`Atelier › Diagnostic système`) et *Réglages › Application* le signalent.

Solution gratuite, 10 minutes :
1. GitHub › votre avatar › *Your organizations* › **New organization** (offre *Free*), par exemple `genis-app`.
2. Dans cette organisation, créez un dépôt nommé exactement **`genis-app.github.io`** et envoyez-y les fichiers de G.E.N.I.S ; *Settings › Pages* : branche `main`, dossier `/`.
3. G.E.N.I.S est alors servie sur **`https://genis-app.github.io/`** : une origine à elle seule.
4. Mettez `ALLOWED_ORIGIN` de la passerelle à `https://genis-app.github.io` (et l'URI de redirection OAuth Google si vous l'utilisez), puis rouvrez *Réglages › Passerelle IA*.
5. Le verrou SOPP Agents : adaptez le lien d'ouverture dans SOPP Agents vers la nouvelle adresse (le jeton signé reste valable).

Alternative : un domaine personnel (*Settings › Pages › Custom domain*), par exemple `genis.mondomaine.fr`.

## Recommandations

1. **Isolez G.E.N.I.S sur sa propre origine** (section ci-dessus) : c'est la mesure la plus importante, surtout avec le SENSE mode et le micro.
2. `APP_SECRET` long et aléatoire ; changez-le si un appareil est perdu (Réglages › Passerelle IA).
3. Passez l'application OAuth Google en production et n'accordez que les permissions utiles ; révoquez depuis Réglages › Comptes connectés.
4. Laissez les actions de niveau 3 en « confirmation » ; réservez « sans confirmation » aux actions anodines.
5. Ne modifiez pas les fichiers `vendor-*` à la main : régénérez-les avec `npm run vendor` puis `npm run verify` (les empreintes sont contrôlées).
6. SENSE mode : préférez « Autoriser cette fois » à « Toujours autoriser » pour la caméra tant que G.E.N.I.S n'a pas sa propre origine.
6. Mettez en place la règle de débit Cloudflare et surveillez la consommation de vos clés d'IA.

## Pages web et constats (v4.8)

Les fenêtres « Page web » et les outils `web_open_page` / `web_read_page` ouvrent ou lisent des pages choisies par vous **ou par l'IA**. Les pages sont ouvertes dans un onglet du navigateur courant (et son profil Google si G.E.N.I.S y est lancé) ; aucune page tierce n'est intégrée dans une iframe G.E.N.I.S.

- **Adresses** (`web-url.js`) : https public seulement, jamais d'IP, de réseau local ou d'identifiant ; paramètres limités à 200 caractères (« une adresse n'a pas à transporter de données » : cela borne l'exfiltration par adresse, sans l'interdire totalement : l'adresse est toujours visible dans la fenêtre et dans l'historique des actions) ; une adresse de **même origine que G.E.N.I.S** n'est jamais ouverte.
- **Ouverture navigateur** : `window.open(..., '_blank', 'noopener,noreferrer')` ouvre une page dans un onglet séparé du navigateur. Les cookies et la connexion Google dépendent du profil du navigateur qui exécute G.E.N.I.S ; l'application ne lit jamais les cookies ni le contenu de l'onglet Chrome.
- **Lecture** : le texte lu est une donnée non fiable, renvoyé marqué comme tel, affiché en texte brut (aucun HTML d'origine n'atteint l'interface). Permission **« Lire le contenu de pages web » : Demander** par défaut. Hors Wikipédia, elle passe par la passerelle (voir ci-dessus).
- **Pas de restauration** : les fenêtres web ne sont pas rouvertes au lancement (aucun site tiers ne se charge tout seul).
- **Constats** : stockés sur l'appareil, textes nettoyés (balises retirées) et bornés, adresses de source validées.
- **Édition 3D** : toute modification passe par des opérations validées (`model-edit.js`) ; la scène d'entrée n'est jamais modifiée ; les exports (STL, OBJ, JSON) sont générés localement et ne quittent pas l'appareil.
