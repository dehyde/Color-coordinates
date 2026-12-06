import { createPaletteImage } from './palette-image.mjs?v=inline-share-title';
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

const waitForNotice = () => new Promise(resolve => setTimeout(resolve, 900));

export function bindPaletteExports(bar, paletteCopy, getColors, getLink, notify, getImageScene) {
  const desktop = matchMedia('(pointer: fine) and (hover: hover)');
  const formatDialog = document.querySelector('#palette-format-dialog');
  const openFormats = bindShareDialog(formatDialog);
  const formatForm = formatDialog.querySelector('form');
  const formatCopy = formatForm.querySelector('button[type="submit"]');
  let formatSession = 0;
  const linkDialog = document.querySelector('#palette-link-dialog');
  const openLink = bindShareDialog(linkDialog);
  const linkInput = linkDialog.querySelector('input');
  const linkCopy = linkDialog.querySelector('button[type="submit"]');
  let copiedTimer;
  const otherDialog = document.querySelector('#palette-other-dialog');
  const openOther = bindShareDialog(otherDialog);
  const copyFormats = otherDialog.querySelector('.palette-copy-formats').cloneNode(true);
  copyFormats.classList.add('export-menu');
  paletteCopy.append(copyFormats);
  const menus = [bar.querySelector('details'), paletteCopy];
  otherDialog.addEventListener('click', exportPalette);
  const imageExport = bindImageNameDialog(document.querySelector('#palette-image-name-dialog'), getColors, getImageScene, notify, desktop);
  function closeMenus(restoreFocus = false) {
    for (const menu of menus) {
      if (!menu.open) continue;
      menu.open = false;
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
      return true;
    } catch {
      window.prompt('Copy ' + label.toLowerCase(), text);
      return false;
    }
  }
  formatForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (formatCopy.disabled) return;
    formatCopy.disabled = true;
    const session = formatSession;
    const format = new FormData(formatForm).get('format');
    if (await copy(paletteText(getColors(), format), format.toUpperCase() + ' palette')) await waitForNotice();
    if (formatSession === session && formatDialog.open) formatDialog.close();
  });
  linkDialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!await copy(linkInput.value, 'Editable link') || !linkDialog.open) return;
    clearTimeout(copiedTimer);
    linkCopy.textContent = 'Copied';
    copiedTimer = setTimeout(() => { linkCopy.textContent = 'Copy'; }, 1500);
  });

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
    if (otherDialog.open) otherDialog.close();
    closeMenus(true);
    if (action === 'other') {
      if (!desktop.matches) return openOther();
      formatSession++;
      formatForm.reset();
      formatCopy.disabled = false;
      return openFormats();
    }
    if (action === 'share-link') {
      if (!desktop.matches) return shareLink(getLink());
      clearTimeout(copiedTimer);
      linkCopy.textContent = 'Copy';
      linkInput.value = getLink();
      openLink();
      linkInput.focus();
      linkInput.select();
      linkInput.scrollLeft = 0;
      return;
    }
    if (action === 'link') return copy(getLink(), 'Editable link');
    if (action === 'css' || action === 'json') return copy(paletteText(getColors(), action), action.toUpperCase() + ' palette');
    if (action === 'image') return imageExport.open();
    if (action === 'png') return imageExport.download();
  }
}

function downloadImage(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function copyAndDownloadImage(file, notify) {
  const copied = (async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })]);
      return true;
    } catch {
      return false;
    }
  })();
  downloadImage(file);
  notify(await copied ? 'Palette image copied and downloaded.' : 'Palette image downloaded. Could not copy it to the clipboard.');
  return true;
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
    downloadImage(file);
    notify('Palette PNG downloaded.');
  }
  return true;
}

function bindShareDialog(dialog) {
  const viewport = window.visualViewport;

  function fitViewport() {
    if (!dialog.open || !viewport) return;
    dialog.style.setProperty('--visible-top', viewport.offsetTop + 'px');
    dialog.style.setProperty('--visible-height', viewport.height + 'px');
  }

  viewport?.addEventListener('resize', fitViewport);
  viewport?.addEventListener('scroll', fitViewport);
  dialog.querySelector('.share-dialog-close').addEventListener('click', () => dialog.close());

  return () => {
    dialog.showModal();
    fitViewport();
  };
}

function bindImageNameDialog(dialog, getColors, getImageScene, notify, desktop) {
  const input = dialog.querySelector('input');
  const edit = dialog.querySelector('.palette-image-name-edit');
  const name = dialog.querySelector('#palette-image-current-name');
  const swatches = dialog.querySelector('.palette-image-name-swatches');
  const status = dialog.querySelector('[role="status"]');
  const share = dialog.querySelector('button[type="submit"]');
  const openDialog = bindShareDialog(dialog);
  let lastPalette, suggestedName, savedName, submission;

  function syncName(colors) {
    const palette = colors.join(',');
    if (lastPalette === palette) return;
    lastPalette = palette;
    suggestedName = generatePaletteName(colors);
    savedName = undefined;
  }

  function showName(value) {
    name.textContent = value;
    edit.title = value;
    input.hidden = true;
    edit.hidden = false;
  }

  function commitName() {
    if (!input.hidden) showName(input.value.trim() || suggestedName);
  }

  edit.addEventListener('click', () => {
    input.value = name.textContent;
    input.hidden = false;
    edit.hidden = true;
    input.focus();
    input.select();
  });
  input.addEventListener('blur', commitName);
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    commitName();
    edit.focus();
  });

  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (share.disabled) return;
    const request = submission = {};
    share.disabled = true;
    status.textContent = '';
    try {
      const colors = getColors();
      syncName(colors);
      commitName();
      savedName = name.textContent;
      const file = createPaletteImage(colors, getImageScene(), savedName);
      const sendImage = desktop.matches ? copyAndDownloadImage : shareImage;
      let announced = false;
      const sent = await sendImage(file, message => {
        notify(message);
        announced = true;
      });
      if (announced && dialog.open && submission === request) await waitForNotice();
      if (sent && dialog.open && submission === request) dialog.close();
    } catch {
      if (submission === request) status.textContent = 'Could not share the palette image. Please try again.';
    } finally {
      if (submission === request) share.disabled = false;
    }
  });

  return {
    open() {
      const colors = getColors();
      syncName(colors);
      showName(savedName ?? suggestedName);
      swatches.replaceChildren(...colors.map(color => {
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = color;
        return swatch;
      }));
      swatches.setAttribute('aria-label', 'Palette colors: ' + colors.join(', '));
      submission = null;
      share.disabled = false;
      status.textContent = '';
      openDialog();
    },
    download() {
      const colors = getColors();
      syncName(colors);
      try {
        downloadImage(createPaletteImage(colors, getImageScene(), savedName ?? suggestedName));
        notify('Palette PNG downloaded.');
      } catch {
        notify('Could not download the palette image. Please try again.');
      }
    },
  };
}
