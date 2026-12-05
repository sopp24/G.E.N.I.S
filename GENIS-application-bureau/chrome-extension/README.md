# Extension Chrome — G.E.N.I.S Bridge

L’extension permet à la fenêtre **Atelier → Page web** de G.E.N.I.S :

- d’**ouvrir de vraies fenêtres Chrome**, avec leur barre d’onglets et leur barre d’adresse, et d’y ajouter des onglets ;
- d’**afficher en direct** le contenu d’un onglet Chrome dans GENIS (aperçu vidéo, facultatif).

## Installation (Chrome de bureau)

1. Ouvrir le dépôt G.E.N.I.S sur GitHub, le télécharger en ZIP (**Code → Download ZIP**), puis décompresser l’archive.
2. Ouvrir `chrome://extensions` dans Chrome et activer le **Mode développeur**.
3. Cliquer sur **Charger l’extension non empaquetée** et sélectionner le dossier `chrome-extension` extrait.
4. Ouvrir (ou recharger) G.E.N.I.S dans un **onglet Chrome classique**, puis ouvrir **Atelier → Page web**.

**Mise à jour** : après avoir remplacé le dossier par une nouvelle version, ouvrir `chrome://extensions`, cliquer sur le bouton d’actualisation de l’extension, puis **recharger l’onglet GENIS**. La version 1.1.0 demande en plus l’autorisation « tabs » (voir plus bas).

## Fenêtres et onglets Chrome

- Taper une adresse, ou des mots à chercher sur Google, puis **Entrée** : la page s’ouvre dans un nouvel onglet de la fenêtre Chrome courante. S’il n’y en a pas encore, une fenêtre Chrome s’ouvre.
- **+** (barre d’outils) : nouvel onglet. **Fenêtres** (icône à quatre carrés) ou **+ Fenêtre** : nouvelle fenêtre Chrome. Vous pouvez en ouvrir plusieurs.
- La **bande sous la barre d’adresse** liste les fenêtres et les onglets ouverts depuis GENIS. Un clic sur un onglet l’affiche dans Chrome, **×** le ferme. Un clic sur « Fenêtre N » en fait la fenêtre courante : les nouveaux onglets s’y ouvriront. La corbeille ferme la fenêtre.
- Un onglet glissé hors d’une fenêtre GENIS crée une nouvelle fenêtre, que GENIS continue de suivre.
- Fermer la fenêtre « Page web » de GENIS ne ferme pas les fenêtres Chrome.

### Compte Google : connexion mémorisée

Les fenêtres s’ouvrent dans votre **profil Chrome habituel**, pas en navigation privée. La première fois, connectez-vous à votre compte Google dans l’une d’elles (bouton **Se connecter à Google**). C’est **Chrome** qui garde la session, avec les cookies de votre profil. Toutes les fenêtres et tous les onglets suivants restent connectés, même après un redémarrage de Chrome. Seules une déconnexion ou un effacement des cookies l’interrompent.

GENIS ne voit, ne stocke et ne transmet ni votre mot de passe ni vos cookies.

## Aperçu en direct (facultatif)

1. Ouvrir le site à afficher dans un onglet Chrome.
2. Depuis cet onglet, cliquer sur l’icône **G.E.N.I.S — Chrome Bridge**, choisir l’onglet GENIS de destination, puis cliquer sur **Afficher cet onglet dans GENIS**.
3. Le contenu apparaît en direct dans Page web. Les clics dans l’aperçu ne sont pas transmis : pour interagir, utilisez le bouton « Basculer vers l’onglet source ».

## Autorisations et limites

- `tabs` sert à lister le titre et l’adresse des onglets, **uniquement pour les fenêtres ouvertes depuis GENIS**. GENIS ne peut ni lire, ni activer, ni fermer les autres onglets.
- `activeTab` et `tabCapture` servent à capturer l’onglet sur lequel l’utilisateur vient de cliquer l’icône de l’extension (aperçu en direct).
- `storage` mémorise, pendant la session Chrome, quelles fenêtres ont été ouvertes depuis GENIS et l’association de l’aperçu en direct.
- Une page web ou une PWA ne peut pas, seule, ouvrir une fenêtre Chrome à onglets. Sans l’extension, GENIS ouvre donc les pages dans un nouvel onglet du navigateur, qui utilise lui aussi votre profil Chrome et sa session Google.
- L’extension doit être installée localement, sur Chrome de bureau.
