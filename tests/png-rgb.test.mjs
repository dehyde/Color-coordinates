import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

test('RGB, HSL and Lab samples fade from the card into a darker silhouette', async () => {
  for (const file of ['sample-share.png', 'sample-share-hsl-7.png', 'sample-share-lab-9.png']) {
    const bytes = await readFile(new URL('../' + file, import.meta.url));
    assert.equal(bytes[25], 2, file);
    const width = bytes.readUInt32BE(16);
    const size = bytes.readUInt32BE(33);
    assert.equal(bytes.toString('ascii', 37, 41), 'IDAT');
    const pixels = inflateSync(bytes.subarray(41, 41 + size));
    const stride = width * 3 + 1;
    // These scanlines run through the middle of the rendered volumes.
    const windows = [55, 140, 500];
    const sums = [0, 0, 0];
    for (let y = 685; y < 710; y++) {
      const start = y * stride;
      assert.equal(pixels[start], 1);
      let red = 0;
      for (let x = 0; x < 524; x++) {
        red = (red + pixels[start + 1 + x * 3]) & 255;
        const bucket = windows.findIndex(left => x >= left && x < left + 24);
        if (bucket >= 0) sums[bucket] += red;
      }
    }
    assert.ok(sums[0] > sums[1] && sums[1] > sums[2], file + ' must have a gradual dark falloff');
  }
});
