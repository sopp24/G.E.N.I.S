# Ressources 3D de G.E.N.I.S.

Ce dossier contient les modèles chargés dans **Atelier > Modèles**. Le catalogue est défini dans `model-spec.js`; `modeler.js` charge chaque ressource à la demande depuis GitHub Pages. Chaque visionneuse s'ouvre dans une fenêtre G.E.N.I.S redimensionnable indépendamment, avec une poignée en bas à droite utilisable à la souris, au doigt ou via SENSE.

## Fichiers du catalogue

| Nom dans l’interface | Fichier | Identifiant |
|---|---|---|
| ADN | `DNA (2).glb` | `dna` |
| Armure Mark LXXXV | `Armure Mark LXXXV.glb.gz` | `ironManMark85` |
| Cerveau | `Cerveau.glb` | `brainHologram` |
| Cœur | `Cœur.glb` | `heartHologram` |
| E.D.I.T.H | `E.D.I.T.H.glb` | `edithHologram` |
| Réacteur ARC | `Réacteur ARC.glb` | `arcReactor` |

## Reproductions holographiques fondées sur les sources

### Cerveau

Le modèle Sketchfab **Cerveau** de oxterium ([source](https://sketchfab.com/3d-models/brain-hologram-09d686a1a1f745cba6b2385d0c831214) ; licence signalée dans le GLB : **Sketchfab Standard**) est chargé à partir du GLB d’origine. Ses **400 000 triangles**, ses six lots de maillage, ses normales et ses transformations sont conservés. Les lots restent regroupés comme un seul ensemble : le découpage technique de l’export ne crée pas de fausses pièces dans la vue éclatée.

### Cœur

Le modèle Sketchfab **Heart Hologram** de oxterium ([source](https://sketchfab.com/3d-models/heart-hologram-oxterium-83bb0df20ca04f1887f94e2f670507e9) ; licence signalée dans le GLB : **Sketchfab Standard**) est chargé à partir du GLB d’origine. Ses **120 000 triangles**, ses six lots de maillage et ses transformations sont conservés. Les trois lots de chaque sous-ensemble source Heart_1 et Heart_2 restent solidaires ; seule la séparation de ces deux groupes réels est utilisée pour la vue éclatée.

### ADN

Le modèle Sketchfab **DNA (2)** de oxterium ([source](https://sketchfab.com/3d-models/dna-hologram-c4a30768ac7044f182b4c4a36a7608ca) ; licence signalée dans le GLB : **Sketchfab Standard**) est chargé à partir du GLB d’origine. Ses **235 056 triangles**, ses quatre lots de maillage et ses transformations sont conservés. Les lots constituent un seul modèle et restent solidaires.

Pour ces trois fichiers, les GLB sources ne sont pas réécrits. G.E.N.I.S. applique au chargement le shader holographique cyan, l’opacité et l’intensité des arêtes. Les groupes d’éclatement sont définis en mémoire selon la structure des nœuds d’origine. Aucune primitive, pièce ou texture artificielle n’est ajoutée.

### Armure Mark LXXXV

La ressource utilise directement le modèle source **Iron Man** de Grant Riley ([Sketchfab](https://sketchfab.com/3d-models/iron-man-69dde1ad49e94852984e3d83928efd65)). Le titre « Armure Mark LXXXV » est conservé dans le catalogue G.E.N.I.S. ; le titre original de la source est « Iron Man ». Les **trois groupes de maillage d’origine** sont conservés sans segmentation : **137 800 sommets et 142 622 triangles**, avec les transformations et l’orientation du modèle source. Le curseur d’éclatement sépare uniquement ces trois groupes réels ; aucune pièce artificielle n’est ajoutée.

Le fichier est stocké en gzip (`.glb.gz`) pour réduire le poids du dépôt. Le chargeur le décompacte en mémoire avant de l’envoyer au lecteur glTF. **Licence source : CC BY-NC 4.0**. Cette ressource doit rester utilisée et redistribuée dans un cadre non commercial, avec attribution à Grant Riley.

### Réacteur ARC

La ressource dérive directement du modèle haute définition **Arc Reactor - Tony Stark - HIGH POLY** de Atmo ([Sketchfab](https://sketchfab.com/3d-models/arc-reactor-tony-stark-high-poly-7c57e1f6b3034194a1e3c8abb3a49df2)). Elle conserve les **121 430 sommets et 123 694 triangles** de la source, avec **150 composants** répartis en 15 groupes issus des sous-ensembles d’origine. Les vecteurs d’éclatement sont définis par composant.

**Licence source : CC BY 4.0**. Attribution : Atmo.

### E.D.I.T.H.

La ressource reprend le modèle original **E.D.I.T.H. Glasses | Iron-Man | Tony Stark** de 9A Films / Nihar Arora ([Sketchfab](https://sketchfab.com/3d-models/edith-glasses-iron-man-tony-stark-ed9fb5457c3c4b6e9577cdd11677c352)). Les quatre maillages réels de la source sont conservés : **13 220 sommets et 9 888 triangles**. Les axes et courses d’éclatement sont ajoutés aux quatre sous-ensembles, sans reconstruire les lunettes en primitives.

**Licence source : CC BY 4.0**. Attribution : 9A Films / Nihar Arora.

## Rendu holographique et données

Les trois ressources ci-dessus utilisent le shader holographique cyan G.E.N.I.S. (`#5fd8ff`) même lorsque le thème global n’est pas JARVIS. La transparence et l’intensité des arêtes sont réglées par composant ; la vue éclatée utilise les métadonnées `explodeVector` et `explodeDistance`.

Les positions, normales et indices des maillages ainsi que le nombre de triangles des sources sont conservés. Les images de texture, coordonnées UV et tangentes PBR ne sont pas incluses dans ces fichiers holographiques : le shader cyan remplace la surface texturée. Les facteurs de matériau et les noms de matériaux sont conservés. La vue holographique est donc la représentation de référence ; la vue « Solide » n’affiche pas les textures PBR originales.

## Format et limites

- GLB 2.0 autonome après décompactage ; aucune ressource externe n’est chargée.
- Chargement à la demande depuis la même origine que G.E.N.I.S.
- Taille maximale décompactée : 60 Mio.
- Nombre maximal de triangles par modèle : 3 millions.
- Les fichiers `.glb.gz` sont décompressés dans le navigateur avant le chargement glTF.

Les ressources 3D ne sont pas des bibliothèques JavaScript ni des dépendances npm. Elles ne sont pas incluses dans `vendor-manifest.json` et ne sont pas régénérées par `npm run vendor`. Respectez la licence propre à chaque ressource et conservez les attributions lors de toute redistribution.
