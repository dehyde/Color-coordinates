// Serve the repository over HTTP and run with Playwright available to Node:
// node tests/story-wheel.chromium.cjs http://127.0.0.1:8000
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');

const origin = process.argv[2] ?? 'http://127.0.0.1:8000';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function withStory(check) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(new URL('/playground.html?view=story', origin).href);
    const story = page.locator('#essay-scroll[data-caption-layout]');
    const top = () => story.evaluate(el => el.scrollTop);
    const wheel = async (delta, count) => {
      for (let step = 0; step < count; step++) {
        await page.mouse.wheel(0, delta);
        await delay(16);
      }
      // Native wheel input can be applied after the last event was dispatched.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    await check(page, top, wheel);
  } finally {
    await browser.close();
  }
}

test('wheel momentum continues when a caption moves under a stationary pointer', async t => {
  await withStory(async (page, top, wheel) => {
    const point = { x: 158, y: 441 };
    const hit = () => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, point);
    await page.mouse.move(point.x, point.y);
    assert.notEqual(await hit(), 'H2');
    for (let step = 0; step < 14 && await hit() !== 'H2'; step++) await wheel(470, 1);
    assert.equal(await hit(), 'H2', 'the animated heading should enter the wheel target');
    const before = await top();
    await wheel(.35, 24);
    const after = await top();
    t.diagnostic('Heading scrollTop: ' + before + ' → ' + after);
    assert.ok(after >= before + 7, '24 × 0.35px should advance about 8px, got ' + (after - before));
  });
});

test('the wordmark and palette outside the story scroll chain receive wheel input', async () => {
  await withStory(async (page, top, wheel) => {
    await page.locator('.brand').hover();
    await wheel(120, 4);
    assert.equal(await top(), 480, 'wheel over the brand should scroll the story');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(new URL('/playground.html?view=story&test=pair#pair', origin).href);
    const swatch = page.locator('#swatches .swatch').first();
    await swatch.hover();
    const before = await top();
    await wheel(120, 1);
    assert.equal(await top(), before + 120, 'wheel over a palette swatch should scroll the story');
  });
});

test('the story cylinder reuses a viewport-sized contour as zoom changes', async () => {
  await withStory(async page => {
    const contours = await page.evaluate(async () => {
      const { drawPlot } = await import('/plot.mjs');
      const { spaces } = await import('/model.mjs?v=no-hue-badge');
      const canvas = document.createElement('canvas');
      const scene = {
        showSilhouette: true, cloudMode: 'off', selected: null, path: [], samples: [],
        controls: Array(4).fill([.5, .5, .5]),
      };
      const outlines = new Map();
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
        // The contour is the only full-resolution layer with a sampling border.
        if (source.width > canvas.width && source.height > canvas.height) {
          const sizes = outlines.get(source) ?? [];
          sizes.push([source.width, source.height]);
          outlines.set(source, sizes);
        }
        return draw.call(this, source, ...args);
      };
      try {
        for (const volume of [0, .25, .5, .75, 1, .5, 0]) {
          scene.presentation = { volume, labelOpacity: 0, pair: 0, handles: 0 };
          const camera = { yaw: -1.2 + 1.99 * volume, pitch: Math.PI/2 - .89 * volume, zoom: 1 - .36 * volume };
          drawPlot(canvas, spaces.hsl, camera, scene, false, null, { width: 640, height: 480, dpi: 2 });
        }
      } finally {
        CanvasRenderingContext2D.prototype.drawImage = draw;
      }
      return [...outlines.values()];
    });
    assert.equal(contours.length, 1);
    assert.deepEqual(contours[0], Array(7).fill([1282, 962]));
  });
});

test('fast wheel arrival keeps the marker in place while the cursor catches up', async () => {
  await withStory(async (page, top, wheel) => {
    const end = await page.locator('#lightness').evaluate(el => {
      const ctx = document.querySelector('#plot').getContext('2d');
      const arc = ctx.arc.bind(ctx);
      ctx.arc = (x, y, radius, ...args) => {
        if (radius === 8.5) window.marker = [x, y];
        arc(x, y, radius, ...args);
      };
      el.parentElement.scrollTop = document.querySelector('#saturation').offsetTop;
      return el.offsetTop;
    });
    await page.mouse.move(320, 650);
    await wheel(end - 2 - await top(), 1);
    assert.equal(await top(), end - 2);
    const before = await page.evaluate(() => window.marker);
    await page.evaluate(() => { window.marker = null; });
    await wheel(4, 1);
    assert.equal(await top(), end + 2);
    const after = await page.evaluate(() => window.marker);
    assert.ok(before && after);
    assert.deepEqual(before, after);
  });
});
