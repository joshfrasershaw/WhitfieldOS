// Reuse the company-supplied PNG, not a redrawn logo. Built with Node only.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { inflateSync, deflateSync } from 'node:zlib'
const source = readFileSync(
  new URL('../public/brand/whitfield-logo.png', import.meta.url),
)
const width = source.readUInt32BE(16),
  height = source.readUInt32BE(20)
if (
  source[24] !== 8 ||
  source[25] !== 6 ||
  source[28] !== 0 ||
  width !== 329 ||
  height !== 106
)
  throw new Error(
    'Whitfield logo format changed; review the approved icon crop',
  )
const compressed = []
for (let offset = 8; offset + 12 <= source.length;) {
  const length = source.readUInt32BE(offset)
  const type = source.toString('ascii', offset + 4, offset + 8)
  if (type === 'IDAT')
    compressed.push(source.subarray(offset + 8, offset + 8 + length))
  offset += length + 12
}
const raw = inflateSync(Buffer.concat(compressed))
const stride = width * 4,
  pixels = Buffer.alloc(stride * height)
function paeth(a, b, c) {
  const p = a + b - c,
    x = Math.abs(p - a),
    y = Math.abs(p - b),
    z = Math.abs(p - c)
  return x <= y && x <= z ? a : y <= z ? b : c
}
for (let y = 0; y < height; y++) {
  const filter = raw[y * (stride + 1)]
  for (let x = 0; x < stride; x++) {
    const a = x >= 4 ? pixels[y * stride + x - 4] : 0
    const b = y ? pixels[(y - 1) * stride + x] : 0
    const c = y && x >= 4 ? pixels[(y - 1) * stride + x - 4] : 0
    const predicted =
      filter === 0
        ? 0
        : filter === 1
          ? a
          : filter === 2
            ? b
            : filter === 3
              ? Math.floor((a + b) / 2)
              : filter === 4
                ? paeth(a, b, c)
                : NaN
    if (!Number.isFinite(predicted)) throw new Error('Unsupported PNG filter')
    pixels[y * stride + x] = (raw[y * (stride + 1) + x + 1] + predicted) & 255
  }
}
const background = [86, 92, 93]
function crc32(data) {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const name = Buffer.from(type),
    out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length)
  name.copy(out, 4)
  data.copy(out, 8)
  out.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length)
  return out
}
// The logo's flame occupies the left portion of the supplied artwork.
// Crop only the mark; keep it inside the maskable icon's safe zone.
function makeIcon(size, maskable = false) {
  const crop = { x: 0, y: 7, w: 72, h: 91 }
  const factor = (size * (maskable ? 0.64 : 0.74)) / crop.h
  const drawW = crop.w * factor,
    drawH = crop.h * factor
  const left = (size - drawW) / 2,
    top = (size - drawH) / 2
  const rows = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const target = y * (size * 3 + 1) + 1 + x * 3
      let colour = background
      if (x >= left && x < left + drawW && y >= top && y < top + drawH) {
        const sx = Math.min(crop.w - 1, Math.max(0, (x - left) / factor)),
          sy = Math.min(crop.h - 1, Math.max(0, (y - top) / factor))
        const x0 = Math.floor(sx),
          y0 = Math.floor(sy),
          x1 = Math.min(x0 + 1, crop.w - 1),
          y1 = Math.min(y0 + 1, crop.h - 1)
        const fx = sx - x0,
          fy = sy - y0
        const sample = (xx, yy, ch) => {
          const i = ((crop.y + yy) * width + crop.x + xx) * 4
          const a = pixels[i + 3] / 255
          return pixels[i + ch] * a + background[ch] * (1 - a)
        }
        colour = background.map((_, ch) =>
          Math.round(
            (sample(x0, y0, ch) * (1 - fx) + sample(x1, y0, ch) * fx) *
              (1 - fy) +
              (sample(x0, y1, ch) * (1 - fx) + sample(x1, y1, ch) * fx) * fy,
          ),
        )
      }
      rows[target] = colour[0]
      rows[target + 1] = colour[1]
      rows[target + 2] = colour[2]
    }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    source.subarray(0, 8),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const output = new URL('../dist/icons/', import.meta.url)
mkdirSync(output, { recursive: true })
for (const size of [180, 192, 512])
  writeFileSync(new URL('whitfield-' + size + '.png', output), makeIcon(size))
writeFileSync(
  new URL('whitfield-maskable-512.png', output),
  makeIcon(512, true),
)
console.log(
  'Generated Whitfield Home Screen icons (180, 192, 512 and maskable 512).',
)
