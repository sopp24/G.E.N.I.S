# G.E.N.I.S Desktop

G.E.N.I.S en **application de bureau** (Windows, Mac), avec un **vrai navigateur à onglets directement dans GENIS**.

Dans l'application, **Atelier → Page web** affiche les sites à l'intérieur de la fenêtre GENIS, y compris ceux qu'un simple site web ne peut pas afficher : Google, Gmail, YouTube, Drive… Chaque fenêtre « Page web » a ses onglets. Vous pouvez ouvrir plusieurs fenêtres, et leurs onglets sont rouverts au lancement suivant.

## Installer

1. Sur GitHub, ouvrir l'onglet **Actions**, puis **Application de bureau**.
2. Ouvrir la dernière exécution réussie (coche verte). Si aucune n'existe, cliquer sur **Run workflow**.
3. En bas de la page, rubrique **Artifacts**, télécharger **GENIS-Windows** ou **GENIS-Mac**, puis décompresser le fichier.
4. Installer :
   - **Windows** : lancer `GENIS-Setup-….exe`. Si Windows affiche « Windows a protégé votre ordinateur », cliquer sur **Informations complémentaires**, puis **Exécuter quand même**.
   - **Mac** : ouvrir le `.dmg` qui correspond au processeur (`arm64` pour une puce Apple M1, M2…, `x64` pour un Mac Intel). Glisser G.E.N.I.S dans **Applications**. Au premier lancement, faire **clic droit → Ouvrir**. Si macOS dit que l'application est « endommagée », lancer cette commande dans le Terminal : `xattr -cr /Applications/G.E.N.I.S.app`.

Ces avertissements viennent de ce que l'installateur n'est pas signé avec un certificat payant (Apple Developer, ou certificat de signature de code pour Windows).

## Utiliser

- Au lancement, l'application ouvre G.E.N.I.S en ligne (`https://sopp24.github.io/G.E.N.I.S/`). Le verrou **SOPP Agents** reste actif, comme dans le navigateur.
- **Atelier → Page web** : taper une adresse, ou des mots à chercher sur Google.
  - **+** ou **Ctrl+T** : nouvel onglet. **Ctrl+W** : fermer l'onglet. **Ctrl+L** : barre d'adresse. **Ctrl+R** : actualiser. **Alt+← / Alt+→** : page précédente ou suivante.
  - Un lien « nouvel onglet » d'un site s'ouvre dans un onglet de la même fenêtre. Un clic droit propose « Ouvrir le lien dans un nouvel onglet », copier, coller…
  - L'icône à quatre carrés ouvre une autre fenêtre de navigation dans GENIS.
  - L'icône flèche sortante ouvre la page dans le navigateur de l'ordinateur.

### Compte Google : connexion mémorisée

Bouton **Se connecter à Google** (page « Nouvel onglet ») : connectez-vous une fois. La connexion est gardée dans une session web **séparée et enregistrée sur l'ordinateur** : tous les onglets et toutes les fenêtres restent connectés, même après un redémarrage. Seule une déconnexion de Google l'interrompt.

Cette session est distincte de celle de Chrome : il faut se connecter une première fois dans l'application, même si vous l'êtes déjà dans Chrome.

## Limites et sécurité

- Google peut, de temps en temps, refuser une connexion dans une application de bureau (« Ce navigateur ou cette application ne sont peut-être pas sécurisés »). L'application se présente comme un Chrome standard pour l'éviter. Si cela arrive quand même, réessayer plus tard ou valider la connexion depuis votre téléphone.
- Le déverrouillage SOPP Agents se fait dans l'application. Windows Hello fonctionne. Touch ID peut être indisponible dans une application Mac non signée : utilisez alors le code d'accès.
- Les sites n'ont ni accès à l'ordinateur (pas de Node.js), ni au stockage de G.E.N.I.S. Le micro, la caméra et la position leur sont refusés. Seul G.E.N.I.S peut utiliser le micro et la caméra (commandes vocales, SENSE mode).
- Les données de G.E.N.I.S (réglages, mémoire, passerelle) sont propres à l'application : la première fois, reconfigurez-les comme dans un nouveau navigateur.

## Développement

```bash
cd desktop
npm install
npm start                                            # G.E.N.I.S en ligne
GENIS_URL=http://localhost:8080/index.html npm start # copie locale (npm run serve à la racine)
npm run dist:win   # ou dist:mac, dist:linux : installateur dans desktop/dist/
```

Fichiers : `main.js` (processus principal : fenêtre, sessions, autorisations, onglets), `preload.cjs` (objet `genisDesktop` exposé à G.E.N.I.S). Côté G.E.N.I.S, `webview-desktop.js` remplace `webview.js` quand l'application de bureau est détectée.
