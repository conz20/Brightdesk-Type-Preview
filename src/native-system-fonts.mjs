import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const executeFile = promisify(execFile);
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const HELPER_TIMEOUT_MS = 15_000;

function fail(message) {
  throw new TypeError(`Type Preview: ${message}`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertContainedPath(rootPath, executablePath) {
  const relativePath = relative(rootPath, executablePath);
  if (
    relativePath.length === 0 ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    fail('the Core Text helper executable must be inside the trusted resource directory.');
  }
}

function assertExactKeys(value, expected, label) {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length || actual.some((key, index) => key !== wanted[index])) {
    fail(`${label} contains unsupported or missing fields.`);
  }
}

/** Validate the fixed JSON envelope emitted by the native macOS helper. */
export function parseMacOSCoreTextOutput(stdout) {
  if (typeof stdout !== 'string' || stdout.trim().length === 0) {
    fail('the Core Text helper returned empty output.');
  }

  let payload;
  try {
    payload = JSON.parse(stdout);
  } catch {
    fail('the Core Text helper did not return valid JSON.');
  }

  if (!isRecord(payload)) fail('the Core Text helper result must be an object.');
  assertExactKeys(payload, ['source', 'platform', 'provider', 'families'], 'native helper result');
  if (
    payload.source !== 'system' ||
    payload.platform !== 'macos' ||
    payload.provider !== 'macos-coretext'
  ) {
    fail('the native helper result must identify system fonts from macos Core Text.');
  }
  if (!Array.isArray(payload.families)) {
    fail('the Core Text helper result families field must be an array.');
  }

  return { families: payload.families };
}

async function resolveTrustedExecutable(rootPath, executablePath) {
  let canonicalRoot;
  let canonicalExecutable;
  try {
    [canonicalRoot, canonicalExecutable] = await Promise.all([
      realpath(rootPath),
      realpath(executablePath)
    ]);
  } catch {
    fail('the Core Text helper or trusted resource directory does not exist.');
  }

  assertContainedPath(canonicalRoot, canonicalExecutable);

  let rootInfo;
  let executableInfo;
  try {
    [rootInfo, executableInfo] = await Promise.all([
      stat(canonicalRoot),
      stat(canonicalExecutable)
    ]);
    await access(canonicalExecutable, constants.X_OK);
  } catch {
    fail('the Core Text helper must be an executable file inside the trusted resource directory.');
  }

  if (!rootInfo.isDirectory() || !executableInfo.isFile()) {
    fail('the trusted resource directory or Core Text helper has an invalid file type.');
  }

  return { canonicalRoot, canonicalExecutable };
}

/**
 * Create a macOS-only adapter for the packaged Core Text helper.
 *
 * Both paths must be absolute. The helper must resolve to a regular executable
 * beneath the trusted application resource directory. It is started without a
 * shell, arguments, environment overrides or a network dependency.
 */
export function createMacOSCoreTextAdapter(options) {
  if (!isRecord(options)) fail('Core Text adapter options must be an object.');
  assertExactKeys(options, ['executablePath', 'trustedResourceRoot'], 'Core Text adapter options');

  const { executablePath, trustedResourceRoot } = options;
  if (typeof executablePath !== 'string' || !isAbsolute(executablePath)) {
    fail('executablePath must be an absolute path.');
  }
  if (typeof trustedResourceRoot !== 'string' || !isAbsolute(trustedResourceRoot)) {
    fail('trustedResourceRoot must be an absolute path.');
  }

  const rootPath = resolve(trustedResourceRoot);
  const requestedExecutable = resolve(executablePath);
  assertContainedPath(rootPath, requestedExecutable);

  return {
    platform: 'macos',
    provider: 'macos-coretext',
    async enumerate() {
      if (process.platform !== 'darwin') {
        fail('the Core Text helper can only run on macOS.');
      }

      const { canonicalRoot, canonicalExecutable } = await resolveTrustedExecutable(
        rootPath,
        requestedExecutable
      );

      let result;
      try {
        result = await executeFile(canonicalExecutable, [], {
          cwd: canonicalRoot,
          encoding: 'utf8',
          timeout: HELPER_TIMEOUT_MS,
          maxBuffer: MAX_OUTPUT_BYTES,
          shell: false,
          windowsHide: true
        });
      } catch (error) {
        const detail = error && typeof error.message === 'string'
          ? error.message
          : 'unknown execution error';
        throw new Error(`Type Preview: Core Text helper failed: ${detail}`);
      }

      return parseMacOSCoreTextOutput(result.stdout);
    }
  };
}
