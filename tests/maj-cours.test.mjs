// Tests du script de mise à jour des cours : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireNombre, lireDate } from '../scripts/maj-cours.mjs';

test('lireNombre comprend les formats anglais et français', () => {
  assert.equal(lireNombre('11,234.50'), 11234.5);
  assert.equal(lireNombre('11.234,50'), 11234.5);
  assert.equal(lireNombre('2,345'), 2345);
  assert.equal(lireNombre('1,0832'), 1.0832);
  assert.equal(lireNombre('1.0832'), 1.0832);
  assert.ok(Number.isNaN(lireNombre('-')));
});

test('lireDate reconnaît les dates westmetall', () => {
  assert.equal(lireDate('12. December 2026'), '2026-12-12');
  assert.equal(lireDate('02. November 2026'), '2026-11-02');
  assert.equal(lireDate('December 12, 2026'), '2026-12-12');
  assert.equal(lireDate('12.12.2026'), '2026-12-12');
  assert.equal(lireDate('2026-12-12'), '2026-12-12');
  assert.equal(lireDate('31. February 2026'), null);
  assert.equal(lireDate('date'), null);
});
