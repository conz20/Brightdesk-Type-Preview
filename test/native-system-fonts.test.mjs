import test from 'node:test';
import assert from 'node:assert/strict';
import { createMacOSCoreTextAdapter, parseMacOSCoreTextOutput } from '../src/native-system-fonts.mjs';

const validOutput = {
  source: 'system',
  platform: 'macos',
  provider: 'macos-coretext',
  families: [
    {
      familyName: 'Aptos',
      faces: [
        {
          faceName: 'Aptos',
          postScriptName: 'Aptos',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: []
        }
      ]
    }
  ]
};

test('accepts the exact macOS Core Text output envelope', () => {
  const result = parseMacOSCoreTextOutput(JSON.stringify(validOutput));
  assert.deepEqual(result, { families: validOutput.families });
});

test('rejects malformed native helper JSON', () => {
  assert.throws(() => parseMacOSCoreTextOutput('{not-json'), /valid JSON/i);
});

test('rejects a native payload from the wrong platform or provider', () => {
  assert.throws(() => parseMacOSCoreTextOutput(JSON.stringify({
    ...validOutput,
    platform: 'windows'
  })), /macos.*coretext/i);
  assert.throws(() => parseMacOSCoreTextOutput(JSON.stringify({
    ...validOutput,
    provider: 'remote-font-api'
  })), /macos.*coretext/i);
});

test('rejects extra native payload fields such as URLs or paths', () => {
  assert.throws(() => parseMacOSCoreTextOutput(JSON.stringify({
    ...validOutput,
    catalogueUrl: 'https://fonts.example.invalid/catalogue'
  })), /unsupported.*field/i);
});

test('requires absolute helper and trusted resource paths', () => {
  assert.throws(() => createMacOSCoreTextAdapter({
    executablePath: 'native/brightdesk-font-discovery',
    trustedResourceRoot: '/Applications/Brightdesk.app/Contents/Resources'
  }), /absolute/i);
  assert.throws(() => createMacOSCoreTextAdapter({
    executablePath: '/tmp/brightdesk-font-discovery',
    trustedResourceRoot: 'relative/resources'
  }), /absolute/i);
});

test('requires the helper executable to be inside the trusted resource directory', () => {
  assert.throws(() => createMacOSCoreTextAdapter({
    executablePath: '/tmp/outside/brightdesk-font-discovery',
    trustedResourceRoot: '/tmp/resources'
  }), /inside.*trusted/i);
  assert.throws(() => createMacOSCoreTextAdapter({
    executablePath: '/tmp/resources',
    trustedResourceRoot: '/tmp/resources'
  }), /inside.*trusted/i);
});

test('exposes only the fixed macOS Core Text adapter identity', () => {
  const adapter = createMacOSCoreTextAdapter({
    executablePath: '/Applications/Brightdesk.app/Contents/Resources/native/brightdesk-font-discovery',
    trustedResourceRoot: '/Applications/Brightdesk.app/Contents/Resources'
  });
  assert.equal(adapter.platform, 'macos');
  assert.equal(adapter.provider, 'macos-coretext');
  assert.equal(typeof adapter.enumerate, 'function');
});
