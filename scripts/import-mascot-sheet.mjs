#!/usr/bin/env node
/**
 * Turn a 3x2 mascot pose sheet into six transparent WebP sprites.
 *
 *   node scripts/import-mascot-sheet.mjs public/mascot/pose-sheet.jpg male
 *   node scripts/import-mascot-sheet.mjs path/to/female-sheet.png female
 *
 * The sheet is expected to have three columns and two rows in this order:
 *   hello, proud, presenting
 *   wow, thumbs-up, steaming
 *
 * Background is removed by flooding inward from the cell border, so cream
 * areas *inside* the character (muzzle, belly) survive. Output is trimmed and
 * normalised to 320px tall, matching the existing artwork.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const POSES = ['hello', 'proud', 'presenting', 'wow', 'thumbs-up', 'steaming']
const TARGET_HEIGHT = 320
const BG_TOLERANCE = 34
const MIN_GUTTER_RATIO = 0.008

function fail(message) {
  console.error(`\n✖ ${message}\n`)
  process.exit(1)
}

function runs(values, predicate) {
  const result = []
  let start = null
  for (let i = 0; i < values.length; i++) {
    if (predicate(values[i], i)) {
      if (start === null) start = i
    } else if (start !== null) {
      result.push([start, i - 1])
      start = null
    }
  }
  if (start !== null) result.push([start, values.length - 1])
  return result
}

function pickGutters(coverage, axisLength, span) {
  // A gutter is a run of almost-empty lines. Widths are in pixels.
  const minWidth = Math.max(3, Math.round(axisLength * MIN_GUTTER_RATIO))
  const maxCoverage = Math.max(2, Math.round(span * 0.01))
  return runs(coverage, (value) => value <= maxCoverage)
    .filter(([start, end]) => end - start + 1 >= minWidth)
    .filter(([start, end]) => start > 0 && end < coverage.length - 1)
}

async function keyCell(cellBuffer, width, height) {
  const { data } = await sharp(cellBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const channels = 4
  const index = (x, y) => (y * width + x) * channels
  const at = (x, y) => {
    const i = index(x, y)
    return [data[i], data[i + 1], data[i + 2]]
  }

  // Estimate the background from the four corners.
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)]
  const bg = [0, 1, 2].map((c) => Math.round(corners.reduce((sum, p) => sum + p[c], 0) / 4))

  const isBackgroundLike = (x, y) => {
    const [r, g, b] = at(x, y)
    const distance = Math.max(
      Math.abs(r - bg[0]),
      Math.abs(g - bg[1]),
      Math.abs(b - bg[2])
    )
    return distance <= BG_TOLERANCE
  }

  const background = new Uint8Array(width * height)
  const queue = []
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const i = y * width + x
    if (background[i]) return
    if (!isBackgroundLike(x, y)) return
    background[i] = 1
    queue.push(i)
  }

  for (let x = 0; x < width; x++) {
    push(x, 0)
    push(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    push(0, y)
    push(width - 1, y)
  }

  while (queue.length) {
    const i = queue.pop()
    const x = i % width
    const y = Math.floor(i / width)
    push(x + 1, y)
    push(x - 1, y)
    push(x, y + 1)
    push(x, y - 1)
  }

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const p = index(x, y)
      if (background[i]) {
        data[p + 3] = 0
      } else {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < 0) return null

  const pad = 4
  const left = Math.max(0, minX - pad)
  const top = Math.max(0, minY - pad)
  const right = Math.min(width - 1, maxX + pad)
  const bottom = Math.min(height - 1, maxY + pad)
  const cropWidth = right - left + 1
  const cropHeight = bottom - top + 1

  return sharp(data, { raw: { width, height, channels } })
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .resize({ height: TARGET_HEIGHT, fit: 'inside', withoutEnlargement: false })
    .webp({ quality: 92, alphaQuality: 100, effort: 6 })
    .toBuffer()
}

async function main() {
  const input = process.argv[2]
  const variant = process.argv[3] || 'female'
  if (!input) fail('Usage: node scripts/import-mascot-sheet.mjs <sheet> [male|female]')
  if (!['male', 'female'].includes(variant)) fail('Variant must be "male" or "female"')
  if (!POSES.length) fail('No poses configured')

  const outDir = path.resolve('src/assets/mascot', variant)
  await mkdir(outDir, { recursive: true })

  const image = sharp(await readFile(input))
  const { width, height } = await image.metadata()
  if (!width || !height) fail('Could not read image dimensions')

  // Coarse foreground map (2px sampling is plenty for finding gutters).
  const step = 2
  const cols = Math.floor(width / step)
  const rows = Math.floor(height / step)
  const { data, info } = await image
    .resize(cols, rows, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const channels = info.channels
  const px = (x, y) => {
    const i = (y * cols + x) * channels
    return [data[i], data[i + 1], data[i + 2]]
  }
  const corners = [px(0, 0), px(cols - 1, 0), px(0, rows - 1), px(cols - 1, rows - 1)]
  const bg = [0, 1, 2].map((c) => corners.reduce((sum, p) => sum + p[c], 0) / 4)
  const isFg = (x, y) => {
    const [r, g, b] = px(x, y)
    const distance = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]))
    return distance > BG_TOLERANCE
  }

  const columnCoverage = new Array(cols).fill(0)
  const rowCoverage = new Array(rows).fill(0)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFg(x, y)) continue
      columnCoverage[x]++
      rowCoverage[y]++
    }
  }

  const columnGutters = pickGutters(columnCoverage, width, rows).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0])
  )
  const rowGutters = pickGutters(rowCoverage, height, cols).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0])
  )

  if (columnGutters.length < 2) {
    fail(
      `Found ${columnGutters.length} vertical gutter(s); need 2 for a 3-column sheet. ` +
        'Make sure the figures do not touch or overlap.'
    )
  }
  if (rowGutters.length < 1) {
    fail(
      `Found ${rowGutters.length} horizontal gutter(s); need 1 for a 2-row sheet. ` +
        'Make sure the figures do not touch or overlap.'
    )
  }

  const verticals = columnGutters
    .slice(0, 2)
    .map(([start, end]) => [start * step, Math.min(width - 1, (end + 1) * step - 1)])
    .sort((a, b) => a[0] - b[0])
  const horizontal = rowGutters.slice(0, 1).map(([start, end]) => [
    start * step,
    Math.min(height - 1, (end + 1) * step - 1),
  ])[0]
  const columnBands = [
    [0, verticals[0][0] - 1],
    [verticals[0][1] + 1, verticals[1][0] - 1],
    [verticals[1][1] + 1, width - 1],
  ]
  const rowBands = [
    [0, horizontal[0] - 1],
    [horizontal[1] + 1, height - 1],
  ]

  console.log(`\n${path.basename(input)} — ${width}×${height}`)
  console.log(
    `Gutters: x ${verticals.map(([a, b]) => `${a}-${b}`).join(', ')} · y ${horizontal[0]}-${horizontal[1]}`
  )

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const pose = POSES[row * 3 + col]
      const [left, right] = columnBands[col]
      const [top, bottom] = rowBands[row]
      const cellWidth = right - left + 1
      const cellHeight = bottom - top + 1
      if (cellWidth < 20 || cellHeight < 20) {
        fail(`Cell ${pose} is too small (${cellWidth}×${cellHeight})`)
      }

      const cell = await sharp(await readFile(input))
        .extract({ left, top, width: cellWidth, height: cellHeight })
        .png()
        .toBuffer()

      const sprite = await keyCell(cell, cellWidth, cellHeight)
      if (!sprite) fail(`Cell ${pose} is empty`)

      const outFile = path.join(outDir, `${pose}.webp`)
      await writeFile(outFile, sprite)
      console.log(`  ✓ ${pose.padEnd(10)} → ${path.relative(process.cwd(), outFile)}`)
    }
  }

  console.log(`\nDone. Six sprites written to ${path.relative(process.cwd(), outDir)}.\n`)
}

main().catch((error) => fail(error.stack || String(error)))
