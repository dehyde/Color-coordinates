import { zlibSync } from './vendor/fflate-0.8.2.mjs';

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});

function pngChunk(type, data) {
  const bytes = new Uint8Array(data.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) bytes[4 + i] = type.charCodeAt(i);
  bytes.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
  }
  view.setUint32(8 + data.length, crc ^ 0xffffffff);
  return bytes;
}

// The caller supplies pixels already composited on an opaque background.
export function rgbPngParts({ width, height, data }) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 2; // Truecolor RGB without an alpha channel.

  const scanlines = new Uint8Array((width * 3 + 1) * height);
  let input = 0, output = 0;
  for (let y = 0; y < height; y++) {
    scanlines[output++] = 1; // PNG Sub filter: subtract the pixel to the left.
    for (let x = 0; x < width; x++, input += 4) {
      for (let channel = 0; channel < 3; channel++) {
        const i = input + channel;
        scanlines[output++] = data[i] - (x ? data[i - 4] : 0);
      }
    }
  }
  return [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlibSync(scanlines, { level: 3 })),
    pngChunk('IEND', new Uint8Array()),
  ];
}
