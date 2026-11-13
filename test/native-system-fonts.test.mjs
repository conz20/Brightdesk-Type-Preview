import test from 'node:test';
import assert from 'node:assert/strict';
import { createLinuxFontconfigAdapter, createMacOSCoreTextAdapter, createWindowsDirectWriteAdapter, parseLinuxFontconfigOutput, parseMacOSCoreTextOutput, parseWindowsDirectWriteOutput } from '../src/native-system-fonts.mjs';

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

const validLinuxOutput = {
  source: 'system',
  platform: 'linux',
  provider: 'linux-fontconfig',
  families: [
    {
      familyName: 'DejaVu Sans',
      faces: [
        {
          faceName: 'DejaVu Sans',
          postScriptName: 'DejaVuSans',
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

test('accepts the exact Linux Fontconfig output envelope', () => {
  const result = parseLinuxFontconfigOutput(JSON.stringify(validLinuxOutput));
  assert.deepEqual(result, { families: validLinuxOutput.families });
});

test('rejects Linux native payloads with the wrong provider or extra properties', () => {
  assert.throws(() => parseLinuxFontconfigOutput(JSON.stringify({
    ...validLinuxOutput,
    provider: 'remote-font-api'
  })), /linux.*fontconfig/i);
  assert.throws(() => parseLinuxFontconfigOutput(JSON.stringify({
    ...validLinuxOutput,
    fontFiles: ['/usr/share/fonts/example.ttf']
  })), /unsupported.*field/i);
});

test('creates a fixed Linux Fontconfig adapter without shell configuration', () => {
  const adapter = createLinuxFontconfigAdapter({
    executablePath: '/opt/brightdesk/resources/native/brightdesk-fontconfig-discovery',
    trustedResourceRoot: '/opt/brightdesk/resources'
  });
  assert.equal(adapter.platform, 'linux');
  assert.equal(adapter.provider, 'linux-fontconfig');
  assert.equal(typeof adapter.enumerate, 'function');
});

test('rejects Linux helper paths outside the trusted resources directory', () => {
  assert.throws(() => createLinuxFontconfigAdapter({
    executablePath: '/tmp/other/brightdesk-fontconfig-discovery',
    trustedResourceRoot: '/opt/brightdesk/resources'
  }), /inside.*trusted/i);
});

const validWindowsOutput = {
  source: 'system',
  platform: 'windows',
  provider: 'windows-directwrite',
  families: [
    {
      familyName: 'Segoe UI Variable',
      faces: [
        {
          faceName: 'Segoe UI Variable Text',
          postScriptName: 'SegoeUIVariableText',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: [
            { tag: 'wght', min: 300, default: 400, max: 700 },
            { tag: 'opsz', min: 8, default: 12, max: 36 }
          ]
        }
      ]
    }
  ]
};

test('accepts the exact Windows DirectWrite output envelope', () => {
  const result = parseWindowsDirectWriteOutput(JSON.stringify(validWindowsOutput));
  assert.deepEqual(result, { families: validWindowsOutput.families });
});

test('rejects Windows native payloads from the wrong provider or with extra fields', () => {
  assert.throws(() => parseWindowsDirectWriteOutput(JSON.stringify({
    ...validWindowsOutput,
    provider: 'remote-font-api'
  })), /windows.*directwrite/i);
  assert.throws(() => parseWindowsDirectWriteOutput(JSON.stringify({
    ...validWindowsOutput,
    fontFiles: ['C:\\\\Windows\\\\Fonts\\\\segoeui.ttf']
  })), /unsupported.*field/i);
});

test('creates a fixed Windows DirectWrite adapter with a trusted executable path', () => {
  const adapter = createWindowsDirectWriteAdapter({
    executablePath: '/opt/brightdesk/resources/native/brightdesk-directwrite-discovery.exe',
    trustedResourceRoot: '/opt/brightdesk/resources'
  });
  assert.equal(adapter.platform, 'windows');
  assert.equal(adapter.provider, 'windows-directwrite');
  assert.equal(typeof adapter.enumerate, 'function');
});

test('rejects Windows helper paths outside the trusted resource directory', () => {
  assert.throws(() => createWindowsDirectWriteAdapter({
    executablePath: '/tmp/other/brightdesk-directwrite-discovery.exe',
    trustedResourceRoot: '/opt/brightdesk/resources'
  }), /inside.*trusted/i);
});

test('does not attempt to launch the Windows collector on a non-Windows host', { skip: process.platform === 'win32' }, async () => {
  const adapter = createWindowsDirectWriteAdapter({
    executablePath: '/opt/brightdesk/resources/native/brightdesk-directwrite-discovery.exe',
    trustedResourceRoot: '/opt/brightdesk/resources'
  });
  await assert.rejects(adapter.enumerate(), /Windows/i);
});


test('validates nested native font metadata before exposing parsed system results', () => {
  const withPath = structuredClone(validOutput);
  withPath.families[0].faces[0].path = '/Users/example/Library/Fonts/font.ttf';
  assert.throws(
    () => parseMacOSCoreTextOutput(JSON.stringify(withPath)),
    /unsupported face field: path/i
  );

  const withChecksum = structuredClone(validOutput);
  withChecksum.families[0].faces[0].sha256 = 'a'.repeat(64);
  assert.throws(
    () => parseMacOSCoreTextOutput(JSON.stringify(withChecksum)),
    /unsupported face field: sha256/i
  );

  const malformed = structuredClone(validOutput);
  malformed.families[0].faces = [];
  assert.throws(
    () => parseMacOSCoreTextOutput(JSON.stringify(malformed)),
    /at least one installed face/i
  );
});


test('rejects oversized native helper JSON before parsing', () => {
  const oversized = ' '.repeat(16 * 1024 * 1024 + 1);
  assert.throws(
    () => parseMacOSCoreTextOutput(oversized),
    /exceeds the 16 MiB safety limit/i
  );
});
