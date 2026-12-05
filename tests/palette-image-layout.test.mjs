import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { defaultShareLabel, fitSharePlot, fitShareTitle, shareSwatchLayout } from '../palette-image.mjs';

test('all supported palettes fit readable, balanced rows above the site address', () => {
  for (let count = 2; count <= 12; count++) {
    const { slots, swatchWidth, swatchHeight, hexSize } = shareSwatchLayout(count);
    assert.equal(slots.length, count);
    assert.ok(hexSize >= 28);
    assert.ok(swatchHeight >= 85);
    assert.ok(swatchWidth >= hexSize * .62 * 7 + 10);
    const rows = Map.groupBy(slots, ({ y }) => y);
    const columns = Array.from(rows.values(), row => row.length);
    assert.deepEqual(columns, count > 6 ? [Math.ceil(count / 2), Math.floor(count / 2)] : [count]);
    let previousBottom = 1200;
    for (const [y, row] of rows) {
      assert.ok(y > previousBottom, 'Leave room for the plot and previous labels');
      assert.ok(row[0].x >= 88 - 1e-6);
      assert.ok(Math.abs(row[0].x - (1080 - row.at(-1).x - swatchWidth)) < 1e-6);
      for (let i = 1; i < row.length; i++) {
        assert.ok(row[i].x >= row[i - 1].x + swatchWidth + 16 - 1e-6);
      }
      previousBottom = y + swatchHeight + 27 + hexSize / 2;
      assert.ok(previousBottom <= 1640);
    }
  }
});

test('long titles keep their words and fit within a two-line title area', () => {
  const measure = text => Array.from(text).length * 59;
  assert.deepEqual(fitShareTitle('Warm Ruby Roll', measure, 98, 40).lines, ['Warm Ruby Roll']);
  const words = 'An especially long title for a vivid red palette';
  const wrapped = fitShareTitle(words, measure, 98, 40);
  assert.equal(wrapped.lines.length, 2);
  assert.equal(wrapped.lines.join(' '), words);
  assert.ok(wrapped.size >= 40);
  for (const line of wrapped.lines) assert.ok(measure(line) * wrapped.size / 98 <= wrapped.maxWidth);

  const token = 'W'.repeat(48);
  const unbroken = fitShareTitle(token, measure, 98, 40);
  assert.equal(unbroken.lines.length, 2);
  assert.equal(unbroken.lines.join(''), token);
  assert.ok(unbroken.size >= 40);
  assert.ok(unbroken.maxWidth <= 904);
});

test('the image label is fixed and only the palette name is editable in the preview', async () => {
  const markup = await readFile(new URL('../playground.html', import.meta.url), 'utf8');
  const preview = markup.match(/<dialog id="palette-image-preview"[\s\S]*?<\/dialog>/)?.[0];
  assert.equal(defaultShareLabel, 'My new color combo');
  assert.ok(!markup.includes('id="palette-image-label"'));
  assert.deepEqual(preview?.match(/<input[^>]*>/g), [
    '<input id="palette-image-name" aria-label="Palette name" title="Edit palette name" type="text" maxlength="48" autocomplete="off" hidden>',
  ]);
});

test('fitting wide and tall plot ink preserves its aspect ratio and clear margins', () => {
  for (const [width, height] of [[1180, 990], [800, 1400], [650, 600]]) {
    const fitted = fitSharePlot(width, height, 370, 1220);
    assert.ok(fitted.x >= 88 && fitted.x + fitted.width <= 992);
    assert.ok(fitted.y >= 370 && fitted.y + fitted.height <= 1220);
    assert.ok(Math.abs(fitted.width / fitted.height - width / height) < 1e-10);
    assert.ok(fitted.width <= width && fitted.height <= height);
    assert.equal(fitted.x + fitted.width / 2, 540);
  }
});
