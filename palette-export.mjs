import { createPaletteImage, renderPaletteImage } from './palette-image.mjs?v=inline-share-title';
import { generatePaletteName } from './palette-name.mjs';
import { spaces } from './model.mjs?v=no-hue-badge';

export function paletteText(colors, format) {
  if (format === 'json') return JSON.stringify(colors, null, 2);
  return ':root {\n' + colors.map((color, i) => '  --color-' + (i + 1) + ': ' + color + ';').join('\n') + '\n}';
}

export function paletteHash({ key, drawIn, controls, freeHandles, colorCount, shift }) {
  const data = JSON.stringify([1, key, drawIn, controls, freeHandles, colorCount, shift]);
  return '#palette=' + btoa(data).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function paletteLink(location, palette) {
  const url = new URL(location);
  url.search = '';
  url.hash = paletteHash(palette);
  return url.href;
}

export function readSharedPalette(hash) {
  if (!hash.startsWith('#palette=')) return null;
  const token = hash.slice(9);
  try {
    if (!/^[A-Za-z0-9_-]{1,4096}$/.test(token)) throw new Error();
    const data = JSON.parse(atob(token.replaceAll('-', '+').replaceAll('_', '/')));
    if (!Array.isArray(data) || data.length !== 7) throw new Error();
    const [version, key, drawIn, controls, freeHandles, colorCount, shift] = data;
    const knownSpace = value => typeof value === 'string' && Object.hasOwn(spaces, value);
    const triple = (point, min, max) => Array.isArray(point) && point.length === 3 &&
      point.every(v => Number.isFinite(v) && v >= min && v <= max);
    const midpoint = 0.5 ** (2 ** (-shift / 100));
    if (version !== 1 || !knownSpace(key) || !knownSpace(drawIn) ||
      !Array.isArray(controls) || controls.length !== 4 || !controls.every(rgb => triple(rgb, 0, 1)) ||
      !Array.isArray(freeHandles) || freeHandles.length !== 4 ||
      !freeHandles.every((h, i) => h === null || ((i === 1 || i === 2) &&
        knownSpace(h?.space) && triple(h.position, -1e6, 1e6))) ||
      !Number.isInteger(colorCount) || colorCount < 2 || colorCount > 12 ||
      !Number.isFinite(shift) || midpoint < .05 - 1e-10 || midpoint > .95 + 1e-10) throw new Error();
    return { key, drawIn, controls, freeHandles, colorCount, shift };
  } catch {
    throw new Error('This palette link could not be read. Showing the starting palette.');
  }
}

export function bindPaletteExports(bar, paletteCopy, getColors, getLink, notify, getImageScene) {
  const copyFormats = bar.querySelector('.palette-copy-formats').cloneNode(true);
  copyFormats.classList.add('export-menu');
  paletteCopy.append(copyFormats);
  const shareMenu = bar.querySelector('details');
  const more = shareMenu.querySelector('.share-more');
  const menus = [shareMenu, paletteCopy];
  shareMenu.addEventListener('toggle', () => {
    if (!shareMenu.open) more.open = false;
  });
  const preview = bindImagePreview(document.querySelector('#palette-image-preview'), getColors, getImageScene, notify);
  function closeMenus(restoreFocus = false) {
    for (const menu of menus) {
      if (!menu.open) continue;
      menu.open = false;
      if (menu === shareMenu) more.open = false;
      if (restoreFocus) menu.querySelector('summary').focus();
    }
  }
  document.addEventListener('pointerdown', event => {
    if (!bar.contains(event.target) && !paletteCopy.contains(event.target)) closeMenus();
  });
  for (const root of [bar, paletteCopy]) {
    root.addEventListener('focusout', event => {
      if (!root.contains(event.relatedTarget)) closeMenus();
    });
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeMenus(true);
    });
    root.addEventListener('click', exportPalette);
  }
  async function copy(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      notify(label + ' copied.');
    } catch {
      window.prompt('Copy ' + label.toLowerCase(), text);
    }
  }
  async function shareLink(url) {
    const data = { url };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
    return copy(url, 'Editable link');
  }
  async function exportPalette(event) {
    const action = event.target.closest('[data-export]')?.dataset.export;
    if (!action) return;
    closeMenus(true);
    if (action === 'share-link') return shareLink(getLink());
    if (action === 'link') return copy(getLink(), 'Editable link');
    if (action === 'css' || action === 'json') return copy(paletteText(getColors(), action), action.toUpperCase() + ' palette');
    if (action === 'image') return preview.open();
    if (action === 'png') return preview.download();
  }
}

function downloadImage(file, notify) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  notify('Palette PNG downloaded.');
}

async function shareImage(file, notify) {
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return true;
    }
  } catch (error) {
    if (error.name === 'AbortError') return false;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })]);
    notify('Palette image copied.');
  } catch {
    downloadImage(file, notify);
  }
  return true;
}

function bindImagePreview(dialog, getColors, getImageScene, notify) {
  const input = dialog.querySelector('input');
  const image = dialog.querySelector('img');
  const status = dialog.querySelector('[role="status"]');
  const share = dialog.querySelector('button[type="submit"]');
  let lastPalette, suggestedName, scene, colors, imageUrl, readyFile, renderTimer;

  function currentName() {
    return input.value.trim() || suggestedName;
  }

  function syncName(colors) {
    const palette = colors.join(',');
    if (lastPalette === palette) return;
    lastPalette = palette;
    suggestedName = generatePaletteName(colors);
    input.value = suggestedName;
  }

  function clearPreview() {
    clearTimeout(renderTimer);
    readyFile = null;
    share.disabled = true;
    image.removeAttribute('src');
    input.hidden = true;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
  }

  function showError(message) {
    status.textContent = message;
    status.hidden = false;
  }

  async function renderPreview() {
    status.hidden = true;
    const name = currentName();
    let url;
    try {
      const { file, title } = renderPaletteImage(colors, scene, name);
      url = URL.createObjectURL(file);
      const previousUrl = imageUrl;
      imageUrl = url;
      image.src = url;
      image.alt = name + ' palette image preview';
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      await image.decode();
      if (!dialog.open || imageUrl !== url || currentName() !== name) return;
      input.style.setProperty('--title-left', title.x / image.naturalWidth * 100 + '%');
      input.style.setProperty('--title-top', title.y / image.naturalHeight * 100 + '%');
      input.style.setProperty('--title-width', title.width / image.naturalWidth * 100 + '%');
      input.style.setProperty('--title-height', title.height / image.naturalHeight * 100 + '%');
      input.style.setProperty('--title-font-size', title.fontSize / image.naturalWidth * 100 + 'cqw');
      input.hidden = false;
      readyFile = file;
      share.disabled = false;
    } catch {
      if (dialog.open && (!url || imageUrl === url)) showError('Could not render the palette image. Please try again.');
    }
  }

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      input.blur();
      share.focus();
    }
  });
  input.addEventListener('input', () => {
    readyFile = null;
    share.disabled = true;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderPreview, 160);
  });
  dialog.querySelector('.palette-image-preview-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (!dialog.open) clearPreview();
  });
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const file = readyFile;
    if (!file || share.disabled) return;
    share.disabled = true;
    status.hidden = true;
    try {
      if (await shareImage(file, notify) && readyFile === file) dialog.close();
    } catch {
      if (readyFile === file) showError('Could not share the palette image. Please try again.');
    } finally {
      if (dialog.open && readyFile === file) share.disabled = false;
    }
  });

  return {
    open() {
      clearPreview();
      colors = getColors();
      scene = getImageScene();
      syncName(colors);
      dialog.showModal();
      renderPreview();
    },
    download() {
      const colors = getColors();
      syncName(colors);
      try {
        downloadImage(createPaletteImage(colors, getImageScene(), currentName()), notify);
      } catch {
        notify('Could not download the palette image. Please try again.');
      }
    },
  };
}
