/**
 * Drive an installed Chrome directly, with no extra packages and no web server.
 * Page files are answered from disk inside the browser's own request hook, and
 * window.brightdeskFonts is wired to a real preview host in this process.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ORIGIN = 'https://brightdesk.test';
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript' };

async function findChrome() {
  const programs = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...programs.map(folder => path.join(folder, 'Google', 'Chrome', 'Application', 'chrome.exe'))
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (await fs.access(candidate).then(() => true, () => false)) return candidate;
  }
  throw new Error('Google Chrome is needed for the browser tests. Set CHROME_PATH to its location.');
}

/** Runs in the page: forwards each bridge call to this process. */
function installBridge(operations) {
  const waiting = new Map();
  let next = 0;
  const call = (operation, args, onProgress) => new Promise((resolve, reject) => {
    next += 1;
    waiting.set(next, { resolve, reject, onProgress });
    globalThis.brightdeskHostCall(JSON.stringify({ id: next, operation, args }));
  });
  globalThis.brightdeskReply = ({ id, value, bytes, error, progress }) => {
    const entry = waiting.get(id);
    if (progress) { entry?.onProgress?.(progress); return; }
    waiting.delete(id);
    if (error) entry.reject(Object.assign(new Error(error.message), { code: error.code }));
    else entry.resolve(bytes === undefined ? value : Uint8Array.from(atob(bytes), letter => letter.charCodeAt(0)));
  };
  globalThis.brightdeskFonts = Object.fromEntries(operations.map(operation => [operation, (...args) => call(operation, args)]));
  globalThis.brightdeskFonts.download = (id, onProgress) => call('download', [id], onProgress);
}

export async function openPage({ host, page = '/ui/index.html', width = 1280, height = 860 }) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-chrome-'));
  const chrome = spawn(await findChrome(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--disable-background-networking', `--window-size=${width},${height}`,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let output = '';
    chrome.stderr.on('data', chunk => {
      output += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(output);
      if (match) resolve(match[1]);
    });
    chrome.on('error', reject);
    chrome.on('exit', code => reject(new Error(`Chrome closed early (${code}). ${output.slice(-500)}`)));
  });

  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  const errors = [];
  const requests = [];
  let next = 0;
  let sessionId;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    next += 1;
    waiting.set(next, { resolve, reject, method });
    socket.send(JSON.stringify({ id: next, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const reply = message => send('Runtime.evaluate', { expression: `brightdeskReply(${JSON.stringify(message)})` });

  async function answerRequest({ requestId, request }) {
    requests.push(request.url);
    const url = new URL(request.url);
    const file = path.join(ROOT, ...url.pathname.split('/').filter(Boolean));
    const type = TYPES[path.extname(file)];
    const body = url.origin === ORIGIN && type && file.startsWith(ROOT) ? await fs.readFile(file).catch(() => null) : null;
    await send('Fetch.fulfillRequest', {
      requestId, responseCode: body ? 200 : 404, body: (body ?? Buffer.from('')).toString('base64'),
      responseHeaders: [{ name: 'Content-Type', value: type ?? 'text/plain' }]
    });
  }

  async function answerCall(payload) {
    const { id, operation, args } = JSON.parse(payload);
    try {
      const value = operation === 'download'
        ? await host.download(args[0], progress => { reply({ id, progress }); })
        : await host[operation](...args);
      await reply(value instanceof Uint8Array ? { id, bytes: Buffer.from(value).toString('base64') } : { id, value });
    } catch (error) {
      await reply({ id, error: { message: error.message, code: error.code } });
    }
  }

  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const entry = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
      else entry.resolve(message.result);
    } else if (message.method === 'Fetch.requestPaused') answerRequest(message.params).catch(error => errors.push(error.message));
    else if (message.method === 'Runtime.bindingCalled') answerCall(message.params.payload).catch(error => errors.push(error.message));
    else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(message.params.entry.text);
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Runtime.addBinding', { name: 'brightdeskHostCall' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${installBridge})(${JSON.stringify(Object.keys(host))})` });
  await send('Page.navigate', { url: page.startsWith('/') ? ORIGIN + page : page });

  const tab = {
    errors,
    requests,
    send,
    async evaluate(action, ...args) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression: `(${action})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    async waitFor(action, ...args) {
      const deadline = Date.now() + 60_000;
      for (;;) {
        const value = await tab.evaluate(action, ...args).catch(() => null);
        if (value) return value;
        if (Date.now() > deadline) throw new Error(`Timed out waiting for ${action}. Page errors: ${errors.join(' | ') || 'none'}`);
        await new Promise(resolve => { setTimeout(resolve, 50); });
      }
    },
    async press(key) {
      const codes = { ArrowDown: 40, ArrowUp: 38, ArrowRight: 39, Enter: 13, Escape: 27, End: 35 };
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: codes[key] });
    },
    async screenshot(name) {
      if (!process.env.BRIGHTDESK_SCREENSHOTS) return;
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      await fs.mkdir(process.env.BRIGHTDESK_SCREENSHOTS, { recursive: true });
      await fs.writeFile(path.join(process.env.BRIGHTDESK_SCREENSHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    },
    async close() {
      const exited = new Promise(resolve => { chrome.removeAllListeners('exit'); chrome.on('exit', resolve); });
      socket.close();
      chrome.kill();
      await exited;
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  };
  return tab;
}
