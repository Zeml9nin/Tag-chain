// Character atlases. Regions wrap around capsules and spheres: u=0 is the -x side, 0.25 the back,
// 0.5 the +x side and 0.75 the front, so every wrapped region is tileable horizontally.
// Hoodie, cap and uniform are painted in their own colours (owner fabrics when present); the runner's jeans are
// neutral and tinted at runtime by the character colour. Cosmetic tints multiply over either.
/* eslint-disable */
;(() => {
  const { rng, hash, smooth, mix, fbm, canvas, pixels, shade, rgb, css } = window.core
  const P = window.layout.people

  /** Fabric: weave grain plus soft folds, multiplied into the region. */
  function fabric(ctx, [X, Y, w, h], seed, weave = 0.06, folds = 0.16, diagonal = false) {
    const f = fbm(w, h, 4, 6, 3, seed),
      g = fbm(w, h, 64, 64, 1, seed + 1)
    shade(ctx, X, Y, w, h, (x, y, i, c) => {
      const twill = diagonal ? ((x + y) % 4 < 2 ? 1 : 0.9) : (x + y) & 1 ? 1 : 0.96
      const k = (1 - folds / 2 + folds * f[i]) * (1 - weave / 2 + weave * g[i]) * twill
      return [c[0] * k, c[1] * k, c[2] * k, c[3]]
    })
  }
  /** Fill a region with an owner fabric swatch scaled to a square tile; whole tiles across keep the wrap seamless. */
  function swatch(ctx, [X, Y, w, h], img, tile) {
    const t = canvas(tile, tile)
    t.getContext('2d').drawImage(img, 0, 0, tile, tile)
    ctx.save()
    ctx.translate(X, Y)
    ctx.fillStyle = ctx.createPattern(t, 'repeat')
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }
  function fill(ctx, [X, Y, w, h], color) {
    ctx.fillStyle = typeof color === 'string' ? color : css(rgb(color))
    ctx.fillRect(X, Y, w, h)
  }
  function seam(ctx, X, Y, h, a = 0.35) {
    ctx.fillStyle = `rgba(0,0,0,${a})`
    ctx.fillRect(X - 1, Y, 2, h)
    ctx.fillStyle = `rgba(255,255,255,${a * 0.4})`
    ctx.fillRect(X + 1, Y, 1, h)
  }
  function stitch(ctx, x0, y0, x1, y1, a = 0.5) {
    ctx.save()
    ctx.setLineDash([3, 2])
    ctx.strokeStyle = `rgba(0,0,0,${a})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    ctx.restore()
  }
  /** Stylised digital camouflage in four colours, 4 px blocks, tileable. */
  function camo(ctx, [X, Y, w, h], seed) {
    const a = fbm(w, h, 6, 6, 3, seed),
      b = fbm(w, h, 10, 10, 2, seed + 5)
    const cols = [0x5c6342, 0x7b7f57, 0xa49c74, 0x3a3e2c].map(rgb)
    pixels(ctx, X, Y, w, h, (x, y) => {
      const i = (y & ~3) * w + (x & ~3)
      const n = a[i] * 0.7 + b[i] * 0.3
      return n < 0.42 ? cols[0] : n < 0.52 ? cols[1] : n < 0.6 ? cols[2] : cols[3]
    })
  }
  function rib(ctx, [X, Y, w, h], a = 0.18) {
    for (let x = X; x < X + w; x += 3) {
      ctx.fillStyle = `rgba(0,0,0,${a})`
      ctx.fillRect(x, Y, 1, h)
    }
  }
  function skin(ctx, region, tone) {
    const [X, Y, w, h] = region
    const n = fbm(w, h, 4, 4, 3, 7)
    const c = rgb(tone)
    pixels(ctx, X, Y, w, h, (x, y, i) => c.map((v) => v * (0.94 + 0.1 * n[i])))
  }
  /** Sphere head: hair at the back and top, face at the front (x = 0.75 w). */
  function head(ctx, [X, Y, w, h], tone, hair, hairline, stubble) {
    skin(ctx, [X, Y, w, h], tone)
    const n = fbm(w, h, 32, 8, 3, 9)
    const hc = rgb(hair)
    shade(ctx, X, Y, w, h, (x, y, i, c) => {
      const u = x / w
      const front = Math.cos((u - 0.75) * Math.PI * 2) // 1 at the face, -1 at the back
      const line = h * mix(0.62, hairline, smooth(-0.2, 0.7, front)) + (n[i] - 0.5) * 8
      const isHair = y < line
      if (isHair) return hc.map((v) => v * (0.75 + 0.5 * n[i]))
      let k = 1
      if (stubble) k = 1 - 0.12 * smooth(0.1, 0.6, front) * smooth(h * 0.6, h * 0.75, y) * (0.6 + 0.4 * n[i])
      return [c[0] * k, c[1] * k * 0.98, c[2] * k * 0.97, 1]
    })
    const fx = X + 0.75 * w
    // Ears on both sides.
    for (const ex of [X + 2, X + w / 2, X + w - 2]) {
      ctx.fillStyle = css(rgb(tone).map((v) => v * 0.88))
      ctx.beginPath()
      ctx.ellipse(ex, Y + h * 0.55, 6, 11, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = css(hc.map((v) => v * 0.9))
    for (const s of [-1, 1]) ctx.fillRect(fx + s * 15 - 9, Y + h * 0.43, 18, 3)
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#f2eee6'
      ctx.beginPath()
      ctx.ellipse(fx + s * 15, Y + h * 0.5, 6, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#3a2a1e'
      ctx.beginPath()
      ctx.arc(fx + s * 15, Y + h * 0.5, 2.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(120,60,40,0.25)'
    ctx.fillRect(fx - 3, Y + h * 0.52, 6, h * 0.14)
    ctx.fillStyle = 'rgba(140,60,50,0.55)'
    ctx.fillRect(fx - 9, Y + h * 0.74, 18, 3)
    const g = ctx.createLinearGradient(0, Y + h * 0.82, 0, Y + h)
    g.addColorStop(0, 'rgba(60,30,20,0)')
    g.addColorStop(1, 'rgba(60,30,20,0.3)')
    ctx.fillStyle = g
    ctx.fillRect(X, Y + h * 0.82, w, h * 0.18)
  }
  /** Cap crown: six panels meet at the button on top. */
  function crown(ctx, [X, Y, w, h], seed) {
    fabric(ctx, [X, Y, w, h], seed, 0.08, 0.12, true)
    for (let k = 0; k < 6; k++) seam(ctx, X + (k * w) / 6 + 1, Y, h, 0.3)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(X, Y, w, 5)
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.beginPath()
      ctx.arc(X + ((k + 0.5) * w) / 6, Y + h * 0.35, 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(X, Y + h - 6, w, 6)
  }
  function brim(ctx, [X, Y, w, h], seed) {
    fabric(ctx, [X, Y, w, h], seed, 0.08, 0.08, true)
    for (let k = 1; k <= 6; k++) stitch(ctx, X, Y + k * 8, X + w, Y + k * 8, 0.35)
  }

  /** Runner: navy hoodie, pink cap, neutral jeans (tinted at runtime), white trainers with pink accents. */
  window.paint.runner = () => {
    const c = canvas(P.size, P.size)
    const ctx = c.getContext('2d')
    const light = 0xdedad3
    const knit = window.src?.hoodie
    for (const k of ['torso', 'sleeve', 'hood']) knit ? swatch(ctx, P[k], knit, 128) : fill(ctx, P[k], 0x2a3768)
    const folds = knit ? 0.5 : 1
    fabric(ctx, P.torso, 201, 0.07 * folds, 0.2 * folds)
    fabric(ctx, P.sleeve, 202, 0.07 * folds, 0.26 * folds)
    fabric(ctx, P.hood, 203, 0.07 * folds, 0.2 * folds)
    const [tx, ty, tw, th] = P.torso
    seam(ctx, tx + 1, ty, th)
    seam(ctx, tx + tw / 2, ty, th)
    // Kangaroo pocket on the front.
    const fx = tx + 0.75 * tw
    ctx.fillStyle = 'rgba(0,0,0,0.1)'
    ctx.beginPath()
    ctx.moveTo(fx - 40, ty + th * 0.56)
    ctx.lineTo(fx + 40, ty + th * 0.56)
    ctx.lineTo(fx + 56, ty + th * 0.86)
    ctx.lineTo(fx - 56, ty + th * 0.86)
    ctx.fill()
    stitch(ctx, fx - 40, ty + th * 0.56 + 3, fx + 40, ty + th * 0.56 + 3)
    stitch(ctx, fx - 40, ty + th * 0.56, fx - 56, ty + th * 0.86)
    stitch(ctx, fx + 40, ty + th * 0.56, fx + 56, ty + th * 0.86)
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.fillRect(fx - 40, ty + th * 0.56, 80, 3)
    // Drawstrings.
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#f4f1ea'
      ctx.fillRect(fx + s * 12 - 1.5, ty + 4, 3, th * 0.28)
      ctx.fillStyle = '#c8c4bb'
      ctx.fillRect(fx + s * 12 - 2, ty + th * 0.28, 4, 8)
    }
    // Hood drape on the back and the neckline.
    const bx = tx + 0.25 * tw
    const g = ctx.createRadialGradient(bx, ty, 10, bx, ty, 70)
    g.addColorStop(0, 'rgba(0,0,0,0.35)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(tx, ty, tw, 70)
    rib(ctx, [tx, ty + th - 20, tw, 20])
    const [sx, sy, sw, sh] = P.sleeve
    rib(ctx, [sx, sy + sh - 18, sw, 18])
    seam(ctx, sx + sw * 0.25, sy, sh, 0.25)
    const [hx, hy, hw, hh] = P.hood
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(hx + hw / 2 - 1, hy, 2, hh)
    // Jeans: twill, side seams with stitching, fading on the front of the thighs.
    fill(ctx, P.pants, 0xc6cdd8)
    fill(ctx, P.pelvis, 0xc6cdd8)
    fabric(ctx, P.pants, 204, 0.12, 0.22, true)
    fabric(ctx, P.pelvis, 205, 0.12, 0.16, true)
    const [px, py, pw, ph] = P.pants
    shade(ctx, px, py, pw, ph, (x, y, i, q) => {
      const front = Math.max(0, Math.cos((x / pw - 0.75) * Math.PI * 2))
      const k = 1 + 0.18 * front * front * smooth(0, ph * 0.5, y)
      return [q[0] * k, q[1] * k, q[2] * k, 1]
    })
    for (const sx2 of [px + 1, px + pw / 2]) {
      seam(ctx, sx2, py, ph, 0.3)
      stitch(ctx, sx2 + 4, py, sx2 + 4, py + ph, 0.45)
    }
    const [vx, vy, vw, vh] = P.pelvis
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(vx, vy + 14, vw, 2)
    for (const s of [-1, 1]) {
      const cx = vx + 0.25 * vw + s * 17
      stitch(ctx, cx - 12, vy + 40, cx + 12, vy + 40)
      stitch(ctx, cx - 12, vy + 40, cx - 10, vy + 74)
      stitch(ctx, cx + 12, vy + 40, cx + 10, vy + 74)
      stitch(ctx, cx - 10, vy + 74, cx, vy + 82)
      stitch(ctx, cx + 10, vy + 74, cx, vy + 82)
    }
    stitch(ctx, vx + 0.75 * vw, vy + 16, vx + 0.75 * vw, vy + 60, 0.55)
    skin(ctx, P.skin, 0xe5ad86)
    head(ctx, P.head, 0xe5ad86, 0x3b2a1e, 0.28, false)
    const twill = window.src?.cap
    for (const k of ['cap', 'brim']) twill ? swatch(ctx, P[k], twill, 128) : fill(ctx, P[k], 0xe2639a)
    crown(ctx, P.cap, 206)
    brim(ctx, P.brim, 207)
    // Trainers.
    const [ox, oy, ow, oh] = P.shoe
    fill(ctx, P.shoe, 0xf2f0ea)
    fabric(ctx, P.shoe, 208, 0.04, 0.1)
    ctx.fillStyle = '#b9b6ae'
    ctx.fillRect(ox, oy + oh - 14, ow, 14)
    ctx.fillStyle = '#8f8c86'
    ctx.fillRect(ox, oy + oh - 4, ow, 4)
    ctx.fillStyle = '#e0408e'
    ctx.fillRect(ox, oy + oh - 20, ow, 4)
    for (let k = 0; k < 5; k++) stitch(ctx, ox + 0.6 * ow, oy + 6 + k * 6, ox + 0.9 * ow, oy + 6 + k * 6, 0.6)
    return { runner: c }
  }

  /** Chaser: stylised pixel-pattern uniform and cap, coyote boots, one small blue-yellow sleeve patch. */
  window.paint.chaser = () => {
    const c = canvas(P.size, P.size)
    const ctx = c.getContext('2d')
    for (const [k, s] of [['torso', 301], ['sleeve', 302], ['hood', 303], ['pants', 304], ['pelvis', 305], ['cap', 306], ['brim', 307]]) {
      const tile = k === 'pants' ? 256 : 128
      if (window.src?.pixel) swatch(ctx, P[k], window.src.pixel, tile)
      else camo(ctx, P[k], s)
      fabric(ctx, P[k], s + 50, 0.06, k === 'pants' || k === 'torso' ? 0.2 : 0.15)
    }
    const [tx, ty, tw, th] = P.torso
    seam(ctx, tx + 1, ty, th)
    seam(ctx, tx + tw / 2, ty, th)
    const fx = tx + 0.75 * tw
    // Front zip, chest pockets with flaps, collar shadow.
    ctx.fillStyle = 'rgba(25,25,20,0.7)'
    ctx.fillRect(fx - 2, ty, 4, th)
    for (let y = ty; y < ty + th; y += 4) {
      ctx.fillStyle = 'rgba(160,160,150,0.5)'
      ctx.fillRect(fx - 3, y, 6, 1)
    }
    for (const s of [-1, 1]) {
      const px = fx + s * 38
      ctx.fillStyle = 'rgba(0,0,0,0.14)'
      ctx.fillRect(px - 22, ty + 46, 44, 50)
      stitch(ctx, px - 22, ty + 46, px - 22, ty + 96)
      stitch(ctx, px + 22, ty + 46, px + 22, ty + 96)
      stitch(ctx, px - 22, ty + 96, px + 22, ty + 96)
      ctx.fillStyle = 'rgba(0,0,0,0.3)'
      ctx.fillRect(px - 24, ty + 58, 48, 3)
    }
    const g = ctx.createLinearGradient(0, ty, 0, ty + 30)
    g.addColorStop(0, 'rgba(0,0,0,0.4)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(tx, ty, tw, 30)
    stitch(ctx, tx, ty + 34, tx + tw * 0.5, ty + 34, 0.4)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(tx, ty + th - 10, tw, 3)
    const [sx, sy, sw, sh] = P.sleeve
    seam(ctx, sx + sw * 0.25, sy, sh, 0.25)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(sx, sy + sh - 14, sw, 3)
    // Cargo pockets on the outer thighs (top half of the trousers region).
    const [px, py, pw, ph] = P.pants
    for (const cx of [px + 1, px + pw / 2]) seam(ctx, cx, py, ph, 0.3)
    for (const cx of [px + 26, px + pw / 2 + 26]) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)'
      ctx.fillRect(cx - 18, py + 18, 36, 40)
      ctx.fillStyle = 'rgba(0,0,0,0.3)'
      ctx.fillRect(cx - 20, py + 26, 40, 3)
      stitch(ctx, cx - 18, py + 58, cx + 18, py + 58)
    }
    const [vx, vy, vw] = P.pelvis
    ctx.fillStyle = '#4a4a34'
    ctx.fillRect(vx, vy, vw, 16)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(vx, vy + 16, vw, 2)
    ctx.fillStyle = '#25251e'
    ctx.fillRect(vx + 0.75 * vw - 9, vy + 2, 18, 12)
    // The sleeve patch: blue over yellow, stitched border (owner decision, see docs/concept.md).
    const [ax, ay, aw, ah] = P.patch
    fill(ctx, [ax, ay, aw, ah / 2], 0x2a62c9)
    fill(ctx, [ax, ay + ah / 2, aw, ah / 2], 0xf0c534)
    fabric(ctx, P.patch, 310, 0.1, 0.06)
    ctx.strokeStyle = '#3d3f2c'
    ctx.lineWidth = 5
    ctx.strokeRect(ax + 2.5, ay + 2.5, aw - 5, ah - 5)
    stitch(ctx, ax + 6, ay + 6, ax + aw - 6, ay + 6, 0.6)
    stitch(ctx, ax + 6, ay + ah - 6, ax + aw - 6, ay + ah - 6, 0.6)
    skin(ctx, P.skin, 0xd9a07a)
    head(ctx, P.head, 0xd9a07a, 0x2a2018, 0.3, true)
    crown(ctx, P.cap, 320)
    brim(ctx, P.brim, 321)
    // Leather boots.
    const [ox, oy, ow, oh] = P.shoe
    const n = fbm(ow, oh, 8, 4, 3, 330)
    pixels(ctx, ox, oy, ow, oh, (x, y, i) => {
      const v = 0.42 + 0.12 * n[i] + (y < 6 ? 0.05 : 0)
      return [v * 1.12, v * 0.92, v * 0.68]
    })
    ctx.fillStyle = '#2a2520'
    ctx.fillRect(ox, oy + oh - 12, ow, 12)
    for (let k = 0; k < 7; k++) {
      ctx.fillStyle = 'rgba(120,115,100,0.6)'
      ctx.fillRect(ox + 0.62 * ow, oy + 4 + k * 6, 0.26 * ow, 1.5)
    }
    return { chaser: c }
  }
})()
