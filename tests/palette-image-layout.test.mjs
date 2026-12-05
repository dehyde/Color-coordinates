import assert from 'node:assert/strict';
import test from 'node:test';
import { fitShareTitle, shareSwatchLayout } from '../palette-image.mjs';

test('all supported palettes fit readable, centered rows inside the safe area', () => {
  for (let count = 2; count <= 12; count++) {
    const { slots, swatchWidth, swatchHeight, hexSize } = shareSwatchLayout(count);
    assert.equal(slots.length, count);
    assert.ok(hexSize >= 28);
    assert.ok(swatchWidth >= hexSize * .62 * 7 + 12);
    const rows = Map.groupBy(slots, ({ y }) => y);
    assert.equal(rows.size, count > 6 ? 2 : 1);
    let previousBottom = 1270;
    for (const [y, row] of rows) {
      assert.ok(y > previousBottom, 'Leave room for the title and previous labels');
      assert.ok(row[0].x >= 76 - 1e-6);
      assert.ok(Math.abs(row[0].x - (1080 - row.at(-1).x - swatchWidth)) < 1e-6);
      for (let i = 1; i < row.length; i++) {
        assert.ok(row[i].x >= row[i - 1].x + swatchWidth + 16 - 1e-6);
      }
      previousBottom = y + swatchHeight + 30 + hexSize / 2;
      assert.ok(previousBottom <= 1800);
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
