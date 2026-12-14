import { previewRows } from '../src/social-share.js';

export const previewWidth = 1200;
export const previewHeight = 600;

const palette = {
  backdrop: [16, 19, 31],
  frame: [57, 67, 94],
  surface: [24, 29, 44],
  greenRim: [43, 116, 87],
  green: [80, 196, 128],
  greenTop: [124, 224, 169],
  redRim: [154, 57, 74],
  red: [222, 79, 103],
  redTop: [250, 127, 147],
  muted: [125, 137, 172],
};
const colors = Object.fromEntries(Object.keys(palette).map((name, index) => [name, index]));
const stride = previewWidth + 1; // One PNG filter byte, then one palette index per pixel.
const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) {
    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return crc >>> 0;
});

function drawRect(pixels, x, y, width, height, radius, color) {
  for (let row = 0; row < height; row++) {
    const curve = Math.max(radius - row - .5, radius - height + row + .5, 0);
    const inset = Math.round(radius - Math.sqrt(radius * radius - curve * curve));
    const offset = (y + row) * stride + 1 + x;
    pixels.fill(color, offset + inset, offset + width - inset);
  }
}

function renderRows(rows) {
  const pattern = previewRows(rows, 7);
  const pixels = new Uint8Array(stride * previewHeight);
  drawRect(pixels, 334, 32, 532, 536, 30, colors.frame);
  drawRect(pixels, 337, 35, 526, 530, 27, colors.surface);

  const gap = 10;
  const tile = Math.min(92, Math.floor((448 - (pattern.length - 1) * gap) / pattern.length));
  const size = tile + gap;
  const left = Math.floor((previewWidth - (4 * tile + 3 * gap)) / 2);
  const top = Math.floor((previewHeight - (pattern.length * tile + (pattern.length - 1) * gap)) / 2);

  for (const [index, row] of pattern.entries()) {
    const y = top + index * size;
    if (!row) {
      for (let dot = -1; dot <= 1; dot++) {
        drawRect(pixels, 595 + dot * 24, y + Math.floor(tile / 2) - 5, 10, 10, 5, colors.muted);
      }
      continue;
    }
    for (const [column, match] of row.entries()) {
      const x = left + column * size;
      const name = match ? 'green' : 'red';
      drawRect(pixels, x, y, tile, tile, 12, colors[name + 'Rim']);
      drawRect(pixels, x + 3, y + 3, tile - 6, tile - 6, 9, colors[name]);
      drawRect(pixels, x + 9, y + 8, tile - 18, 5, 2, colors[name + 'Top']);
    }
  }
  return pixels;
}

function pngChunk(type, bytes) {
  const chunk = new Uint8Array(12 + bytes.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, bytes.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(bytes, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, chunk.length - 4)) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  }
  view.setUint32(chunk.length - 4, (crc ^ 0xffffffff) >>> 0);
  return chunk;
}

export async function renderPreviewImage(rows) {
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, previewWidth);
  header.setUint32(4, previewHeight);
  ihdr.set([8, 3], 8); // Eight-bit indexed color.
  const compressed = new Blob([renderRows(rows)]).stream().pipeThrough(new CompressionStream('deflate'));
  const idat = new Uint8Array(await new Response(compressed).arrayBuffer());
  return new Blob([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', Uint8Array.from(Object.values(palette).flat())),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array()),
  ], { type: 'image/png' });
}
