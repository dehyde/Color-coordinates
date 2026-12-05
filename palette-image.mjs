import { cameraTransform } from './camera.mjs?v=curve-routes';
import { hex } from './model.mjs?v=no-hue-badge';

const width = 1080;
const height = 1920;

let grain;
function paintBackground(ctx) {
  ctx.fillStyle = '#171719';
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(540, 575, 30, 540, 575, 780);
  light.addColorStop(0, '#303036');
  light.addColorStop(1, '#171719');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, 1184);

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

function drawCurve(ctx, curve, project, camera) {
  const transform = cameraTransform({ ...camera, zoom: 1 }, 0, 0, 1);
  const points = curve.map(sample => transform.project(project(sample)));
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  // Fit the current projection to the portrait area. A minimum span keeps
  // nearly coincident colors from being magnified into a full-size curve.
  const scale = Math.min(796 / Math.max(right - left, .28), 840 / Math.max(bottom - top, .28));
  const screen = points.map(([x, y]) => [
    540 + (x - (left + right) / 2) * scale,
    618 + (y - (top + bottom) / 2) * scale,
  ]);

  ctx.beginPath();
  for (let y = 120; y <= 1128; y += 42) {
    for (let x = 78; x <= 1002; x += 42) {
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
    }
  }
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#ffffff28';
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...screen[0]);
  for (const point of screen.slice(1)) ctx.lineTo(...point);
  ctx.lineWidth = 36;
  ctx.strokeStyle = '#0d0d0fb8';
  ctx.stroke();

  const colors = curve.map(sample => hex(sample.rgb));
  ctx.beginPath();
  ctx.fillStyle = colors[0];
  ctx.arc(...screen[0], 13, 0, 2 * Math.PI);
  ctx.fill();
  ctx.lineWidth = 26;
  for (let i = 1; i < screen.length; i++) {
    const from = screen[i - 1], to = screen[i];
    if (from[0] === to[0] && from[1] === to[1]) continue;
    const gradient = ctx.createLinearGradient(...from, ...to);
    gradient.addColorStop(0, colors[i - 1]);
    gradient.addColorStop(1, colors[i]);
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  }
}

function drawSwatches(ctx, colors) {
  const twoRows = colors.length > 6;
  const columns = twoRows ? Math.ceil(colors.length / 2) : colors.length;
  const gap = 16;
  const swatchWidth = (width - 152 - gap * (columns - 1)) / columns;
  const swatchHeight = twoRows ? 114 : 190;
  ctx.font = '29px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const [i, color] of colors.entries()) {
    const row = Math.floor(i / columns);
    const count = Math.min(columns, colors.length - row * columns);
    const rowWidth = count * swatchWidth + (count - 1) * gap;
    const x = (width - rowWidth) / 2 + (i % columns) * (swatchWidth + gap);
    const y = twoRows ? 1220 + row * 200 : 1290;
    ctx.beginPath();
    ctx.roundRect(x, y, swatchWidth, swatchHeight, 20);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff30';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#eeedef';
    ctx.fillText(color, x + swatchWidth / 2, y + swatchHeight + 30);
  }
}

export function createPaletteImage(colors, { curve, project, camera }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  paintBackground(ctx);
  drawCurve(ctx, curve, project, camera);
  drawSwatches(ctx, colors);
  ctx.font = '730 36px "Nunito Sans", sans-serif';
  ctx.fillStyle = '#dbd9dc';
  ctx.fillText('color coordinates.XYZ', width / 2, 1740);

  // Encode synchronously so share and clipboard calls retain the click's
  // user activation, including on browsers with stricter clipboard gestures.
  const data = atob(canvas.toDataURL('image/png').split(',')[1]);
  const bytes = Uint8Array.from(data, byte => byte.charCodeAt(0));
  return new File([bytes], 'color-coordinates-palette.png', { type: 'image/png' });
}
