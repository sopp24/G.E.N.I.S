import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { presetList, presetFile } from './model-spec.js';

test('armure Mark LXXXV : GLB autonome, compact et structure source conservée', () => {
  const path = presetFile('ironManMark85'), compressed = readFileSync(path), data = gunzipSync(compressed), size = data.length;
  assert.equal(path, 'models/Armure Mark LXXXV.glb.gz');
  assert.ok(compressed.length < 10 * 1024 * 1024, 'archive gzip compacte');
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  assert.ok(size < 60 * 1024 * 1024, 'GLB sous la limite de 60 Mio');
  const jsonLength = data.readUInt32LE(12), jsonType = data.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a);
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + jsonLength));
  assert.equal(gltf.asset.version, '2.0');
  // Le modèle source conserve ses maillages réels : on ne lui impose pas un découpage artificiel en 180 panneaux.
  assert.ok(Number.isSafeInteger(gltf.asset.extras?.componentCount) && gltf.asset.extras.componentCount >= 3, 'métadonnées de composants présentes');
  const meshNodes = gltf.nodes.filter(node => Number.isInteger(node.mesh));
  assert.ok(meshNodes.length >= 3, 'les groupes de maillage source sont conservés');
  assert.ok(gltf.meshes.length >= 3, 'les maillages source sont présents');
  for (const node of meshNodes) {
    assert.ok(node.mesh >= 0 && node.mesh < gltf.meshes.length, 'référence de maillage valide');
    assert.ok(Array.isArray(gltf.meshes[node.mesh].primitives) && gltf.meshes[node.mesh].primitives.length > 0, 'chaque composant possède une primitive');
  }
  assert.ok(gltf.materials.length >= 1, 'matériaux de la ressource source conservés');
  assert.ok(!gltf.buffers.some(b => b.uri), 'buffer intégré au GLB');
  assert.ok(!gltf.images?.some(i => i.uri && !i.uri.startsWith('data:')), 'aucune ressource externe');
  const catalog = presetList(), labels = catalog.map(x => x.label);
  assert.equal(new Set(catalog.map(x => x.id)).size, catalog.length, 'aucun doublon de préréglage');
  assert.deepEqual(labels, [...labels].sort((a,b) => a.localeCompare(b, 'fr', {sensitivity:'base'}) || a.localeCompare(b, 'fr')));
  assert.equal(presetFile('ironManMark85'), path);
  assert.ok(catalog.some(x => x.label === 'Armure Mark LXXXV'));
});
