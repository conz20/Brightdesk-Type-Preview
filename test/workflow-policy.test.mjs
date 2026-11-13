import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8');

test('Type Preview CI uses only the approved private macOS runner', () => {
  assert.match(workflow, /runs-on:\s*\[self-hosted,\s*macOS,\s*ARM64\]/);
  assert.doesNotMatch(workflow, /ubuntu-latest|windows-latest|macos-latest/);
});

test('Type Preview CI uses read-only permissions and no publishing triggers', () => {
  assert.match(workflow, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /push:/);
  assert.doesNotMatch(workflow, /workflow_dispatch|repository_dispatch|npm publish|gh release create|git push/);
});

test('Type Preview CI pins the exact Node.js and immutable action revisions', () => {
  assert.match(workflow, /node-version:\s*["']24\.22\.2["']/);
  assert.match(workflow, /actions\/checkout@[a-f0-9]{40}/);
  assert.match(workflow, /actions\/setup-node@[a-f0-9]{40}/);
  assert.match(workflow, /persist-credentials:\s*false/);
});

test('Type Preview CI verifies local-only contracts and the native Core Text collector', () => {
  assert.match(workflow, /npm run verify/);
  assert.match(workflow, /npm run native:build:macos/);
  assert.match(workflow, /npm run native:test:macos/);
});
