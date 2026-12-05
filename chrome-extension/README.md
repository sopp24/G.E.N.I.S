# Extension Chrome — G.E.N.I.S Bridge

L’extension affiche **en direct** le contenu de l’onglet Chrome actif dans une fenêtre **Atelier → Page web** de G.E.N.I.S. Cette fenêtre G.E.N.I.S peut être redimensionnée avec sa poignée en bas à droite ; cela ne redimensionne pas la fenêtre native de Chrome ni l’onglet source.

## Installation (Chrome de bureau)

1. Ouvrir le dépôt G.E.N.I.S sur GitHub et télécharger le dépôt en ZIP (**Code → Download ZIP**), puis décompresser l’archive.
2. Ouvrir `chrome://extensions` dans Chrome et activer **Mode développeur**.
3. Cliquer sur **Charger l’extension non empaquetée** et sélectionner le dossier `chrome-extension` extrait.
4. Ouvrir G.E.N.I.S dans un **onglet Chrome classique**, puis ouvrir **Atelier → Page web**.
5. Ouvrir le site à afficher dans un autre onglet Chrome.
6. Depuis cet onglet source, cliquer sur l’icône **G.E.N.I.S — Chrome Bridge**, choisir l’onglet GENIS de destination, puis cliquer sur **Afficher cet onglet dans GENIS**.
7. Le contenu apparaît en direct dans Page web. La barre d’adresse de GENIS permet de naviguer dans l’onglet source ; le bouton « Basculer vers l’onglet source » permet d’interagir directement avec la page.

Après une mise à jour du dépôt, ouvrir `chrome://extensions` et cliquer sur le bouton d’actualisation de l’extension.

## Autorisations et limites

- `activeTab` et `tabCapture` servent à capturer uniquement l’onglet sur lequel l’utilisateur vient de cliquer l’icône de l’extension.
- `storage` mémorise uniquement l’association temporaire entre l’onglet source et l’onglet GENIS pendant la session Chrome.
- La capture est vidéo et locale : le site reste chargé dans son onglet Chrome réel et le flux est affiché dans GENIS. Les clics dans l’aperçu ne sont pas transmis ; pour les formulaires et les commandes de page, bascule vers l’onglet source.
- La barre d’adresse, les menus Chrome, les fenêtres système et les interfaces propres au navigateur ne sont pas intégrés.
- L’extension doit être installée localement. Une simple page web ou une PWA ne peut pas obtenir les privilèges de capture d’onglet.
