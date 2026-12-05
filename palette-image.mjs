import { cameraTransform } from './camera.mjs?v=curve-routes';
import { controlPosition, positionOf } from './model.mjs?v=no-hue-badge';
import { axisFocusStrength, channelDragGridEmphasis, contourOpacity, drawPlot } from './plot.mjs?v=export-grid';
import { rgbPngParts } from './png-rgb.mjs';

const width = 1080;
const height = 1920;
const cardInset = 40;
const margin = cardInset + 48;
const contentWidth = width - 2 * margin;
const bottomSafe = height - 120;

let grain;
function paintBackground(ctx) {
  ctx.fillStyle = '#1c1c1c';
  ctx.fillRect(0, 0, width, height);

  if (!grain) {
    grain = document.createElement('canvas');
    grain.width = grain.height = 192;
    const tile = grain.getContext('2d');
    const pixels = tile.createImageData(grain.width, grain.height);
    let seed = 57;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const value = seed >>> 24;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value < 128 ? 0 : 255;
      pixels.data[i + 3] = value % 8;
    }
    tile.putImageData(pixels, 0, 0);
  }
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, width, height);
}

function plotInkBounds(plot) {
  const { width, height } = plot;
  const { data } = plot.getContext('2d').getImageData(0, 0, width, height);
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

export function fitSharePlot(inkWidth, inkHeight, top, bottom) {
  const edgeMargin = margin + 1; // Keep a pixel of clearance for resampling.
  const scale = Math.min(1, (width - 2 * edgeMargin) / inkWidth, (bottom - top) / inkHeight);
  const w = inkWidth * scale, h = inkHeight * scale;
  return { x: (width - w) / 2, y: (top + bottom - h) / 2, width: w, height: h };
}

function drawHero(ctx, { space, camera, ...scene }, top, bottom) {
  // Leave room around the geometry for the axis labels and their outlines.
  const viewport = { width: 480, height: 520, dpi: 2.5 };
  const plot = document.createElement('canvas');
  const backdrop = document.createElement('canvas');
  const { project } = cameraTransform({ ...camera, zoom: 1 }, 0, 0, 1);
  const points = [
    ...space.frame.flat(),
    ...scene.controls.map((rgb, index) => controlPosition(space, rgb, scene.freeHandles[index])),
    ...scene.path.map(sample => space === scene.drawingSpace ? sample.position : positionOf(space, sample.rgb)),
  ].map(project);
  // Leave room for label placement before fitting the rendered ink.
  const plotScale = Math.min(viewport.width / 3.65, viewport.height / 3.35);
  const xExtent = Math.max(1, ...points.map(([x]) => Math.abs(x)));
  const yExtent = Math.max(1, ...points.map(([, y]) => Math.abs(y)));
  const zoom = Math.min(camera.zoom * 1.2 * width / (viewport.dpi * viewport.width),
    (viewport.width / 2 - 62) / (plotScale * xExtent),
    (viewport.height / 2 - 64) / (plotScale * yExtent));
  drawPlot(plot, space, { ...camera, zoom }, {
    ...scene,
    cloudMode: 'grid',
    showSilhouette: true,
    silhouetteBackdrop: backdrop,
    contourOpacity: contourOpacity * 5,
    contourWidth: 1.15,
    clipCloud: true,
    gridEmphasis: channelDragGridEmphasis / 2,
    hueOpacity: .8,
    // Sample the live axis fade partway through its transition so labels stay visible.
    axisEmphasis: .5,
    axisFadeStrength: axisFocusStrength(space),
    transitionNarrow: false,
    selected: null,
    reducedMotion: true,
  }, false, null, viewport);
  // Fit the crisp artwork independently of the soft silhouette backdrop.
  const ink = plotInkBounds(plot);
  if (ink.width <= 0 || ink.height <= 0) return;
  const fitted = fitSharePlot(ink.width, ink.height, top, bottom);
  const scale = fitted.width / ink.width;
  // Only the blur is tapered at the raster edges, where the canvas cuts off its spread.
  const shadow = backdrop.getContext('2d');
  shadow.resetTransform();
  shadow.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [[backdrop.width, 0], [0, backdrop.height]]) {
    const fade = shadow.createLinearGradient(0, 0, x, y);
    fade.addColorStop(0, '#0000');
    fade.addColorStop(.1, '#000');
    fade.addColorStop(.9, '#000');
    fade.addColorStop(1, '#0000');
    shadow.fillStyle = fade;
    shadow.fillRect(0, 0, backdrop.width, backdrop.height);
  }
  ctx.drawImage(backdrop, fitted.x - ink.left * scale, fitted.y - ink.top * scale,
    backdrop.width * scale, backdrop.height * scale);
  ctx.drawImage(plot, ink.left, ink.top, ink.width, ink.height,
    fitted.x, fitted.y, fitted.width, fitted.height);
}

export function shareSwatchLayout(count) {
  const gap = 16;
  const rowGap = 19;
  const labelBand = 49;
  const maxColumns = Math.floor((contentWidth + gap) / (136 + gap));
  const rows = Math.ceil(count / maxColumns);
  const columns = Math.ceil(count / rows);
  const start = rows === 1 ? 1264 : 1204;
  const available = bottomSafe - 160 - start;
  const swatchWidth = (contentWidth - gap * (columns - 1)) / columns;
  const rowHeight = Math.floor((available - rowGap * (rows - 1)) / rows);
  const swatchHeight = Math.min(rows === 1 ? 185 : 133, rowHeight - labelBand);
  const gridHeight = rows * (swatchHeight + labelBand) + (rows - 1) * rowGap;
  const top = start + Math.floor((available - gridHeight) / 2);
  const slots = Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    const rowWidth = inRow * swatchWidth + (inRow - 1) * gap;
    return {
      x: (width - rowWidth) / 2 + (index % columns) * (swatchWidth + gap),
      y: top + row * (swatchHeight + labelBand + rowGap),
    };
  });
  return { slots, swatchWidth, swatchHeight, hexSize: 29 };
}

export function fitShareTitle(name, measure, fullSize, minSize) {
  const maxWidth = contentWidth - 16;
  if (measure(name) <= maxWidth) return { lines: [name], size: fullSize, maxWidth };

  function balance(parts, separator) {
    let best;
    for (let i = 1; i < parts.length; i++) {
      const lines = [parts.slice(0, i).join(separator), parts.slice(i).join(separator)];
      const span = Math.max(...lines.map(measure));
      if (!best || span < best.span) best = { lines, span };
    }
    return best;
  }

  // Prefer a natural line break. Only split a long word if fitting it in one
  // piece would shrink the title below a comfortable reading size.
  const words = balance(name.split(/\s+/), ' ');
  const split = words && words.span <= maxWidth * fullSize / minSize
    ? words
    : balance(Array.from(name), '');
  if (!split) return { lines: [name], size: minSize, maxWidth };
  const size = Math.min(fullSize, Math.floor(maxWidth * fullSize / split.span));
  return { lines: split.lines, size: Math.max(minSize, size), maxWidth };
}

function drawSwatches(ctx, colors, { slots, swatchWidth, swatchHeight, hexSize }) {
  ctx.font = hexSize + 'px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const [i, color] of colors.entries()) {
    const { x, y } = slots[i];
    ctx.beginPath();
    ctx.roundRect(x, y, swatchWidth, swatchHeight, 20);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff30';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#eeedef';
    ctx.fillText(color, x + swatchWidth / 2, y + swatchHeight + 27);
  }
}

function measureTextBlock(ctx, text, family, weight, fullSize, minSize) {
  const font = size => `${weight} ${size}px ${family}`;
  ctx.font = font(fullSize);
  const { lines, size, maxWidth } = fitShareTitle(text, line => ctx.measureText(line).width, fullSize, minSize);
  ctx.font = font(size);
  let height = 0;
  const positioned = lines.map((line, i) => {
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(line);
    const baseline = height + actualBoundingBoxAscent;
    height = baseline + actualBoundingBoxDescent + (i < lines.length - 1 ? 8 : 0);
    return { line, baseline };
  });
  return { font: font(size), positioned, height, maxWidth, size };
}

function drawNameBlock(ctx, name, label) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const caption = measureTextBlock(ctx, label, '"Nunito Sans", sans-serif', 600, 32, 24);
  const title = measureTextBlock(ctx, name, '"Averia Serif Libre", Georgia, serif', 400, 98, 40);
  const labelTop = 106;
  const titleTop = labelTop + caption.height + 18;
  for (const [block, top, color] of [[caption, labelTop, '#c9c6ca'], [title, titleTop, '#f6f3f4']]) {
    ctx.font = block.font;
    ctx.fillStyle = color;
    for (const { line, baseline } of block.positioned) {
      ctx.fillText(line, margin, top + baseline, block.maxWidth);
    }
  }
  return { x: margin, y: titleTop, width: title.maxWidth, height: title.height, fontSize: title.size };
}

export const defaultShareLabel = 'My new color combo';

export function createPaletteImage(colors, scene, name) {
  return renderPaletteImage(colors, scene, name).file;
}

export function renderPaletteImage(colors, scene, name) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#2a2a2c';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardInset, cardInset, width - cardInset * 2, height - cardInset * 2, 56);
  ctx.clip();
  paintBackground(ctx);

  const title = drawNameBlock(ctx, name, defaultShareLabel);
  const swatches = shareSwatchLayout(colors.length);
  drawHero(ctx, scene, title.y + title.height + 36, swatches.slots[0].y - 38);
  drawSwatches(ctx, colors, swatches);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = '600 30px "Nunito Sans", sans-serif';
  ctx.fillStyle = '#c9c6ca';
  ctx.fillText('color coordinates.XYZ', width - margin, bottomSafe - 88);
  ctx.restore();

  // Encode synchronously so share and clipboard calls retain the click's
  // user activation, including on browsers with stricter clipboard gestures.
  const parts = rgbPngParts(ctx.getImageData(0, 0, width, height));
  return { file: new File(parts, 'color-coordinates-palette.png', { type: 'image/png' }), title };
}
