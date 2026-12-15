import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { accountDestination, clearSignInDestination, consumeSignInDestination,
  isProtectedPath, rememberSignInDestination } from '../src/auth/redirect.js';

afterEach(() => { clearSignInDestination(); delete globalThis.window; });

test('normal student sign-ins go to Nexus and faculty sign-ins go to their dashboard', () => {
  for (const path of ['/', '/welcome', '/login']) {
    assert.equal(accountDestination('student', path), '/nexus');
    assert.equal(accountDestination('faculty', path), '/faculty');
  }
});

test('explicit destinations survive refreshes, including Identity and mission links', () => {
  for (const path of ['/identity', '/nexus', '/challenge-beacon', '/assessments/pre', '/sectors/vitalis', '/sectors/vitalis/missions/vitalis-mission-01/advanced']) {
    assert.equal(accountDestination('student', path), null);
  }
  assert.equal(accountDestination('faculty', '/faculty/classes/class-123'), null);
});

test('pending links are role-aware and cannot override an explicit current route', () => {
  const mission = '/sectors/vitalis/missions/vitalis-mission-01/beginning';
  assert.equal(accountDestination('student', '/login', mission), mission);
  assert.equal(accountDestination('student', '/nexus', mission), null);
  assert.equal(accountDestination('faculty', '/login', mission), '/faculty');
  assert.equal(accountDestination('student', '/faculty'), '/nexus');
  assert.equal(accountDestination('faculty', '/identity'), '/faculty');
  assert.equal(accountDestination('faculty', '/login', '/faculty/classes/class-123'), '/faculty/classes/class-123');
});

test('external URLs and unrecognized paths cannot become post-login destinations', () => {
  for (const path of ['https://example.com', '//example.com', '/login', '/sectors/../identity', '/sectors/vitalis/missions/one/unknown', null]) {
    assert.equal(isProtectedPath(path), false);
    assert.equal(accountDestination('student', '/login', path), '/nexus');
  }
});

test('a stored deep link is consumed once and cleared for future normal sign-ins', () => {
  const values = new Map();
  globalThis.window = { sessionStorage: { setItem: (k, v) => values.set(k, v), getItem: k => values.get(k), removeItem: k => values.delete(k) } };
  rememberSignInDestination('/sectors/vitalis');
  assert.equal(values.size, 1);
  assert.equal(consumeSignInDestination(), '/sectors/vitalis');
  assert.equal(consumeSignInDestination(), null);
  assert.equal(values.size, 0);
});

test('password sign-in still retains a deep link when browser storage is blocked', () => {
  globalThis.window = { get sessionStorage() { throw new Error('Storage blocked'); } };
  rememberSignInDestination('/identity');
  assert.equal(consumeSignInDestination(), '/identity');
  rememberSignInDestination('/sectors/vitalis');
  clearSignInDestination();
  assert.equal(consumeSignInDestination(), null);
});
