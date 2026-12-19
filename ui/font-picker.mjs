import { readFontLibrary, searchFamilies } from '../src/library.mjs';
import { createFontList, createFontLoader, el, friendlyError } from './shared.mjs';
import { applyStyles } from './styles.mjs';

let nextPickerId = 0;

/**
 * The compact font box for application toolbars. Choosing a font that is not
 * on this computer downloads it first; `onChange` only fires for usable fonts.
 */
export async function mountFontPicker(root, { bridge, value = '', label = 'Font', onChange = () => {} }) {
  applyStyles();
  let library = readFontLibrary(await bridge.getLibrary());
  const loader = createFontLoader(bridge, { maxFaces: 40 });
  const id = `bd-picker-${nextPickerId += 1}`;
  let selected = library.families.find(family => family.family === value) ?? null;

  const list = createFontList({ label: `${label} list`, loader, rowHeight: 36, onActivate: choose, onSelect: syncActive });
  list.root.tabIndex = -1;
  const message = el('p', { class: 'bd-picker-message', role: 'status' });
  const popup = el('div', { class: 'bd-picker-popup', hidden: true }, list.root, message);
  const input = el('input', {
    class: 'bd-input', id, type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: 'false', value: selected?.family ?? value,
    'aria-expanded': 'false', 'aria-controls': list.listId, 'aria-autocomplete': 'list',
    onfocus: () => input.select(),
    onclick: () => open(''),
    oninput: () => open(input.value),
    onkeydown
  });
  const wrapper = el('div', { class: 'bd-type bd-picker' }, el('label', { class: 'bd-visually-hidden', for: id, text: label }), input, popup);

  function syncActive() {
    const active = list.root.getAttribute('aria-activedescendant');
    if (active) input.setAttribute('aria-activedescendant', active);
  }

  function open(query) {
    const matches = searchFamilies(library.families, { query, languages: library.languages });
    popup.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    list.setItems(matches, selected?.id);
    message.textContent = matches.length ? '' : 'No fonts match that name.';
    syncActive();
  }

  function close() {
    popup.hidden = true;
    input.value = selected?.family ?? value;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function onkeydown(event) {
    if (event.key === 'Escape') {
      if (!popup.hidden) event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      close();
    } else if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Enter'].includes(event.key)) {
      event.preventDefault();
      if (popup.hidden) open('');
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
    selected = library.families.find(item => item.id === family.id);
    message.textContent = '';
    close();
    onChange(selected);
  }

  const outside = event => { if (!popup.hidden && !wrapper.contains(event.target)) close(); };
  document.addEventListener('pointerdown', outside);
  root.replaceChildren(wrapper);
  return {
    get value() { return selected?.family ?? value; },
    destroy() {
      document.removeEventListener('pointerdown', outside);
      wrapper.remove();
    }
  };
}
