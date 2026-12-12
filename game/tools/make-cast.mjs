// Builds the pedestrian and officer atlas `cast` (512 px, 4x4 cells of 128 px): node tools/make-cast.mjs [--preview <dir>]
// Fabric cells come from the owner's swatch sheet assets-src/gameplay-v2/fabric-disguise.jpg (cropped, made seamless,
// checked for tiling); pattern cells (quilting, puffer channels, headscarf print, checked tote, string bag, newspaper)
// are painted here in code after the owner's reference sheets (ref-* are looked at, never shipped or sampled into the
// atlas). Neutral cells are grey and coloured per instance at runtime with colours taken from the references.
// The cell order is the contract with src/cast.ts.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const S = 128
/** Cell names in atlas order (row-major from the top-left). */
export const cells = [
  'plain', 'jersey', 'leather', 'twill',
  'ripstop', 'quilted', 'puffer', 'headscarf',
  'tote', 'net', 'wool', 'denim',
  'hair', 'tweed', 'newspaper', 'check',
]

/** Deterministic noise. */
function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}
/** Tileable value noise on a period-p lattice, 0..1. */
function noise(p, seed) {
  const r = rng(seed)
  const g = Array.from({ length: p * p }, r)
  const s = (t) => t * t * (3 - 2 * t)
  return (x, y) => {
    const fx = (x / S) * p, fy = (y / S) * p
    const x0 = Math.floor(fx), y0 = Math.floor(fy)
    const tx = s(fx - x0), ty = s(fy - y0)
    const at = (i, j) => g[(((j % p) + p) % p) * p + (((i % p) + p) % p)]
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
    return a + (b - a) * ty
  }
}
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)))
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Grey, seamless 128 px tile from one swatch quadrant, normalised to a light mean so tints stay readable. */
async function swatch(sheet, qx, qy, mean = 205, contrast = 1) {
  const meta = await sharp(sheet).metadata()
  const half = Math.floor(meta.width / 2)
  const crop = Math.floor(half * 0.72)
  const left = qx * half + Math.floor((half - crop) / 2), top = qy * half + Math.floor((half - crop) / 2)
  const W = S
  const { data } = await sharp(sheet).extract({ left, top, width: crop, height: crop }).resize(W, W).greyscale().raw().toBuffer({ resolveWithObject: true })
  // Remove the large-scale shading (folds, light falloff) so repeats do not show a pattern of blotches.
  const blur = (await sharp(data, { raw: { width: W, height: W, channels: 1 } }).blur(12).raw().toBuffer())
  const flat = new Float32Array(W * W)
  let m = 0
  for (let i = 0; i < W * W; i++) m += data[i]
  m /= W * W
  for (let i = 0; i < W * W; i++) flat[i] = data[i] - blur[i] + m
  // Offset blend: the half-rolled copy shows at the borders, the original in the middle; the result wraps.
  const out = new Float32Array(W * W)
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const w = Math.sin((Math.PI * (x + 0.5)) / W) * Math.sin((Math.PI * (y + 0.5)) / W)
      const a = flat[y * W + x], b = flat[((y + W / 2) % W) * W + ((x + W / 2) % W)]
      out[y * W + x] = a * w + b * (1 - w)
    }
  let sum = 0
  for (const v of out) sum += v
  const k = mean - sum / out.length
  const small = Buffer.from(out.map((v) => clamp((v - sum / out.length) * contrast + sum / out.length + k)))
  return (x, y) => { const v = small[y * S + x]; return [v, v, v] }
}

/** Painted cells, each (x, y) -> rgb in a 128 px cell. */
function painted(fabric) {
  const n1 = noise(16, 7), n2 = noise(32, 11), n3 = noise(8, 5)
  const grain = (x, y) => 0.92 + 0.08 * n2(x, y) + 0.05 * (n1(x * 4, y * 4) - 0.5)
  const tri = (t) => Math.abs(((t % 1) + 1) % 1 - 0.5) * 2 // 1 at lines, 0 between
  return {
    plain: () => [255, 255, 255],
    // Diamond quilting (ref-granny-a coat): stitched lines on a 4x4 diamond lattice, each diamond puffed.
    quilted: (x, y) => {
      const u = (x + y) / 32, v = (x - y + S) / 32
      const d = Math.min(1 - tri(u), 1 - tri(v))
      const puff = Math.min(tri(u + 0.5), tri(v + 0.5))
      const b = fabric.ripstop(x, y)[0] * (0.78 + 0.22 * puff) * (d < 0.06 ? 0.62 : 1)
      return [b, b, b]
    },
    // Horizontal down channels (ref-woman-b jacket): bright crowns, dark stitched seams.
    puffer: (x, y) => {
      const t = (y % 32) / 32
      const crown = Math.sin(Math.PI * t)
      const b = fabric.ripstop(x, y)[0] * (0.62 + 0.42 * Math.pow(crown, 0.6)) * (t < 0.04 || t > 0.96 ? 0.7 : 1)
      return [b, b, b]
    },
    // Floral print on a maroon ground (ref-granny-a headscarf): roses, small blue flowers and leaves, wrapped.
    headscarf: (() => {
      const r = rng(3)
      const flowers = Array.from({ length: 11 }, (_, i) => ({ x: r() * S, y: r() * S, s: 7 + r() * 9, c: i % 3 }))
      const leaves = Array.from({ length: 16 }, () => ({ x: r() * S, y: r() * S, a: r() * Math.PI }))
      const ground = hex(0x4c1a2c)
      const rose = [hex(0xc23a45), hex(0xe06a6e), hex(0x3c62a8)]
      return (x, y) => {
        let c = mix(ground, hex(0x301020), n3(x, y) * 0.5)
        for (const l of leaves) {
          const dx = ((x - l.x + S * 1.5) % S) - S / 2, dy = ((y - l.y + S * 1.5) % S) - S / 2
          const u = dx * Math.cos(l.a) + dy * Math.sin(l.a), v = -dx * Math.sin(l.a) + dy * Math.cos(l.a)
          if ((u * u) / 36 + (v * v) / 6 < 1) c = hex(0x3f7a3a)
        }
        for (const f of flowers) {
          const dx = ((x - f.x + S * 1.5) % S) - S / 2, dy = ((y - f.y + S * 1.5) % S) - S / 2
          const d = Math.hypot(dx, dy) / f.s
          if (d < 1) {
            const swirl = 0.75 + 0.25 * Math.cos(d * 9 + Math.atan2(dy, dx) * 2)
            c = rose[f.c].map((v) => v * swirl * (1 - 0.3 * d))
            if (d < 0.18) c = hex(0xf2c94c)
          }
        }
        return c.map((v) => v * grain(x, y))
      }
    })(),
    // Blue, white and thin red checks of the woven market tote (ref-granny-a).
    tote: (x, y) => {
      const band = (t) => (t % 32 < 9 ? 1 : t % 32 < 11 ? 0.35 : 0) + (t % 32 >= 20 && t % 32 < 22 ? 0.5 : 0)
      const red = (t) => t % 32 === 26 || t % 32 === 27
      const weave = (x + y) % 2 ? 0.95 : 1
      let c = hex(0xeef0f4)
      const b = Math.min(1, band(x) * 0.6 + band(y) * 0.6)
      c = mix(c, hex(0x2c4f9e), b)
      if (red(x) || red(y)) c = mix(c, hex(0xb5404a), 0.7)
      return c.map((v) => v * weave * (0.95 + 0.05 * n2(x, y)))
    },
    // String bag with a loaf and a cabbage (ref-granny-b): whole cell per bag face, not tiled.
    net: (x, y) => {
      let c = hex(0x8a6a45).map((v) => v * 0.55)
      const loaf = ((x - 44) / 30) ** 2 + ((y - 70) / 46) ** 2
      const cab = ((x - 88) / 34) ** 2 + ((y - 86) / 32) ** 2
      if (loaf < 1) c = mix(hex(0xd08c45), hex(0x8f5528), loaf * 0.8 + 0.2 * n1(x * 3, y * 3))
      if (cab < 1) c = mix(hex(0xbfd48c), hex(0x7f9a50), cab * 0.7 + 0.3 * tri((x + y) / 18))
      const m = Math.min(1 - tri((x + y) / 18), 1 - tri((x - y + S) / 18))
      if (m < 0.18) c = mix(c, hex(0xe0cc9c), 0.9)
      if (y < 10 || y > 118) c = hex(0xd8c192)
      return c
    },
    wool: (x, y) => {
      const b = 196 + 34 * (n1(x * 2, y * 2) - 0.5) + 18 * (n2(x * 4, y * 4) - 0.5)
      return [b, b, b]
    },
    // Twill diagonal for jeans and work trousers, neutral (tinted blue or charcoal).
    denim: (x, y) => {
      const d = ((x + y * 2) % 6) < 3 ? 1 : 0.86
      const b = 205 * d * (0.9 + 0.2 * n1(x * 4, y)) + (n2(x * 8, y * 8) > 0.92 ? 30 : 0)
      return [b, b, b]
    },
    hair: (x, y) => {
      const b = 190 * (0.75 + 0.35 * n1(x * 6, y)) * (0.9 + 0.1 * Math.sin((x * 2 * Math.PI * 24) / S + n3(x, y) * 6))
      return [b, b, b]
    },
    // Herringbone tweed for the flat cap (ref-police-b).
    tweed: (x, y) => {
      const col = Math.floor(x / 8) % 2
      const d = ((col ? x + y : x - y + S) % 4) < 2 ? 1 : 0.8
      const b = 200 * d * (0.85 + 0.3 * n2(x * 2, y * 2))
      return [b, b, b]
    },
    // Folded newspaper: masthead, columns of grey text lines and a picture block. Not tiled.
    newspaper: (x, y) => {
      let c = hex(0xe8e4da)
      if (y > 8 && y < 22 && x > 8 && x < 120) c = hex(0x2a2a2a)
      else if (y > 30 && y < 120) {
        const colX = x % 38
        if (colX > 4 && colX < 35 && y % 5 < 2) c = hex(0x8c8a86)
        if (x > 46 && x < 82 && y > 34 && y < 66) c = mix(hex(0x6a6a6a), hex(0x3a3a3a), n1(x * 2, y * 2))
      }
      return c
    },
    // Dark wool check for the grandmother's skirt (ref-granny-b).
    check: (x, y) => {
      let c = hex(0x2e2422)
      if (x % 32 < 3 || y % 32 < 3) c = hex(0x6a4a34)
      if ((x + 16) % 32 === 0 || (y + 16) % 32 === 0) c = hex(0x4a3a5a)
      return c.map((v) => v * grain(x, y))
    },
  }
}

/** Mean step across the wrap edges divided by the mean step between interior neighbours (about 1 = seamless). */
function seamRatio(px) {
  let edge = 0, inner = 0, ne = 0, ni = 0
  const lum = (x, y) => px(x, y).reduce((a, b) => a + b, 0) / 3
  for (let i = 0; i < S; i++) {
    edge += Math.abs(lum(S - 1, i) - lum(0, i)) + Math.abs(lum(i, S - 1) - lum(i, 0)); ne += 2
    for (const j of [31, 63, 95]) { inner += Math.abs(lum(j, i) - lum(j + 1, i)) + Math.abs(lum(i, j) - lum(i, j + 1)); ni += 2 }
  }
  return edge / ne / (inner / ni)
}

export async function makeCast(out, preview) {
  const sheet = join(here, '../assets-src/gameplay-v2/fabric-disguise.jpg')
  const fabric = {
    jersey: await swatch(sheet, 0, 0, 205, 1.3),
    leather: await swatch(sheet, 1, 0, 200, 1.6),
    twill: await swatch(sheet, 0, 1, 210, 2.2),
    ripstop: await swatch(sheet, 1, 1, 205, 1.6),
  }
  const paint = { ...fabric, ...painted(fabric) }
  const atlas = Buffer.alloc(512 * 512 * 3)
  const report = []
  cells.forEach((name, i) => {
    const ox = (i % 4) * S, oy = Math.floor(i / 4) * S
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const c = paint[name](x, y)
        const o = ((oy + y) * 512 + ox + x) * 3
        atlas[o] = clamp(c[0]); atlas[o + 1] = clamp(c[1]); atlas[o + 2] = clamp(c[2])
      }
    if (!['plain', 'net', 'newspaper'].includes(name)) report.push({ cell: name, seam: +seamRatio(paint[name]).toFixed(2) })
  })
  const img = sharp(atlas, { raw: { width: 512, height: 512, channels: 3 } })
  const webp = await img.clone().webp({ quality: 84, effort: 6 }).toBuffer()
  const avif = await img.clone().avif({ quality: 56, effort: 7 }).toBuffer()
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'cast.webp'), webp)
  if (avif.length < webp.length) writeFileSync(join(out, 'cast.avif'), avif)
  if (preview) {
    mkdirSync(preview, { recursive: true })
    await img.clone().png().toFile(join(preview, 'cast.png'))
    // 2x2 repeat of every tiling cell, to look at the seams.
    const tiles = Buffer.alloc(1024 * 1024 * 3)
    for (let y = 0; y < 1024; y++)
      for (let x = 0; x < 1024; x++) {
        const cx = Math.floor(x / 256), cy = Math.floor(y / 256)
        const sx = cx * S + (x % S), sy = cy * S + (y % S)
        for (let k = 0; k < 3; k++) tiles[(y * 1024 + x) * 3 + k] = atlas[(sy * 512 + sx) * 3 + k]
      }
    await sharp(tiles, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toFile(join(preview, 'cast-tiled.png'))
  }
  console.table(report)
  console.log('cast', { webp: webp.length, avif: avif.length })
  return report
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preview = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null
  await makeCast(join(here, '../src/skins/assets'), preview)
}
