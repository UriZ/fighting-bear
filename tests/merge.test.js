import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';

let mergeAny;
beforeAll(async () => {
  // The module paints textures on canvases as it loads; the merge needs none of them.
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h, a, b) => ({ data: new Uint8ClampedArray((a ?? w) * (b ?? h) * 4) }) : () => ({ addColorStop() {} })), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }), createElementNS: () => ({ getContext: () => ctx }) });
  ({ mergeAny } = await import('../src/view/materials.js'));
});

describe('merging shapes', () => {
  const tris = (g) => (g.index ?? g.attributes.position).count / 3;
  it('joins indexed and plain shapes, with and without texture coordinates', () => {
    const bare = new THREE.SphereGeometry(1, 6, 4);
    bare.deleteAttribute('uv');
    const list = [new THREE.BoxGeometry(), bare, new THREE.BoxGeometry().toNonIndexed()];
    const want = list.reduce((n, g) => n + tris(g), 0);
    const m = mergeAny(list);
    expect(tris(m)).toBe(want);
    expect(Object.keys(m.attributes).sort()).toEqual(['normal', 'position']);
  });
  it('leaves matching shapes as they are', () => {
    const m = mergeAny([new THREE.BoxGeometry(), new THREE.BoxGeometry()]);
    expect(m.index).toBeTruthy();
    expect(m.attributes.uv).toBeTruthy();
  });
});
