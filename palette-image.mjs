import { cameraTransform } from './camera.mjs?v=curve-routes';
import { controlPosition, positionOf } from './model.mjs?v=no-hue-badge';
import { drawPlot } from './plot.mjs?v=portrait-volume';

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

function drawHero(ctx, { space, camera, ...scene }) {
  // Draw at app-like logical dimensions, with a fixed PNG pixel density.
  const viewport = { width: 432, height: 456, dpi: 2.5 };
  const plot = document.createElement('canvas');
  const { project } = cameraTransform({ ...camera, zoom: 1 }, 0, 0, 1);
  const points = [
    ...space.frame.flat(),
    ...scene.controls.map((rgb, index) => controlPosition(space, rgb, scene.freeHandles[index])),
    ...scene.path.map(sample => space === scene.drawingSpace ? sample.position : positionOf(space, sample.rgb)),
  ].map(project);
  // Keep the current viewing angle and zoom, reducing the zoom only when the
  // volume or a free handle would exceed the poster's margins.
  const plotScale = Math.min(viewport.width / 3.65, viewport.height / 3.35);
  const xExtent = Math.max(1, ...points.map(([x]) => Math.abs(x)));
  const yExtent = Math.max(1, ...points.map(([, y]) => Math.abs(y)));
  const zoom = Math.min(camera.zoom,
    (viewport.width / 2 - 40) / (plotScale * xExtent),
    (viewport.height / 2 - 40) / (plotScale * yExtent));
  drawPlot(plot, space, { ...camera, zoom }, {
    ...scene,
    cloudMode: 'grid',
    showSilhouette: true,
    clipCloud: true,
    contourOpacity: .38,
    displayScale: 1.35,
    transitionNarrow: false,
    selected: null,
    reducedMotion: true,
  }, false, null, viewport);
  // Fade only the shadow near the raster edges so it blends into the card.
  const layer = plot.getContext('2d');
  layer.save();
  layer.resetTransform();
  const edge = layer.createLinearGradient(0, 0, 0, plot.height);
  edge.addColorStop(0, '#0000');
  edge.addColorStop(.08, '#000');
  edge.addColorStop(.92, '#000');
  edge.addColorStop(1, '#0000');
  layer.globalCompositeOperation = 'destination-in';
  layer.fillStyle = edge;
  layer.fillRect(0, 0, plot.width, plot.height);
  layer.restore();
  ctx.drawImage(plot, 0, 40);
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
    const y = twoRows ? 1280 + row * 200 : 1320;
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

export function createPaletteImage(colors, scene, name) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  paintBackground(ctx);
  drawHero(ctx, scene);
  ctx.textBaseline = 'middle';
  ctx.font = '600 30px "Nunito Sans", sans-serif';
  ctx.fillStyle = '#c9c6ca';
  ctx.fillText('color coordinates.XYZ', 76, 84);

  ctx.textAlign = 'center';
  ctx.font = '400 62px "Averia Serif Libre", Georgia, serif';
  ctx.fillStyle = '#f6f3f4';
  ctx.fillText(name, width / 2, 1202, width - 152);
  drawSwatches(ctx, colors);

  // Encode synchronously so share and clipboard calls retain the click's
  // user activation, including on browsers with stricter clipboard gestures.
  const data = atob(canvas.toDataURL('image/png').split(',')[1]);
  const bytes = Uint8Array.from(data, byte => byte.charCodeAt(0));
  return new File([bytes], 'color-coordinates-palette.png', { type: 'image/png' });
}
