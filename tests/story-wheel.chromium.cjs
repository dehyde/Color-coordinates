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
