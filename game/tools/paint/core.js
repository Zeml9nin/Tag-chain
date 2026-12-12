// Procedural painting helpers. Loaded into a headless Chromium page by tools/make-assets.mjs.
// Everything is generated from seeded noise and canvas drawing: no external image is used.
/* eslint-disable */
window.paint = {}
window.core = (() => {
  /** Seeded PRNG (mulberry32). */
  function rng(seed) {
    let a = seed | 0
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  /** Integer hash to [0,1). */
  function hash(n, seed = 0) {
    let h = Math.imul((n | 0) ^ Math.imul(seed + 1, 0x9e3779b1), 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const mix = (a, b, t) => a + (b - a) * t
  /** Periodic value noise on a px x py lattice. */
  function lattice(px, py, seed) {
    const r = rng(seed)
    const g = new Float32Array(px * py).map(() => r())
    return (x, y) => {
      const xi = Math.floor(x),
        yi = Math.floor(y)
      const xf = x - xi,
        yf = y - yi
      const u = xf * xf * (3 - 2 * xf),
        v = yf * yf * (3 - 2 * yf)
      const at = (i, j) => g[(((j % py) + py) % py) * px + (((i % px) + px) % px)]
      return mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v)
    }
  }
  /** Tileable fractal noise over a w x h image, values roughly in [0,1]. */
  function fbm(w, h, cx, cy, octaves, seed, gain = 0.5) {
    const out = new Float32Array(w * h)
    let amp = 1,
      total = 0
    for (let o = 0; o < octaves; o++) {
      const fx = cx << o,
        fy = cy << o
      const n = lattice(fx, fy, seed + o * 101)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) out[y * w + x] += amp * n((x / w) * fx, (y / h) * fy)
      total += amp
      amp *= gain
    }
    for (let i = 0; i < out.length; i++) out[i] /= total
    return out
  }
  /** Tileable cellular noise: distance to nearest and second nearest feature, and the cell id. */
  function worley(w, h, cx, cy, seed, jitter = 1) {
    const r = rng(seed)
    const pts = new Float32Array(cx * cy * 2).map(() => 0.5 + (r() - 0.5) * jitter)
    const f1 = new Float32Array(w * h),
      f2 = new Float32Array(w * h),
      id = new Int32Array(w * h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const gx = (x / w) * cx,
          gy = (y / h) * cy
        const ix = Math.floor(gx),
          iy = Math.floor(gy)
        let a = 9,
          b = 9,
          best = 0
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const i = (((ix + dx) % cx) + cx) % cx,
              j = (((iy + dy) % cy) + cy) % cy
            const k = j * cx + i
            const d = Math.hypot(gx - (ix + dx + pts[2 * k]), gy - (iy + dy + pts[2 * k + 1]))
            if (d < a) {
              b = a
              a = d
              best = k
            } else if (d < b) b = d
          }
        const i = y * w + x
        f1[i] = a
        f2[i] = b
        id[i] = best
      }
    return { f1, f2, id }
  }
  /** New canvas. */
  function canvas(w, h) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  /** Write every pixel of a region from fn(x, y, i) -> [r,g,b,a] in 0..1. */
  function pixels(ctx, x0, y0, w, h, fn) {
    const img = ctx.createImageData(w, h)
    const d = img.data
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const c = fn(x, y, i)
        d[4 * i] = c[0] * 255
        d[4 * i + 1] = c[1] * 255
        d[4 * i + 2] = c[2] * 255
        d[4 * i + 3] = (c[3] ?? 1) * 255
      }
    ctx.putImageData(img, x0, y0)
  }
  /** Modify the existing pixels of a region with fn(x, y, i, [r,g,b,a]) -> [r,g,b,a] in 0..1. */
  function shade(ctx, x0, y0, w, h, fn) {
    const img = ctx.getImageData(x0, y0, w, h)
    const d = img.data
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const c = fn(x, y, i, [d[4 * i] / 255, d[4 * i + 1] / 255, d[4 * i + 2] / 255, d[4 * i + 3] / 255])
        d[4 * i] = c[0] * 255
        d[4 * i + 1] = c[1] * 255
        d[4 * i + 2] = c[2] * 255
        d[4 * i + 3] = (c[3] ?? 1) * 255
      }
    ctx.putImageData(img, x0, y0)
  }
  /** Tangent-space normal map from a tileable height field. */
  function normal(height, w, h, strength) {
    const c = canvas(w, h)
    const at = (x, y) => height[(((y % h) + h) % h) * w + (((x % w) + w) % w)]
    pixels(c.getContext('2d'), 0, 0, w, h, (x, y) => {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const l = Math.hypot(dx, dy, 1)
      return [0.5 - (0.5 * dx) / l, 0.5 + (0.5 * dy) / l, 0.5 + 0.5 / l]
    })
    return c
  }
  /** Hex colour to [r,g,b] in 0..1. */
  function rgb(hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
  }
  /** CSS colour from [r,g,b] in 0..1 and alpha. */
  function css(c, a = 1) {
    return `rgba(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0},${a})`
  }
  /** Draw fn at the nine wrapped offsets so strokes tile across region edges. */
  function wrapped(ctx, x, y, w, h, fn) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) fn(x + ox, y + oy)
    ctx.restore()
  }
  return { rng, hash, smooth, mix, lattice, fbm, worley, canvas, pixels, shade, normal, rgb, css, wrapped }
})()
