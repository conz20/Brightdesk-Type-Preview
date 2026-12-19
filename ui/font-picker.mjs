import { readFontLibrary, searchFamilies } from '../src/library.mjs';
import { createFontList, createFontLoader, el, friendlyError } from './shared.mjs';
import { applyStyles } from './styles.mjs';

let nextPickerId = 0;
const GAP = 4;

/**
 * The compact font box for application toolbars. Choosing a font that is not
 * on this computer downloads it first; `onChange` only fires for usable fonts.
 *
 * `onMore` adds a button for the full font browser. `defaultFont` is
 * { label, choose } and adds a button that goes back to the document's font.
 */
export async function mountFontPicker(root, { bridge, value = '', label = 'Font', onChange = () => {}, onMore, defaultFont }) {
  applyStyles();
  let library = readFontLibrary(await bridge.getLibrary());
  const loader = createFontLoader(bridge, { maxFaces: 40 });
  const id = `bd-picker-${nextPickerId += 1}`;
  let shown = value;
  const current = () => library.families.find(family => family.family === shown);

  const list = createFontList({ label: `${label} list`, loader, rowHeight: 36, onActivate: choose, onSelect: syncActive });
  list.root.tabIndex = -1;
  const message = el('p', { class: 'bd-picker-message', role: 'status' });
  const footer = (defaultFont || onMore) && el('div', { class: 'bd-picker-footer' },
    defaultFont && el('button', { class: 'bd-button bd-quiet', type: 'button', text: defaultFont.label, onclick: () => { shown = defaultFont.label; close(); defaultFont.choose(); } }),
    onMore && el('button', { class: 'bd-button bd-quiet', type: 'button', text: 'More fonts…', onclick: () => { close(); onMore(); } }));
  // A popover is drawn above everything, so a toolbar that clips its contents cannot cut the list off.
  const popup = el('div', { class: 'bd-picker-popup', popover: 'manual' }, list.root, message, footer);
  const input = el('input', {
    class: 'bd-input', id, type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: 'false', value: shown, title: shown,
    'aria-expanded': 'false', 'aria-controls': list.listId, 'aria-autocomplete': 'list',
    onfocus: () => input.select(),
    onclick: () => open(''),
    oninput: () => open(input.value),
    onkeydown
  });
  // The arrow is for the mouse. From the keyboard, the box itself opens the list with the down arrow.
  const arrow = el('button', {
    class: 'bd-picker-arrow', type: 'button', tabindex: -1, 'aria-label': `Show the ${label} list`,
    onmousedown: event => event.preventDefault(),
    onclick: () => { if (isOpen()) close(); else { input.focus(); open(''); } }
  });
  const wrapper = el('div', { class: 'bd-type bd-picker' }, el('label', { class: 'bd-visually-hidden', for: id, text: label }), input, arrow, popup);
  const isOpen = () => popup.matches(':popover-open');

  function syncActive() {
    const active = list.root.getAttribute('aria-activedescendant');
    if (active) input.setAttribute('aria-activedescendant', active);
  }

  function place() {
    const box = input.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = popup;
    const below = box.bottom + GAP;
    popup.style.top = `${Math.max(GAP, below + height > innerHeight && box.top - GAP - height > 0 ? box.top - GAP - height : below)}px`;
    popup.style.left = `${Math.max(GAP, Math.min(box.left, innerWidth - width - GAP))}px`;
  }

  const outside = event => { if (!wrapper.contains(event.target)) close(); };
  const moved = event => { if (!popup.contains(event.target)) close(); };
  function listen(method) {
    document[method]('pointerdown', outside, true);
    document[method]('scroll', moved, true);
    window[method]('resize', close);
  }

  function open(query) {
    const matches = searchFamilies(library.families, { query, languages: library.languages });
    if (!isOpen()) {
      popup.showPopover();
      listen('addEventListener');
    }
    input.setAttribute('aria-expanded', 'true');
    list.setItems(matches, current()?.id);
    message.textContent = matches.length ? '' : 'No fonts or languages match that name.';
    place();
    syncActive();
  }

  function close() {
    listen('removeEventListener');
    if (popup.isConnected && isOpen()) popup.hidePopover();
    input.value = shown;
    input.title = shown;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function onkeydown(event) {
    if (event.key === 'Escape') {
      if (isOpen()) { event.preventDefault(); event.stopPropagation(); }
      close();
    } else if (event.key === 'Tab') {
      // Let Tab reach the buttons under the list, and close when it leaves.
      if (!isOpen() || event.shiftKey || !footer) close();
    } else if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Enter'].includes(event.key)) {
      event.preventDefault();
      if (!isOpen()) open('');
      else if (list.handleKey(event.key)) syncActive();
    }
  }

  async function choose(family) {
    if (family.status === 'get-from-publisher') {
      message.textContent = `${family.family} is not on this computer. ${family.alternative ? `${family.alternative} is a free font with matching widths.` : `It is available from ${family.source.name}.`}`;
      return;
    }
    if (family.status === 'download-required' && !family.installedOnSystem) {
      message.textContent = `Downloading ${family.family}…`;
      try {
        await bridge.download(family.id);
        library = readFontLibrary(await bridge.getLibrary());
      } catch (error) {
        message.textContent = friendlyError(error);
        return;
      }
    }
    const chosen = library.families.find(item => item.id === family.id);
    shown = chosen.family;
    message.textContent = '';
    close();
    onChange(chosen);
  }

  popup.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
    input.focus();
  });
  wrapper.addEventListener('focusout', event => {
    if (event.relatedTarget && isOpen() && !wrapper.contains(event.relatedTarget)) close();
  });
  root.replaceChildren(wrapper);
  return {
    get value() { return shown; },
    /** Show a font chosen elsewhere, for example as the cursor moves. */
    setValue(name) {
      if (name === shown) return;
      shown = name;
      if (!isOpen()) close();
    },
    setDisabled(disabled) { input.disabled = disabled; arrow.disabled = disabled; },
    destroy() {
      close();
      wrapper.remove();
    }
  };
}
