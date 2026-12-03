# Modèles 3D de l'Atelier

Ce dossier contient les modèles GLB utilisés par le catalogue de l'Atelier 3D de G.E.N.I.S (v4.14.0).

## Fichiers attendus

| Libellé dans G.E.N.I.S | Fichier attendu | Identifiant du catalogue |
|---|---|---|
| Cerveau | `Cerveau.glb` | `brainHologram` |
| DNA (2) | `DNA (2).glb` | `dnaHologram` |
| Cœur | `Cœur.glb` | `heartHologram` |
| Réacteur ARC | `Réacteur ARC.glb` | `arcReactor` |

Les noms doivent être conservés exactement, accents, espaces et parenthèses compris. Le catalogue déclare ces chemins dans `model-spec.js` au moyen de `presetFile()`.

## Chargement et contraintes

- Les fichiers sont chargés à la demande, uniquement lorsque le modèle est ouvert depuis l'Atelier.
- Le chargement se fait depuis la même origine que l'application ; aucun fichier personnel n'est envoyé à l'IA ou à la passerelle.
- Le format attendu est un GLB autonome. Les ressources glTF externes non intégrées sont refusées.
- Le chargeur applique les limites de l'Atelier : 60 Mio par fichier et 3 millions de triangles maximum.

## État des fichiers

Le catalogue et le chargeur sont intégrés dans le code. **Les fichiers binaires doivent être ajoutés à ce dossier pour activer les quatre entrées** ; tant qu'un binaire manque, l'ouverture de l'entrée correspondante affiche une erreur « modèle introuvable ».

Documentez la provenance et les droits d'utilisation de chaque modèle avant toute redistribution publique. Cette documentation ne présume pas de leur auteur ni de leur licence.
