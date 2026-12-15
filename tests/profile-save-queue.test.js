import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmProfileSave, createProfileSaveQueue } from '../src/api/profileSaveQueue.js';
import { resolveBeaconDesign } from '../src/components/beacon/beaconAppearance.js';

const purple = resolveBeaconDesign({ coat: '#7043ad' });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('Done editing or navigation flushes a color choice without the full Save identity action', async () => {
  let persisted = { rev: 4, name: 'Learner' };
  const queue = createProfileSaveQueue(persisted, async (patch, version) => {
    assert.equal(version, persisted.rev);
    persisted = { ...persisted, ...patch, rev: version + 1 };
    return persisted;
  });
  queue.queueBeacon(purple);
  assert.equal(queue.hasPending(), true);
  await queue.flushBeacon();
  assert.equal(queue.hasPending(), false);
  assert.deepEqual(persisted.beaconDesign, purple);
  assert.equal(persisted.name, 'Learner');
});

test('slow saves coalesce rapid edits, serialize writes, and keep the latest revision for full saves', async () => {
  const first = deferred();
  const calls = [];
  let saved = { rev: 1, name: 'Learner' };
  const queue = createProfileSaveQueue(saved, async (patch, version) => {
    calls.push({ patch, version });
    if (calls.length === 1) await first.promise;
    assert.equal(version, saved.rev);
    return saved = { ...saved, ...patch, rev: version + 1 };
  });
  queue.queueBeacon(purple);
  const leaving = queue.flushBeacon();
  await Promise.resolve();
  queue.queueBeacon({ ...purple, coat: '#087e9b' });
  const latest = { ...purple, coat: '#087e9b', bulbColor: '#e55183' };
  queue.queueBeacon(latest);
  const alsoLeaving = queue.flushBeacon();
  assert.equal(calls.length, 1);
  first.resolve();
  await Promise.all([leaving, alsoLeaving]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => call.version), [1, 2]);
  assert.deepEqual(saved.beaconDesign, latest);
  await queue.saveIdentity({ name: 'Updated name', beaconDesign: latest });
  assert.equal(calls[2].version, 3);
  assert.equal(saved.name, 'Updated name');
});

test('failed saves retain the choice, reject navigation, and can be retried', async () => {
  let fail = true;
  const states = [];
  const queue = createProfileSaveQueue({ rev: 2 }, async (patch, rev) => {
    if (fail) throw new Error('Connection failed');
    return { ...patch, rev: rev + 1 };
  }, state => states.push(state));
  queue.queueBeacon(purple);
  await assert.rejects(queue.flushBeacon(), /Connection failed/);
  assert.equal(queue.hasPending(), true);
  assert.equal(states.at(-1).status, 'error');
  fail = false;
  assert.deepEqual((await queue.flushBeacon()).beaconDesign, purple);
  assert.equal(states.at(-1).status, 'saved');
});

test('a successful HTTP response with a missing or incorrect color is not accepted as saved', async () => {
  const patch = { beaconDesign: purple };
  assert.throws(() => confirmProfileSave({ rev: 2 }, patch, 1), /not confirmed/);
  assert.throws(() => confirmProfileSave({ rev: 2, beaconDesign: { coat: '#ffffff' } }, patch, 1), /not confirmed/);
  assert.throws(() => confirmProfileSave({ rev: 1, ...patch }, patch, 1), /not confirmed/);
  const queue = createProfileSaveQueue({ rev: 1 }, async () => ({ rev: 2, beaconDesign: { coat: '#ffffff' } }));
  queue.queueBeacon(purple);
  await assert.rejects(queue.flushBeacon(), /not confirmed/);
  assert.equal(queue.hasPending(), true);
});

test('retrying an unconfirmed save uses the revision returned by the server', async () => {
  let calls = 0;
  const queue = createProfileSaveQueue({ rev: 1 }, async (patch, rev) => {
    calls += 1;
    if (calls === 1) return { rev: 2, beaconDesign: { coat: '#ffffff' } };
    assert.equal(rev, 2);
    return { ...patch, rev: 3 };
  });
  queue.queueBeacon(purple);
  await assert.rejects(queue.flushBeacon(), /not confirmed/);
  assert.deepEqual((await queue.flushBeacon()).beaconDesign, purple);
});
