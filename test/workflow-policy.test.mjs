import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8');
const coretextWorkflow = fs.readFileSync(new URL('../.github/workflows/coretext-smoke.yml', import.meta.url), 'utf8');

test('Type Preview routine CI uses GitHub-hosted Ubuntu', () => {
  assert.ok(workflow.includes('runs-on: ubuntu-latest'));
  assert.doesNotMatch(workflow, /runs-on:\\s*\\[.*self-hosted/);
});

test('Type Preview routine CI uses read-only permissions and standard PR checks', () => {
  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('pull_request:'));
  assert.ok(workflow.includes('push:'));
  assert.doesNotMatch(workflow, /npm publish|gh release create|git push/);
});

test('Type Preview routine CI pins the exact Node.js runtime and immutable actions', () => {
  assert.ok(workflow.includes('node-version: "26.14.0"'));
  assert.ok(workflow.includes('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1'));
  assert.ok(workflow.includes('actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1'));
  assert.ok(workflow.includes('persist-credentials: false'));
});

test('routine Type Preview CI runs local contracts on Linux without a macOS native build', () => {
  assert.ok(workflow.includes('npm run verify'));
  assert.ok(!workflow.includes('native:build:macos'));
  assert.ok(!workflow.includes('native:test:macos'));
});

test('the macOS Core Text build and acceptance tests are available as a manual-only hosted job', () => {
  assert.ok(coretextWorkflow.includes('workflow_dispatch:'));
  assert.ok(coretextWorkflow.includes('runs-on: macos-latest'));
  assert.ok(coretextWorkflow.includes('npm run native:build:macos'));
  assert.ok(coretextWorkflow.includes('npm run native:test:macos'));
  assert.ok(!coretextWorkflow.includes('pull_request:'));
  assert.ok(!coretextWorkflow.includes('push:'));
});
