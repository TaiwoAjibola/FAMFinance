import sharp from 'sharp'

const OUTLINE = '#2f1d12'
const CORAL = '#f76c5e'
const CORAL_DARK = '#d94f43'
const BLUSH = '#ff8a70'
const WARM = '#fff3ec'
const BOW_W = 44
const BOW_H = 64

// Tie-coloured component boxes as [x0, y0, x1, y1] in source sprite pixels.
const TIES = {
  hello: [111, 198, 146, 267],
  proud: [179, 198, 212, 264],
  presenting: [120, 200, 155, 269],
  wow: [132, 191, 165, 255],
  'thumbs-up': [163, 190, 196, 247],
  steaming: [135, 226, 163, 273],
}

// Eye boxes as [x0, y0, x1, y1, outward].
const EYES = {
  hello: [
    [89, 66, 129, 111, -1],
    [174, 98, 213, 145, 1],
  ],
  proud: [
    [140, 59, 175, 74, -1],
    [240, 65, 275, 80, 1],
  ],
  presenting: [
    [118, 47, 148, 60, -1],
    [212, 78, 242, 94, 1],
  ],
  wow: [
    [150, 70, 190, 105, -1],
    [225, 78, 268, 112, 1],
  ],
  'thumbs-up': [
    [153, 57, 189, 104, -1],
    [236, 79, 270, 124, 1],
  ],
  steaming: [
    [88, 91, 120, 124, -1],
    [186, 92, 219, 125, 1],
  ],
}

function bowSvg(cx, cy, S) {
  const w = BOW_W * S
  const h = BOW_H * S
  const loops = [
    `M ${-w * 0.28} ${-h * 0.30} a ${w * 0.26} ${h * 0.44} 0 1 1 ${-2 * w * 0.26} 0 Z`,
    `M ${w * 0.28} ${-h * 0.30} a ${w * 0.26} ${h * 0.44} 0 1 0 ${2 * w * 0.26} 0 Z`,
  ]
  const paths = [
    `M ${-w * 0.20} ${-h * 0.10} C ${-w * 0.38} ${-h * 0.42}, ${-w * 0.42} ${-h * 0.70}, ${-w * 0.42} ${-h * 0.70} C ${-w * 0.36} ${-h * 0.30}, ${-w * 0.22} ${-h * 0.14}, ${-w * 0.20} ${-h * 0.10} Z`,
    `M ${w * 0.20} ${-h * 0.10} C ${w * 0.38} ${-h * 0.42}, ${w * 0.42} ${-h * 0.70}, ${w * 0.42} ${-h * 0.70} C ${w * 0.36} ${-h * 0.30}, ${w * 0.22} ${-h * 0.14}, ${w * 0.20} ${-h * 0.10} Z`,
  ]
  const tailLeft = `M ${-w * 0.18} ${h * 0.16} C ${-w * 0.24} ${h * 0.45}, ${-w * 0.20} ${h * 0.78}, ${-w * 0.12} ${h * 0.92} L ${-w * 0.05} ${h * 0.92} C ${-w * 0.12} ${h * 0.55}, ${-w * 0.11} ${h * 0.25}, ${-w * 0.18} ${h * 0.16} Z`
  const tailRight = `M ${w * 0.18} ${h * 0.16} C ${w * 0.24} ${h * 0.45}, ${w * 0.20} ${h * 0.78}, ${w * 0.12} ${h * 0.92} L ${w * 0.05} ${h * 0.92} C ${w * 0.12} ${h * 0.55}, ${w * 0.11} ${h * 0.25}, ${w * 0.18} ${h * 0.16} Z`
  return `<g transform="translate(${cx * S} ${cy * S})">
    <circle cx="0" cy="${-h * 0.10}" rx="${w * 0.22}" ry="${h * 0.26}" fill="${CORAL_DARK}" stroke="${OUTLINE}" stroke-width="${2.4 * S}"/>
    <path d="${paths[0]}" fill="${CORAL}" stroke="${OUTLINE}" stroke-width="${2.4 * S}" stroke-linejoin="round"/>
    <path d="${paths[1]}" fill="${CORAL}" stroke="${OUTLINE}" stroke-width="${2.4 * S}" stroke-linejoin="round"/>
    <path d="${tailLeft}" fill="${CORAL}" stroke="${OUTLINE}" stroke-width="${2.4 * S}" stroke-linejoin="round"/>
    <path d="${tailRight}" fill="${CORAL}" stroke="${OUTLINE}" stroke-width="${2.4 * S}" stroke-linejoin="round"/>
  </g>`
}

async function build(pose, base) {
  const src = `${base}/${pose}.webp`
  const S = 3
  const m = await sharp(src).metadata()
  const W = m.width * S
  const H = m.height * S
  const [tx0, ty0, tx1, ty1] = TIES[pose]
  const cx = (tx0 + tx1) / 2
  const cy = ty0 + BOW_H * S * 0.28

  const parts = []
  for (const eye of EYES[pose]) {
    const [x0, y0, x1, y1, outward] = eye
    const ew = x1 - x0
    const eh = y1 - y0
    const ex = (x0 + x1) / 2 + outward * ew * 0.45
    const ey = y1 + eh * 0.45
    parts.push(
      `<ellipse cx="${ex * S}" cy="${ey * S}" rx="${ew * 0.55 * S}" ry="${Math.max(5, ew * 0.3) * S}" fill="${BLUSH}" opacity="0.32" filter="url(#blur)"/>`
    )
  }
  for (const eye of EYES[pose]) {
    const [x0, y0, x1, y1, outward] = eye
    const ew = x1 - x0
    const eh = y1 - y0
    const outerX = outward < 0 ? x0 : x1
    const oy = y0 + eh * 0.12
    const L = Math.max(8, ew * 0.52)
    const lash = (yOff, len, bend) =>
      `M ${outerX * S} ${(oy + yOff) * S} L ${(outerX + outward * len * bend) * S} ${(oy + yOff - len * 0.9) * S}`
    parts.push(`<path d="${lash(0, L, 1)}" fill="none" stroke="${OUTLINE}" stroke-width="${2.8 * S}" stroke-linecap="round"/>`)
    parts.push(`<path d="${lash(0.15 * eh, L * 0.9, 0.85)}" fill="none" stroke="${OUTLINE}" stroke-width="${2.8 * S}" stroke-linecap="round"/>`)
  }
  parts.push(bowSvg(cx, cy, S))
  const svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"><defs><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${1.8 * S}"/></filter></defs>${parts.join("")}</svg>`
  const up = await sharp(src).resize(W, H, { kernel: 'lanczos3' }).png().toBuffer()
  const comp = await sharp(up).composite([{ input: Buffer.from(svg), left: 0, top: 0 }]).png().toBuffer()
  const final = await sharp(comp).resize({ height: 320, fit: 'inside' }).webp({ quality: 92, alphaQuality: 100 }).toBuffer()
  const out = `/private/var/folders/2x/s9tz_pss4t15msxbg_w4__k00000gn/T/opencode/mascot-test/female-overlay-${pose}.webp`
  await sharp(final).toFile(out)
  const left = await sharp(src).resize({ height: 400, fit: 'inside' }).toBuffer()
  const right = await sharp(out).resize({ height: 400, fit: 'inside' }).toBuffer()
  const lw = (await sharp(left).metadata()).width
  const rw = (await sharp(right).metadata()).width
  await sharp({ create: { width: lw + rw + 20, height: 420, channels: 3, background: { r: 252, g: 250, b: 237 } } })
    .composite([{ input: left, left: 0, top: 10 }, { input: right, left: lw + 20, top: 10 }])
    .png()
    .toFile(`/private/var/folders/2x/s9tz_pss4t15msxbg_w4__k00000gn/T/opencode/mascot-test/pair-overlay-${pose}.png`)
  console.log('wrote', pose)
}

const base = process.argv[2] || '/Users/ajibola/FamFinance/src/assets/mascot/male'
for (const [pose, cfg] of Object.entries(TIES)) {
  await build(pose, base)
}
