import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import { missingPackage } from '../playground/runner';

suite('Database dependencies', () => {
  test('distinguishes the two Psycopg drivers and the standard library', () => {
    assert.equal(missingPackage("No module named 'psycopg.sql'"), 'psycopg[binary]');
    assert.equal(missingPackage("No module named 'psycopg2'"), 'psycopg2-binary');
    assert.equal(missingPackage("No module named 'sqlite3'"), undefined);
  });

  test('identifies the optional geometry adapter dependency', () => {
    assert.equal(missingPackage("The module psycopg.types.shapely requires the package 'Shapely' to be installed"), 'shapely');
  });
});
