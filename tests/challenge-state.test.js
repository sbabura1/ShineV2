import test from 'node:test';
import assert from 'node:assert/strict';
import { activeForfeits, readGamificationCache, saveGamificationCache } from '../src/components/beacon/challengeState.js';

test('only supported, unexpired, finite server forfeits affect Beacon', () => {
  assert.deepEqual(activeForfeits({ forfeits: { shoes: 1001, shirt: 1000, antenna: Infinity, face: 2000 } }, 1000), { shoes: 1001 });
});
test('display cache is account scoped and never imports browser demo XP', () => {
  const entries = new Map([['scalaris:user:one:beacon-challenge-demo:v1', JSON.stringify({ totalXp: 9999 })]]);
  const previous = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => entries.get(key) || null, setItem: (key, value) => entries.set(key, value) } };
  try {
    assert.equal(readGamificationCache('one').totalXp, 0);
    saveGamificationCache('one', { totalXp: 125, forfeits: { shirt: Date.now() + 7200000 }, serverTime: Date.now() });
    assert.equal(readGamificationCache('one').totalXp, 125);
    assert.equal(readGamificationCache('two').totalXp, 0);
  } finally { globalThis.window = previous; }
});