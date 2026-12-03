import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function crc32(buffer) {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc ^= byte;

    for (let bit = 0; bit < 8; bit += 1) {
      const mask = (crc & 1) === 1 ? 0xedb88320 : 0;
      crc = (crc >>> 1) ^ mask;
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));

  return Buffer.concat([length, body, checksum]);
}

const SAMPLES = 4;

function insideRoundedSquare(x, y, size) {
  const radius = size * 0.24;
  const dx = Math.max(radius - x, 0, x - (size - radius));
  const dy = Math.max(radius - y, 0, y - (size - radius));

  return Math.hypot(dx, dy) <= radius;
}

function insideGlyph(x, y, size) {
  const center = size / 2;
  const ringRadius = size * 0.27;
  const stroke = size * 0.075;
  const dx = x - center;
  const dy = y - center - size * 0.03;
  const angle = Math.atan2(dx, -dy);
  const onRing = Math.abs(Math.hypot(dx, dy) - ringRadius) <= stroke && Math.abs(angle) > 0.62;
  const barTop = center - size * 0.3;
  const barBottom = center - size * 0.04;
  const nearestY = Math.min(Math.max(y, barTop), barBottom);
  const onBar = Math.hypot(x - center, y - nearestY) <= stroke;

  return onRing || onBar;
}

function pixel(x, y, size) {
  let covered = 0;
  let glyph = 0;

  for (let sy = 0; sy < SAMPLES; sy += 1) {
    for (let sampleX = 0; sampleX < SAMPLES; sampleX += 1) {
      const px = x + (sampleX + 0.5) / SAMPLES;
      const py = y + (sy + 0.5) / SAMPLES;

      if (insideRoundedSquare(px, py, size)) {
        covered += 1;
        if (insideGlyph(px, py, size)) {
          glyph += 1;
        }
      }
    }
  }

  const total = SAMPLES * SAMPLES;
  const mix = (y + x) / (size * 2);
  const base = [
    Math.round(88 - mix * 38),
    Math.round(124 - mix * 48),
    Math.round(247 - mix * 40),
  ];
  const glyphShare = covered === 0 ? 0 : glyph / covered;
  const color = base.map((channel) => Math.round(channel + (255 - channel) * glyphShare));

  return [...color, Math.round((covered / total) * 255)];
}

function png(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;

  const raw = Buffer.alloc((size * 4 + 1) * size);

  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;

    for (let x = 0; x < size; x += 1) {
      const index = row + 1 + x * 4;
      const [red, green, blue, alpha] = pixel(x, y, size);
      raw[index] = red;
      raw[index + 1] = green;
      raw[index + 2] = blue;
      raw[index + 3] = alpha;
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const directory = new URL('../public/icons/', import.meta.url);
mkdirSync(directory, { recursive: true });

for (const size of [16, 48, 128]) {
  writeFileSync(new URL(`${size}.png`, directory), png(size));
}
