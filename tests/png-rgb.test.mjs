import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { rgbPngParts } from '../png-rgb.mjs';

test('the PNG has truecolor RGB scanlines and no transparency chunk', () => {
  const pixels = Uint8ClampedArray.of(42, 42, 44, 255, 4, 127, 13, 255, 0, 0, 0, 255, 213, 12, 78, 255);
  const [signature, header, image, end] = rgbPngParts({ width: 2, height: 2, data: pixels });
  assert.deepEqual([...signature], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([header, image, end].map(chunk => Buffer.from(chunk.subarray(4, 8)).toString()), ['IHDR', 'IDAT', 'IEND']);
  assert.deepEqual([...header.subarray(16, 19)], [8, 2, 0]);
  const scanlines = inflateSync(image.subarray(8, -4));
  assert.deepEqual([...scanlines], [1, 42, 42, 44, 218, 85, 225, 1, 0, 0, 0, 213, 12, 78]);
});
