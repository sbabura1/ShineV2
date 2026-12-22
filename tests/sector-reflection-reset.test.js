import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

afterEach(() => { delete globalThis.localStorage; delete globalThis.__reflectionTestBridge; });

async function load(saved) {
  const storage = new Map([
    ['scalaris:sector-check-in:student:vitalis', JSON.stringify({ mood: 'Proud' })],
    ['scalaris:sector-reflection:student:vitalis', JSON.stringify({ mood: 'Happy', answers: {} })],
    ['scalaris:sector-check-in:student:terra', JSON.stringify({ mood: 'Excited' })],
  ]);
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, removeItem: key => storage.delete(key) };
  const writes = [];
  globalThis.__reflectionTestBridge = { api: async (path, options) => {
    if (!options) return saved;
    writes.push([path, options.body]);
    return { checkIn: options.body, checkOut: options.body };
  }, ApiError: class extends Error {}, requestKey: () => 'request-key', segment: encodeURIComponent };
  const source = (await readFile(new URL('../src/prototype/utils/sectorReflection.js', import.meta.url), 'utf8'))
    .replace("import { api, ApiError, requestKey, segment } from '../../api/client';",
      'const { api, ApiError, requestKey, segment } = globalThis.__reflectionTestBridge;');
  const module = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#' + Math.random());
  return { module, storage, writes };
}

test('teacher sector reset discards old browser moods without uploading them again', async () => {
  const { module, storage, writes } = await load({ checkIn: null, checkOut: null, resetAt: '2026-12-21T00:00:00Z' });
  assert.deepEqual(await module.loadSectorReflections('student', 'vitalis'), { checkIn: null, checkOut: null });
  assert.deepEqual(writes, []);
  assert.equal(storage.has('scalaris:sector-check-in:student:vitalis'), false);
  assert.equal(storage.has('scalaris:sector-reflection:student:vitalis'), false);
  assert.equal(storage.has('scalaris:sector-check-in:student:terra'), true);
});

test('new server moods saved after a teacher reset remain available', async () => {
  const checkIn = { mood: 'Excited' }, checkOut = { mood: 'Happy' };
  const { module, writes } = await load({ checkIn, checkOut, resetAt: '2026-12-21T00:00:00Z' });
  assert.deepEqual(await module.loadSectorReflections('student', 'vitalis'), { checkIn, checkOut });
  assert.deepEqual(writes, []);
});
