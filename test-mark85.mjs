import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { presetList, presetFile } from './model-spec.js';

test('armure Mark LXXXV : GLB autonome, optimisé et éclatable pièce par pièce', () => {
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
  assert.equal(gltf.asset.extras.componentCount, 180);
  assert.equal(gltf.nodes.length, 180);
  assert.equal(gltf.meshes.length, 180);
  assert.ok(gltf.materials.length >= 8, 'palette PBR rouge, or, titane et énergie');
  const groups = new Set();
  for (const node of gltf.nodes) {
    assert.ok(node.mesh >= 0 && node.mesh < gltf.meshes.length);
    assert.equal(node.extras.assemblyRole, 'armor-panel');
    assert.equal(node.extras.explodeVector.length, 3);
    assert.ok(node.extras.explodeVector.every(Number.isFinite));
    assert.ok(node.extras.explodeDistance >= 0.05 && node.extras.explodeDistance <= 0.8);
    groups.add(node.extras.assemblyGroup);
  }
  assert.ok(groups.size >= 10, 'sous-ensembles clairement identifiés');
  assert.ok(!gltf.buffers.some(b => b.uri), 'buffer intégré au GLB');
  assert.ok(!gltf.images?.some(i => i.uri && !i.uri.startsWith('data:')), 'aucune ressource externe');
  const catalog = presetList(), labels = catalog.map(x => x.label);
  assert.equal(new Set(catalog.map(x => x.id)).size, catalog.length, 'aucun doublon de préréglage');
  assert.deepEqual(labels, [...labels].sort((a,b) => a.localeCompare(b, 'fr', {sensitivity:'base'}) || a.localeCompare(b, 'fr')));
  assert.equal(presetFile('ironManMark85'), path);
  assert.ok(catalog.some(x => x.label === 'Armure Mark LXXXV'));
});
