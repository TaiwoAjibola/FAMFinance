import sharp from 'sharp'

const OUT_DIR = '/private/var/folders/2x/s9tz_pss4t15msxbg_w4__k00000gn/T/opencode/mascot-test'
const POSES = ['hello', 'proud', 'presenting', 'wow', 'thumbs-up', 'steaming']
const CELL_H = 330
const GAP = 14
const PAD = 12
const W = 330 * 2 + GAP + PAD * 2
const H = (330 + GAP) * 6 + PAD * 2
const CREAM = { r: 252, g: 250, b: 237 }

// cell boxes in full-res sheet coords: [left, top, width, height]
const maleCells = [
  [32, 91, 202, 209],
  [268, 363, 189, 205],
  [515, 96, 185, 200],
  [24, 360, 186, 205],
  [264, 356, 191, 192],
  [515, 388, 167, 177],
]
const overlayFiles = POSES.map(
  (p) => `/private/var/folders/2x/s9tz_pss4t15msxbg_w4__k00000gn/T/opencode/mascot-test/female-overlay-${p}.webp`
)

const composites = []
for (let i = 0; i < 6; i++) {
  const [left, top, w, h] = maleCells[i]
  const maleBuf = await sharp('/Users/ajibola/FamFinance/public/mascot/pose-sheet.jpg')
    .extract({ left, top, width: w, height: h })
    .resize({ height: CELL_H, fit: 'inside', background: CREAM })
    .toBuffer()
  const femaleBuf = await sharp(overlayFiles[i])
    .resize({ height: CELL_H, fit: 'inside', background: CREAM })
    .toBuffer()
  const topY = PAD + i * (CELL_H + GAP)
  composites.push({ input: maleBuf, left: PAD, top: topY })
  composites.push({ input: femaleBuf, left: PAD + 330 + GAP, top: topY })
  composites.push({ input: Buffer.from(`<svg width="${W}" height="1"><rect width="${W}" height="1" fill="#d8d2c4"/></svg>`), left: 0, top: topY + CELL_H + GAP / 2 })
}
composites.push({ input: Buffer.from(`<svg width="1" height="${H}"><rect width="1" height="${H}" fill="#d8d2c4"/></svg>`), left: PAD + 330 + GAP / 2, top: 0 })
await sharp({ create: { width: W, height: H, channels: 3, background: CREAM } })
  .composite(composites)
  .png()
  .toFile(`${OUT_DIR}/female-overlay-pair-grid.png`)
console.log('wrote grid', W, H)
