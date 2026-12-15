import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheBeaconAppearance, readBeaconAppearance, resolveBeaconDesign } from '../src/components/beacon/beaconAppearance.js';
import { BEACON_DEFAULT } from '../src/prototype/characterOptions.js';

afterEach(() => { delete globalThis.window; });
const colors = { faceColor: '#ffffff', coat: '#148375', bulbColor: '#e55183', sneakers: '#7043ad', bulb: 'Bright glow' };

test('saved colors and bulb finish resolve identically for every Beacon renderer', () => {
  assert.deepEqual(resolveBeaconDesign(colors), colors);
  assert.deepEqual(resolveBeaconDesign(), BEACON_DEFAULT);
  assert.deepEqual(resolveBeaconDesign(null), BEACON_DEFAULT);
  assert.deepEqual(resolveBeaconDesign({ coat: '#148375' }), { ...BEACON_DEFAULT, coat: '#148375' });
});

test('invalid appearance values fall back without passing arbitrary properties to the renderer', () => {
  assert.deepEqual(resolveBeaconDesign({ coat: 'url(example)', faceColor: '#fff', bulb: 'unknown', extra: 'ignored' }), BEACON_DEFAULT);
});

test('the loader cache is isolated by account and only contains appearance choices', () => {
  const values = new Map();
  globalThis.window = { localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } };
  cacheBeaconAppearance('learner-a', { beaconDesign: colors, name: 'Do not cache', answers: ['not appearance'] });
  assert.deepEqual(readBeaconAppearance('learner-a'), { beaconDesign: colors });
  assert.equal(readBeaconAppearance('learner-b'), undefined);
  assert.equal(readBeaconAppearance(), undefined);
  assert.deepEqual(JSON.parse([...values.values()][0]), colors);
  cacheBeaconAppearance('learner-a', {});
  assert.deepEqual(readBeaconAppearance('learner-a'), { beaconDesign: BEACON_DEFAULT });
});

test('corrupt or unavailable browser storage never prevents loading', () => {
  globalThis.window = { localStorage: { getItem: () => '{broken' } };
  assert.equal(readBeaconAppearance('learner'), undefined);
  globalThis.window = { get localStorage() { throw new Error('Storage disabled'); } };
  assert.equal(readBeaconAppearance('learner'), undefined);
  assert.doesNotThrow(() => cacheBeaconAppearance('learner', { beaconDesign: colors }));
});
