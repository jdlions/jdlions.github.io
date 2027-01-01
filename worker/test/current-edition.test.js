import test from 'node:test';
import assert from 'node:assert/strict';
import { currentEdition } from '../../assets/js/shared/issue-publication.js';

test('an issue is named after the year its season began', () => {
  const at = iso => Object.values(currentEdition(new Date(iso))).join(' ');
  assert.equal(at('2026-12-20T00:00:00+09:00'), '2026 Winter');
  assert.equal(at('2027-02-15T00:00:00+09:00'), '2026 Winter');
  assert.equal(at('2027-01-01T00:30:00+09:00'), '2026 Winter');
  assert.equal(at('2027-07-10T00:00:00+09:00'), '2027 Summer');
});
