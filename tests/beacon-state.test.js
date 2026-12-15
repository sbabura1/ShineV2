import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstAttemptBeaconState } from '../src/components/beacon/beaconState.js';

test('the first-attempt celebration starts at 3/5, including higher scores', () => {
  for (let score = 0; score <= 5; score += 1) {
    assert.equal(firstAttemptBeaconState({ score, maximumScore: 5 }), score >= 3 ? 'celebrate' : 'encourage');
  }
});

test('successful retries do not turn a low first attempt into a first-attempt celebration', () => {
  const questionResults = Array.from({ length: 5 }, (_, index) => ({ correct: index < 2, retry: index >= 2 ? { correct: true } : undefined }));
  assert.equal(firstAttemptBeaconState({ score: 5, maximumScore: 5, questionResults }), 'encourage');
  assert.equal(firstAttemptBeaconState({ score: 5, maximumScore: 5, firstAttempt: { score: 2, maximumScore: 5 } }), 'encourage');
});

test('the 60% boundary uses the actual score rather than the rounded display percentage', () => {
  assert.equal(firstAttemptBeaconState({ score: 599, maximumScore: 1000, percentage: 60 }), 'encourage');
  assert.equal(firstAttemptBeaconState({ score: 6, maximumScore: 10 }), 'celebrate');
  assert.equal(firstAttemptBeaconState({ questionResults: [{ correct: true }, { correct: true }, { correct: false }] }), 'celebrate');
});

test('unknown or unscored results stay neutral', () => {
  for (const result of [{}, { score: 0, maximumScore: 0 }, { percentage: 100 }, { score: null, maximumScore: 5 }]) {
    assert.equal(firstAttemptBeaconState(result), 'idle');
  }
});
