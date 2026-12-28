import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkVersion } from '../scripts/check-version.js';

const check = (version, latestTag, lockVersion = version) =>
  checkVersion({ packageVersion: version, lockVersion, latestTag });

test('accepts any version before the first release', () => {
  assert.equal(check('1.0.0', ''), '1.0.0');
});

test('accepts a newer version and compares the parts as numbers', () => {
  assert.equal(check('1.10.0', 'v1.9.3'), '1.10.0');
  assert.equal(check('2.0.0', 'v1.9.3'), '2.0.0');
  assert.equal(check('1.9.4', 'v1.9.3'), '1.9.4');
});

test('refuses a version that is already released or older', () => {
  assert.throws(() => check('1.9.3', 'v1.9.3'), /not newer/);
  assert.throws(() => check('1.8.9', 'v1.9.3'), /not newer/);
});

test('refuses different versions in package.json and package-lock.json', () => {
  assert.throws(() => check('1.1.0', 'v1.0.0', '1.0.0'), /package-lock\.json has 1\.0\.0/);
});

test('refuses a version in another format', () => {
  assert.throws(() => check('1.1.0-beta', 'v1.0.0'), /format/);
});
