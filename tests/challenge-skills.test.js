import { test } from 'node:test';
import assert from 'node:assert/strict';
import { challengeSectors, filterChallengeSkills } from '../src/components/beacon/challengeSkills.js';
const skills = [
  { id:'QR-01', name:'Frequency tables', sectors:['Gateway','Venture'] },
  { id:'QR-02', name:'Univariate table interpretation', sectors:['Gateway'] },
  { id:'QR-32', name:'Calculate percent change relative to a baseline', sectors:['Vitalis'] },
];
test('skill search matches workbook names, IDs and sectors without changing the catalog', () => {
  assert.equal(filterChallengeSkills(skills,' qr-32 ')[0].id,'QR-32');
  assert.equal(filterChallengeSkills(skills,'frequency')[0].id,'QR-01');
  assert.equal(filterChallengeSkills(skills,'gateway').length,2);
  assert.equal(skills.length,3);
});
test('sector and text filters combine and handle empty results and older catalogs', () => {
  assert.equal(filterChallengeSkills(skills,'table','Gateway').length,2);
  assert.deepEqual(filterChallengeSkills(skills,'baseline','Gateway'),[]);
  assert.deepEqual(challengeSectors(skills),['Gateway','Venture','Vitalis']);
  assert.deepEqual(challengeSectors([{id:'rates',name:'Rates'}]),[]);
});
