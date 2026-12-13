#!/usr/bin/env node
/**
 * Build transparent Joey sprites from the source JPEGs in `mascot/`.
 *
 *   node scripts/build-joey-assets.mjs
 *
 * Source mapping (1024x1024, cream background):
 *   (1) walk | (3) income | (4) expense | (5) celebrate | (6) budget
 *   (7) account | (8) debt | (9) wave | (unnamed) idle
 * (2) is a near-duplicate walk frame and is skipped. aiListen/aiTalk have no
 * dedicated pose yet — the registry falls back to idle/budget for them.
 *
 * Background removal floods inward from the image border (so cream areas
 * inside Joey — muzzle, pouch — survive), trims, and writes 512px-tall
 * transparent WebPs to src/assets/joey/.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const SRC_DIR = 'mascot'
const OUT_DIR = path.resolve('src/assets/joey')
const TARGET_HEIGHT = 512
const BG_TOLERANCE = 24
const EDGE_TOLERANCE = 48

const MAP = [
  ['Gemini_Generated_Image_454cjc454cjc454c.jpeg', 'idle'],
  ['Gemini_Generated_Image_454cjc454cjc454c (9).jpeg', 'wave'],
  ['Gemini_Generated_Image_454cjc454cjc454c (1).jpeg', 'walk'],
  ['Gemini_Generated_Image_454cjc454cjc454c (3).jpeg', 'income'],
  ['Gemini_Generated_Image_454cjc454cjc454c (4).jpeg', 'expense'],
  ['Gemini_Generated_Image_454cjc454cjc454c (5).jpeg', 'celebrate'],
  ['Gemini_Generated_Image_454cjc454cjc454c (6).jpeg', 'budget'],
  ['Gemini_Generated_Image_454cjc454cjc454c (7).jpeg', 'account'],
  ['Gemini_Generated_Image_454cjc454cjc454c (8).jpeg', 'debt'],
]

async function keyOut(file) {
  const { data, info } = await sharp(await readFile(file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  const idx = (x, y) => (y * width + x) * channels
  const at = (x, y) => {
    const i = idx(x, y)
    return [data[i], data[i + 1], data[i + 2]]
  }
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)]
  const bg = [0, 1, 2].map((c) => Math.round(corners.reduce((s, p) => s + p[c], 0) / 4))
  const dist = (x, y) => {
    const [r, g, b] = at(x, y)
    return Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]))
  }

  const seen = new Uint8Array(width * height)
  const stack = []
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const i = y * width + x
    if (seen[i] || dist(x, y) > BG_TOLERANCE) return
    seen[i] = 1
    stack.push(i)
  }
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1) }
  for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y) }
  while (stack.length) {
    const i = stack.pop()
    const x = i % width
    const y = Math.floor(i / width)
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1)
  }

  // Edge cleanup: any remaining pixel within fringe tolerance of the
  // background AND touching removed background becomes transparent too.
  const extra = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (seen[i]) continue
      const touchesBg =
        (x > 0 && seen[i - 1]) || (x < width - 1 && seen[i + 1]) ||
        (y > 0 && seen[i - width]) || (y < height - 1 && seen[i + width])
      if (touchesBg && dist(x, y) <= EDGE_TOLERANCE) extra.push(i)
    }
  }
  for (const i of extra) seen[i] = 1

  let minX = width, minY = height, maxX = -1, maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const p = idx(x, y)
      if (seen[i]) {
        data[p + 3] = 0
      } else {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) throw new Error(`empty after keying: ${file}`)

  const pad = 6
  const left = Math.max(0, minX - pad)
  const top = Math.max(0, minY - pad)
  const cw = Math.min(width - 1, maxX + pad) - left + 1
  const ch = Math.min(height - 1, maxY + pad) - top + 1

  return sharp(data, { raw: { width, height, channels } })
    .extract({ left, top, width: cw, height: ch })
    .resize({ height: TARGET_HEIGHT, fit: 'inside' })
    .webp({ quality: 88, alphaQuality: 100, effort: 6 })
    .toBuffer()
}

await mkdir(OUT_DIR, { recursive: true })
for (const [name, state] of MAP) {
  const file = path.join(SRC_DIR, name)
  const out = path.join(OUT_DIR, `${state}.webp`)
  const buf = await keyOut(file)
  await writeFile(out, buf)
  const m = await sharp(buf).metadata()
  console.log(`✓ ${state.padEnd(10)} ${m.width}x${m.height} ${(buf.length / 1024).toFixed(0)}KB  <- ${name}`)
}
console.log(`\nDone -> ${path.relative(process.cwd(), OUT_DIR)}`)
