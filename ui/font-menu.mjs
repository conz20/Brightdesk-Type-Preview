/**
 * Upgrades a product's existing Font menus to the searchable font picker. Add
 * it to a page with the menus it should look after:
 *
 *   <script type="module" src="vendor/brightdesk-type-preview/ui/font-menu.mjs"
 *           data-font-menus="select[aria-label='Font']"></script>
 *
 * The menu itself stays in the page as the source of truth. Choosing a font
 * sets its value and sends the same change event as before, so the product's
 * own undo, saving and document code does not change.
 */
import { mountFontPicker } from './font-picker.mjs';
import { mountFontPreview } from './font-preview.mjs';
import { el } from './shared.mjs';

const SELECTOR = document.querySelector('script[data-font-menus]')?.dataset.fontMenus;
const NATIVE_VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

function createBridge({ call, onProgress }) {
  const listeners = new Set();
  onProgress(progress => listeners.forEach(listener => listener(progress)));
  const run = operation => async (...args) => {
    const { value, error } = await call(operation, ...args);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return value;
  };
  const operations = ['loadFace', 'remove', 'install', 'uninstall', 'refreshCatalogue', 'openPublisherPage', 'getLicense'];
  const bridge = Object.fromEntries(operations.map(operation => [operation, run(operation)]));
  // Ribbons are redrawn often, so every menu shares one copy of the font list.
  let library;
  bridge.getLibrary = ({ refresh = false } = {}) => {
    if (!library || refresh) {
      library = run('getLibrary')({ refresh });
      library.catch(() => { library = undefined; });
    }
    return library;
  };
  bridge.download = async (id, onProgressFor) => {
    const listener = progress => { if (progress.id === id) onProgressFor?.(progress); };
    listeners.add(listener);
    try { return await run('download')(id); } finally {
      listeners.delete(listener);
      library = undefined;
    }
  };
  return bridge;
}

/** Match the product's light or dark look, whichever the person has chosen in it. */
function themeBehind(node) {
  for (let at = node; at; at = at.parentElement) {
    const [red, green, blue, alpha = 1] = getComputedStyle(at).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [];
    if (alpha > 0.5) return red * 0.299 + green * 0.587 + blue * 0.114 < 110 ? 'dark' : 'light';
  }
  return 'light';
}

function openBrowser(bridge, near, value, use) {
  const body = el('div', { class: 'bd-dialog-body' });
  const dialog = el('dialog', { class: 'bd-type bd-dialog', 'aria-label': 'Fonts', 'data-theme': themeBehind(near) },
    el('form', { class: 'bd-dialog-bar', method: 'dialog' }, el('button', { class: 'bd-button', text: 'Close' })), body);
  let browser;
  dialog.addEventListener('close', () => { browser?.destroy(); dialog.remove(); });
  document.body.append(dialog);
  dialog.showModal();
  mountFontPreview(body, { bridge, value, onUse: family => { dialog.close(); use(family); } })
    .then(mounted => { if (dialog.isConnected) browser = mounted; else mounted.destroy(); })
    .catch(() => { body.textContent = 'The font list could not be opened. Close this window and try again.'; });
}

const isDefault = option => option.value === '' || option.dataset.defaultFont !== undefined;

async function upgrade(select, bridge) {
  select.dataset.brightdeskFonts = 'on';
  const host = el('span', { class: 'bd-font-menu' });
  const options = () => [...select.options];
  const optionFor = name => options().find(option => option.value === name) ?? options().find(option => !isDefault(option) && option.text === name);
  const shown = () => {
    const option = select.selectedOptions[0];
    return option ? (isDefault(option) ? option.text : option.value) : '';
  };

  function use(name) {
    if (!optionFor(name)) select.add(new Option(name, name));
    NATIVE_VALUE.set.call(select, optionFor(name).value);
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const normal = options().find(isDefault);
  const picker = await mountFontPicker(host, {
    bridge, value: shown(), label: select.getAttribute('aria-label') || select.labels?.[0]?.textContent.trim() || 'Font',
    onChange: family => use(family.family),
    onMore: () => openBrowser(bridge, host, shown(), family => use(family.family)),
    defaultFont: normal && { label: normal.text, choose: () => { NATIVE_VALUE.set.call(select, normal.value); select.dispatchEvent(new Event('change', { bubbles: true })); } }
  });
  if (!select.isConnected) { picker.destroy(); return; }

  const sync = () => {
    picker.setValue(shown());
    picker.setDisabled(select.disabled);
    host.firstElementChild.dataset.theme = themeBehind(host);
  };
  // Products set the menu as the cursor moves. Follow it, including fonts that were never in the short list.
  Object.defineProperty(select, 'value', {
    configurable: true,
    get: () => NATIVE_VALUE.get.call(select),
    set(value) {
      const name = String(value ?? '');
      if (name && !options().some(option => option.value === name)) select.add(new Option(name, name));
      NATIVE_VALUE.set.call(select, name);
      sync();
    }
  });
  select.addEventListener('change', sync);
  new MutationObserver(sync).observe(select, { attributes: true, attributeFilter: ['disabled'], childList: true, subtree: true });
  host.style.width = `${Math.max(select.offsetWidth, 150)}px`;
  select.after(host);
  select.style.setProperty('display', 'none', 'important');
  sync();
}

if (SELECTOR && window.brightdeskFonts) {
  const bridge = createBridge(window.brightdeskFonts);
  const find = () => {
    for (const select of document.querySelectorAll(SELECTOR)) {
      // If the font list cannot be read, the ordinary menu is still there.
      if (select instanceof HTMLSelectElement && !select.dataset.brightdeskFonts) upgrade(select, bridge).catch(error => console.warn('Brightdesk fonts:', error.message));
    }
  };
  let waiting = false;
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    queueMicrotask(() => { waiting = false; find(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  find();
}
