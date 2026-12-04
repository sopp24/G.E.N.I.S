# Ressources 3D de G.E.N.I.S

Ce dossier est le **répertoire technique des fichiers GLB** servis par GitHub Pages. Il ne représente pas l'arborescence de navigation de l'application.

Dans le site, ces modèles apparaissent dans **Atelier > Modèles**. Le menu est construit à partir du catalogue `PRESETS` de `model-spec.js`, puis `modeler.js` charge le fichier indiqué par `presetFile()` lorsque l'utilisateur ouvre une entrée.

## Fichiers du catalogue

| Nom dans l'interface | Fichier dans ce dossier | Identifiant |
|---|---|---|
| ADN | `DNA (2).glb` | `dna` |
| Armure Mark LXXXV | `Armure Mark LXXXV.glb` | `ironManMark85` |
| Cerveau | `Cerveau.glb` | `brainHologram` |
| Cœur | `Cœur.glb` | `heartHologram` |
| Réacteur ARC | `Réacteur ARC.glb` | `arcReactor` |

L’armure Mark LXXXV (Avengers: Endgame) est une reconstitution haute définition en **369 pièces indépendantes** et **129 k triangles**, réparties entre casque, torse, réacteur ARC, dos, bras, mains, bassin, jambes, pieds et éléments énergétiques. Les 180 pièces structurelles sont conservées et affinées par subdivision ; les pièces complémentaires ajoutent blindages profilés, lignes de panneaux, charnières, évents, visserie et renforts lumineux. Chaque pièce dispose d’un vecteur et d’une distance d’éclatement dédiés.

Le Réacteur ARC est un assemblage de **90 pièces indépendantes** (châssis, blindages, verrous, bras, bobinages, ailettes et noyau lumineux). Dans la visionneuse 3D, le curseur **Éclater** sépare les composants et permet de les rassembler.

Les cinq fichiers sont suivis par Git. Conservez leurs noms exacts et leurs chemins relatifs afin que le chargement fonctionne sur GitHub Pages, y compris sous le chemin du projet `/G.E.N.I.S/`.

## Format et limites

- GLB 2.0 autonome : les buffers et images sont intégrés au fichier.
- Chargement à la demande depuis la même origine que G.E.N.I.S ; les fichiers ne sont pas préchargés au démarrage.
- Taille maximale par fichier : 60 Mio.
- Nombre maximal de triangles par modèle : 3 millions.
- Les ressources externes glTF non intégrées sont refusées.

Ces GLB sont des ressources 3D, pas des bibliothèques JavaScript ni des dépendances npm. Ils ne sont pas inclus dans `vendor-manifest.json` et ne sont pas régénérés par `npm run vendor`. La Mark LXXXV du dépôt est une reconstruction procédurale originale : le maillage tiers de référence n’est pas intégré ni redistribué. Référence visuelle consultée : Grant Riley, « Iron Man Mark 85 », Sketchfab, licence CC BY — https://sketchfab.com/3d-models/iron-man-mark-85-d5c4d34922e74cb4a0750d69b1ba7205. Le crédit est conservé dans les métadonnées GLB. La provenance et les droits propres à chaque ressource doivent être vérifiés indépendamment.
