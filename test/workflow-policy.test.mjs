import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8');
const coretextWorkflow = fs.readFileSync(new URL('../.github/workflows/coretext-smoke.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const packageLock = JSON.parse(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const runtimeChecker = fs.readFileSync(new URL('../scripts/check-node-version.mjs', import.meta.url), 'utf8');

test('Type Preview routine CI uses GitHub-hosted Ubuntu', () => {
  assert.ok(workflow.includes('runs-on: ubuntu-latest'));
  assert.ok(!workflow.includes('runs-on: [self-hosted'));
});

test('Type Preview routine CI uses read-only permissions and standard PR checks', () => {
  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('pull_request:'));
  assert.ok(workflow.includes('push:'));
  assert.doesNotMatch(workflow, /npm publish|gh release create|git push/);
});

test('package, lockfile, runtime checker and both workflows use Node.js 26.14.0', () => {
  assert.equal(packageJson.engines.node, '26.14.0');
  assert.equal(packageLock.packages[''].engines.node, '26.14.0');
  assert.ok(runtimeChecker.includes("const required = 'v26.14.0'"));
  assert.ok(workflow.includes('node-version: "26.14.0"'));
  assert.ok(workflow.includes('test "$(node --version)" = "v26.14.0"'));
  assert.ok(coretextWorkflow.includes('node-version: 26.14.0'));
  assert.ok(coretextWorkflow.includes('Set up Node.js 26.14.0'));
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
