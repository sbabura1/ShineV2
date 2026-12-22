import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moodReflection } from '../src/prototype/utils/moodReflection.js';

test('frustrated to happy produces a descriptive reflection without a score', () => {
  const result = moodReflection('Frustrated', 'Happy');
  assert.equal(result.title, 'A brighter finish');
  assert.equal(result.before, 'Frustrated');
  assert.equal(result.after, 'Happy');
  assert.match(result.description, /checked in feeling frustrated and finished feeling happy/);
  assert.deepEqual(Object.keys(result).sort(), ['after', 'before', 'description', 'title']);
  assert.ok(Object.values(result).every(value => typeof value === 'string'));
});

test('positive, neutral, and challenging finishes use supportive descriptions', () => {
  assert.equal(moodReflection('Happy', 'Proud').title, 'A positive start and finish');
  assert.equal(moodReflection('Neutral', 'Neutral').title, 'A neutral start and finish');
  assert.equal(moodReflection('Excited', 'Neutral').title, 'A moment to reflect');
  for (const mood of ['Confused', 'Frustrated', 'Worried', 'Bored']) {
    assert.equal(moodReflection('Happy', mood).title, 'Your experience matters');
    assert.equal(moodReflection(mood, mood).title, 'Your experience matters');
    assert.equal(moodReflection(mood, 'Proud').title, 'A brighter finish');
  }
});

test('missing, private and unknown moods do not produce a comparison', () => {
  for (const mood of [null, undefined, '', 'Prefer not to say', 'Unknown']) {
    assert.equal(moodReflection(mood, 'Happy'), null);
    assert.equal(moodReflection('Proud', mood), null);
  }
});

test('all shared mood pairs retain the original labels without numeric values', () => {
  const moods = ['Proud', 'Happy', 'Excited', 'Neutral', 'Confused', 'Frustrated', 'Worried', 'Bored'];
  for (const before of moods) for (const after of moods) {
    const result = moodReflection(before, after);
    assert.equal(result.before, before);
    assert.equal(result.after, after);
    assert.ok(result.title && result.description);
    assert.ok(Object.values(result).every(value => typeof value === 'string'));
  }
});
