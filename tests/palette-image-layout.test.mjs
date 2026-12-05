import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { defaultShareLabel, fitSharePlot, fitShareTitle, shareSwatchLayout } from '../palette-image.mjs';

test('all supported palettes fit readable rows above single and wrapped name blocks', () => {
  for (const nameTop of [1570, 1690]) {
    for (let count = 2; count <= 12; count++) {
      const { slots, swatchWidth, swatchHeight, hexSize } = shareSwatchLayout(count, nameTop);
      assert.equal(slots.length, count);
      assert.ok(hexSize >= 28);
      assert.ok(swatchHeight >= 85);
      assert.ok(swatchWidth >= hexSize * .62 * 7 + 12);
      const rows = Map.groupBy(slots, ({ y }) => y);
      assert.equal(rows.size, count > 6 ? 2 : 1);
      let previousBottom = 1250;
      for (const [y, row] of rows) {
        assert.ok(y > previousBottom, 'Leave room for the plot and previous labels');
        assert.ok(row[0].x >= 76 - 1e-6);
        assert.ok(Math.abs(row[0].x - (1080 - row.at(-1).x - swatchWidth)) < 1e-6);
        for (let i = 1; i < row.length; i++) {
          assert.ok(row[i].x >= row[i - 1].x + swatchWidth + 16 - 1e-6);
        }
        previousBottom = y + swatchHeight + 27 + hexSize / 2;
        assert.ok(previousBottom <= nameTop - 30);
      }
    }
  }
});

test('long titles keep their words and fit within a two-line title area', () => {
  const measure = text => Array.from(text).length * 36;
  assert.deepEqual(fitShareTitle('Warm Ruby Roll', measure).lines, ['Warm Ruby Roll']);
  const words = 'An especially long title for a vivid red palette';
  const wrapped = fitShareTitle(words, measure);
  assert.equal(wrapped.lines.length, 2);
  assert.equal(wrapped.lines.join(' '), words);
  assert.ok(wrapped.size >= 36);
  for (const line of wrapped.lines) assert.ok(measure(line) * wrapped.size / 62 <= wrapped.maxWidth);

  const token = 'W'.repeat(48);
  const unbroken = fitShareTitle(token, measure);
  assert.equal(unbroken.lines.length, 2);
  assert.equal(unbroken.lines.join(''), token);
  assert.ok(unbroken.size >= 36);
  for (const line of unbroken.lines) assert.ok(measure(line) * unbroken.size / 62 <= unbroken.maxWidth);
});

test('the share field default and suggestion match the default image label', async () => {
  const markup = await readFile(new URL('../playground.html', import.meta.url), 'utf8');
  const field = markup.match(/<input id="palette-image-label"[^>]*>/)?.[0];
  assert.equal(defaultShareLabel, 'My new color combo');
  assert.ok(field?.includes(`value="${defaultShareLabel}"`));
  assert.ok(markup.includes(`<option value="${defaultShareLabel}"></option>`));
});

test('fitting wide and tall plot ink preserves its aspect ratio and clear margins', () => {
  for (const [width, height] of [[1180, 990], [800, 1400], [650, 600]]) {
    const fitted = fitSharePlot(width, height);
    assert.ok(fitted.x >= 48 && fitted.x + fitted.width <= 1032);
    assert.ok(fitted.y >= 100 && fitted.y + fitted.height <= 1240);
    assert.ok(Math.abs(fitted.width / fitted.height - width / height) < 1e-10);
    assert.ok(fitted.width <= width && fitted.height <= height);
    assert.equal(fitted.x + fitted.width / 2, 540);
  }
});
