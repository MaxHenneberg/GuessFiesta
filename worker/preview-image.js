import { brandColors, brandHeight, brandRuns, brandWidth } from './preview-brand.js';
import { palette as dayPalette, rowCenters, sheet, sprites } from './day-art.js';
import { gameCategories } from '../src/day-result.js';

export const previewWidth = 1200;
export const previewHeight = 600;
const maxVisibleRows = 16;

const palette = {
  backdrop: [8, 14, 39],
  frame: [190, 172, 120],
  surface: [16, 25, 51],
  greenRim: [43, 116, 87],
  green: [80, 196, 128],
  greenTop: [124, 224, 169],
  redRim: [154, 57, 74],
  red: [222, 79, 103],
  redTop: [250, 127, 147],
};
const colors = Object.fromEntries(Object.keys(palette).map((name, index) => [name, index]));
const paletteEntries = Object.values(palette);
const brandMask = atob(brandRuns);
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

function drawBrand(pixels, left, top) {
  let pixel = 0;
  for (let run = 0; run < brandMask.length; run += 2) {
    const end = pixel + brandMask.charCodeAt(run);
    const shade = brandMask.charCodeAt(run + 1);
    if (!shade) {
      pixel = end;
      continue;
    }
    const color = paletteEntries.length + shade - 1;
    for (; pixel < end; pixel++) {
      const row = top + Math.floor(pixel / brandWidth);
      const column = left + pixel % brandWidth;
      pixels[row * stride + 1 + column] = color;
    }
  }
}

function renderRows(rows) {
  const pattern = rows.length <= maxVisibleRows ? rows :
    [...rows.slice(0, maxVisibleRows - 1), rows.at(-1)];
  const pixels = new Uint8Array(stride * previewHeight);
  drawRect(pixels, 44, 27, 1112, 546, 35, colors.frame);
  drawRect(pixels, 47, 30, 1106, 540, 32, colors.surface);
  if (!pattern.length) {
    drawBrand(pixels, Math.floor((previewWidth - brandWidth) / 2), Math.floor((previewHeight - brandHeight) / 2));
    return pixels;
  }
  drawRect(pixels, 586, 66, 2, 468, 0, colors.frame);
  drawBrand(pixels, 123, Math.floor((previewHeight - brandHeight) / 2));

  const gap = pattern.length > 10 ? 5 : 10;
  const tile = Math.min(87, Math.floor((494 - (pattern.length - 1) * gap) / pattern.length));
  const size = tile + gap;
  const radius = Math.max(2, Math.floor(tile / 7));
  const rim = Math.max(1, Math.round(tile / 30));
  const highlightInset = Math.max(4, Math.floor(tile / 10));
  const left = Math.floor(850 - (4 * tile + 3 * gap) / 2);
  const top = Math.floor((previewHeight - (pattern.length * tile + (pattern.length - 1) * gap)) / 2);

  for (const [index, row] of pattern.entries()) {
    const y = top + index * size;
    for (const [column, match] of row.entries()) {
      const x = left + column * size;
      const name = match ? 'green' : 'red';
      drawRect(pixels, x, y, tile, tile, radius, colors[name + 'Rim']);
      drawRect(pixels, x + rim, y + rim, tile - 2 * rim, tile - 2 * rim, radius - rim, colors[name]);
      drawRect(pixels, x + highlightInset, y + highlightInset, tile - 2 * highlightInset,
        Math.max(2, Math.round(tile / 18)), 1, colors[name + 'Top']);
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

export function renderPreviewImage(rows) {
  return encodePng(renderRows(rows), [...paletteEntries, ...brandColors]);
}

export async function renderDayImage({ results, streak, tier }) {
  const stream = new Blob([Uint8Array.from(atob(sheet), c => c.charCodeAt(0))]).stream();
  const art = new Uint8Array(await new Response(stream.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const pixels = new Uint8Array(stride * previewHeight);
  function draw(name, x, y) {
    const [offset, width, height] = sprites[name];
    for (let row = 0; row < height; row++) {
      const start = offset + row * width;
      pixels.set(art.subarray(start, start + width), (y + row) * stride + 1 + x);
    }
  }
  draw('card', 0, 0);
  draw('flame' + tier, 100, 134);
  const digits = String(streak);
  [...digits].forEach((n, i) => draw('count' + n, 260 - digits.length * 36 + i * 72, 366));
  draw(streak === 1 ? 'day' : 'days', 80, 477);
  for (const key of gameCategories) {
    const result = results.get(key);
    const y = rowCenters[key];
    if (result && key === 'taler') {
      draw('allIn' + result.stage, 818, y - 38);
      if (!result.difference) {
        draw('exact', 818, y - 4);
      } else {
        let x = 1118;
        for (const digit of [...result.difference.toLocaleString('de-DE')].reverse()) {
          x -= sprites['amount' + digit][1];
          draw('amount' + digit, x, y - 4);
        }
        draw('distance', x - 148, y - 4);
      }
    } else if (result && key === 'npc') {
      const total = String(result.total);
      const x = result.total === 1 ? 972 : 948;
      [...total].forEach((n, index) => draw('step' + n, x - 12 - (total.length - index) * 27, y - 22));
      draw(result.total === 1 ? 'single' : 'plural', x, y - 22);
    } else {
      draw(!result ? 'missing' : result.solved ? 'win' + result.rows.length : 'loss', 818, y - 29);
    }
  }
  return encodePng(pixels, dayPalette);
}

async function encodePng(pixels, palette) {
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, previewWidth);
  header.setUint32(4, previewHeight);
  ihdr.set([8, 3], 8); // Eight-bit indexed color.
  const compressed = new Blob([pixels]).stream().pipeThrough(new CompressionStream('deflate'));
  const idat = new Uint8Array(await new Response(compressed).arrayBuffer());
  return new Blob([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', Uint8Array.from(palette.flat())),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array()),
  ], { type: 'image/png' });
}
