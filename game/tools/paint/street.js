// Kyiv street textures: asphalt, granite paving, facade atlas, props atlas and skyline layers.
/* eslint-disable */
;(() => {
  const { rng, hash, smooth, mix, fbm, worley, canvas, pixels, shade, normal, rgb, css, wrapped } = window.core
  const L = window.layout

  /** 512 px = 4 m of road. */
  window.paint.asphalt = () => {
    const S = 512
    const big = fbm(S, S, 3, 3, 4, 11),
      mid = fbm(S, S, 24, 24, 3, 12),
      w = worley(S, S, 128, 128, 13)
    const height = new Float32Array(S * S)
    const map = canvas(S, S)
    const ctx = map.getContext('2d')
    pixels(ctx, 0, 0, S, S, (x, y, i) => {
      const edge = w.f2[i] - w.f1[i]
      const stone = smooth(0.03, 0.16, edge)
      const tone = hash(w.id[i], 7)
      const grain = hash(x * 7 + y * 7919, 3)
      let v = 0.22 + 0.06 * mid[i] + stone * (tone - 0.45) * 0.08 - (1 - stone) * 0.025 + (grain - 0.5) * 0.05
      v *= 0.78 + 0.36 * big[i]
      if (tone > 0.96 && stone > 0.5) v += 0.05
      height[i] = stone * (0.45 + 0.55 * tone) + 0.3 * mid[i]
      return [v * 1.03, v, v * 0.96]
    })
    // Sealed cracks: thin dark tar lines that wrap across the edges.
    const r = rng(21)
    ctx.lineCap = 'round'
    for (let k = 0; k < 2; k++) {
      let x = r() * S,
        y = r() * S,
        a = r() * Math.PI * 2
      const pts = [[x, y]]
      for (let s = 0; s < 26; s++) {
        a += (r() - 0.5) * 0.9
        x += Math.cos(a) * 9
        y += Math.sin(a) * 9
        pts.push([x, y])
      }
      wrapped(ctx, 0, 0, S, S, (ox, oy) => {
        ctx.strokeStyle = 'rgba(14,14,16,0.75)'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        pts.forEach(([px, py], j) => (j ? ctx.lineTo(px + ox, py + oy) : ctx.moveTo(px + ox, py + oy)))
        ctx.stroke()
        ctx.strokeStyle = 'rgba(30,30,32,0.35)'
        ctx.lineWidth = 4
        ctx.stroke()
      })
    }
    return { asphalt: map, asphalt_n: normal(height, S, S, 2.2) }
  }

  /** 512 px = 2.4 m of granite slab paving, slabs 0.6 x 0.3 m in running bond. */
  window.paint.paving = () => {
    const S = 512
    const dirt = fbm(S, S, 4, 4, 4, 31),
      fine = fbm(S, S, 64, 64, 2, 32)
    const height = new Float32Array(S * S)
    const map = canvas(S, S)
    pixels(map.getContext('2d'), 0, 0, S, S, (x, y, i) => {
      const row = y >> 6
      const off = row & 1 ? 64 : 0
      const sx = (x + off) % S
      const col = sx >> 7
      const lx = sx & 127,
        ly = y & 63
      const e = Math.min(lx, 127 - lx, ly, 63 - ly)
      const slab = row * 4 + col
      const bevel = smooth(1.2, 4.5, e)
      const t = hash(slab, 5)
      const speck = hash((x >> 1) * 977 + (y >> 1) * 7333, 6)
      let c = [0.6 + 0.06 * t, 0.53 + 0.04 * t, 0.5 + 0.03 * t]
      if (t > 0.72) c = [0.56, 0.55, 0.54]
      const k = speck < 0.1 ? 0.55 : speck > 0.93 ? 1.18 : speck > 0.8 ? 1.06 : 1
      const d = 0.8 + 0.28 * dirt[i] - 0.06 * fine[i]
      const g = bevel < 0.05 ? 0.35 : 0.72 + 0.28 * bevel
      height[i] = bevel * (0.92 + 0.08 * fine[i])
      return c.map((v) => Math.min(1, v * k * d * g))
    })
    return { paving: map, paving_n: normal(height, S, S, 1.6) }
  }

  const styles = [
    { wall: 0xd9c6a0, trim: 0xf0e6d0, base: 0x6b3a31, sign: 'КАВ’ЯРНЯ', ink: 0xeac66c, head: 'tri', balcony: false },
    { wall: 0xcc9c76, trim: 0xf2e5cd, base: 0x544640, sign: 'КНИГАРНЯ', ink: 0xf4efe2, head: 'flat', balcony: true },
    { wall: 0xc6bfb1, trim: 0xefebe2, base: 0x763b2f, sign: 'АПТЕКА', ink: 0x86d694, head: 'arch', balcony: false },
    { wall: 0xd4a690, trim: 0xf5eadc, base: 0x4c4440, sign: 'КВІТИ', ink: 0xf8dbe5, head: 'flat', balcony: false },
  ]
  function glass(ctx, x, y, w, h, seed, warm) {
    const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h)
    if (warm) {
      g.addColorStop(0, '#6f7d8a')
      g.addColorStop(0.35, '#3c3631')
      g.addColorStop(1, '#6a5340')
    } else {
      g.addColorStop(0, '#a9bccc')
      g.addColorStop(0.3, '#62778c')
      g.addColorStop(1, '#27313c')
    }
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    const r = rng(seed)
    if (!warm && r() < 0.45) {
      // Curtain inside.
      ctx.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 30},${170 + r() * 30},0.55)`
      ctx.fillRect(x + (r() < 0.5 ? 0 : w * 0.55), y + h * 0.05, w * 0.45, h * 0.95)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.13)'
    ctx.beginPath()
    ctx.moveTo(x + w * 0.15, y)
    ctx.lineTo(x + w * 0.45, y)
    ctx.lineTo(x + w * 0.05, y + h)
    ctx.lineTo(x, y + h)
    ctx.lineTo(x, y + h * 0.6)
    ctx.fill()
  }
  function shadowBelow(ctx, x, y, w, h, a) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, `rgba(20,16,12,${a})`)
    g.addColorStop(1, 'rgba(20,16,12,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }
  function floor(ctx, X, Y, s, seed) {
    const W = 512,
      H = 160,
      m = W / 12
    const wall = rgb(s.wall),
      trim = rgb(s.trim)
    ctx.fillStyle = css(wall)
    ctx.fillRect(X, Y, W, H)
    for (let b = 0; b <= 3; b++) {
      // Pilasters at bay edges, half width on the building edges.
      const px = X + (b * W) / 3
      ctx.fillStyle = css(wall.map((v) => v * 1.05))
      ctx.fillRect(px - 9, Y, 18, H)
      ctx.fillStyle = 'rgba(30,20,10,0.16)'
      ctx.fillRect(px + 9, Y, 4, H)
    }
    ctx.fillStyle = css(trim)
    ctx.fillRect(X, Y + H - 8, W, 8)
    shadowBelow(ctx, X, Y, W, 7, 0.22)
    for (let b = 0; b < 3; b++) {
      const cx = X + (b + 0.5) * (W / 3)
      const ww = 1.5 * m,
        wh = 2.1 * m
      const wx = cx - ww / 2,
        wy = Y + H - 0.95 * m - wh
      ctx.fillStyle = css(trim)
      ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 14)
      ctx.fillStyle = 'rgba(40,30,20,0.18)'
      ctx.fillRect(wx - 8, wy + wh + 6, ww + 16, 2)
      if (s.head === 'tri') {
        ctx.fillStyle = css(trim)
        ctx.beginPath()
        ctx.moveTo(wx - 14, wy - 10)
        ctx.lineTo(cx, wy - 28)
        ctx.lineTo(wx + ww + 14, wy - 10)
        ctx.fill()
        shadowBelow(ctx, wx - 14, wy - 10, ww + 28, 5, 0.35)
      } else if (s.head === 'arch') {
        ctx.fillStyle = css(trim)
        ctx.beginPath()
        ctx.ellipse(cx, wy - 6, ww / 2 + 10, 16, 0, Math.PI, 0)
        ctx.fill()
      } else {
        ctx.fillStyle = css(trim.map((v) => v * 1.02))
        ctx.fillRect(wx - 14, wy - 18, ww + 28, 9)
        shadowBelow(ctx, wx - 14, wy - 9, ww + 28, 6, 0.4)
      }
      glass(ctx, wx, wy, ww, wh, seed * 7 + b, false)
      // Reveal shadow, frame, mullion and transom.
      ctx.fillStyle = 'rgba(15,15,20,0.45)'
      ctx.fillRect(wx, wy, ww, 7)
      ctx.fillRect(wx, wy, 5, wh)
      ctx.strokeStyle = '#e9e4da'
      ctx.lineWidth = 3
      ctx.strokeRect(wx + 1.5, wy + 1.5, ww - 3, wh - 3)
      ctx.beginPath()
      ctx.moveTo(cx, wy)
      ctx.lineTo(cx, wy + wh)
      ctx.moveTo(wx, wy + wh * 0.32)
      ctx.lineTo(wx + ww, wy + wh * 0.32)
      ctx.stroke()
      // Sill and its shadow.
      ctx.fillStyle = css(trim.map((v) => v * 1.03))
      ctx.fillRect(wx - 10, wy + wh + 1, ww + 20, 6)
      shadowBelow(ctx, wx - 10, wy + wh + 7, ww + 20, 10, 0.32)
      if (s.balcony && b === 1) {
        ctx.fillStyle = css(trim)
        ctx.fillRect(wx - 22, wy + wh * 0.55, ww + 44, 5)
        for (let k = 0; k <= 12; k++) {
          const bx = wx - 20 + ((ww + 40) * k) / 12
          ctx.fillStyle = css(trim.map((v) => v * 0.97))
          ctx.fillRect(bx - 2.5, wy + wh * 0.55 + 5, 5, wh * 0.45)
          ctx.fillStyle = 'rgba(30,20,10,0.25)'
          ctx.fillRect(bx + 2.5, wy + wh * 0.55 + 5, 2, wh * 0.45)
        }
        ctx.fillStyle = css(trim)
        ctx.fillRect(wx - 24, wy + wh + 1, ww + 48, 9)
        shadowBelow(ctx, wx - 24, wy + wh + 10, ww + 48, 14, 0.45)
      }
    }
  }
  function ground(ctx, X, Y, s, seed) {
    const W = 512,
      H = 192,
      m = W / 12
    const wall = rgb(s.wall).map((v) => v * 0.93),
      base = rgb(s.base)
    ctx.fillStyle = css(wall)
    ctx.fillRect(X, Y, W, H)
    for (let y = Y + 44; y < Y + H - 24; y += 19) {
      ctx.fillStyle = 'rgba(30,20,10,0.22)'
      ctx.fillRect(X, y, W, 2)
      ctx.fillStyle = 'rgba(255,250,240,0.12)'
      ctx.fillRect(X, y + 2, W, 1)
    }
    // Sign band.
    ctx.fillStyle = '#1d2427'
    ctx.fillRect(X + 18, Y + 10, W - 36, 30)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(X + 18, Y + 10, W - 36, 3)
    ctx.font = '700 22px Inter, Arial, sans-serif'
    ctx.letterSpacing = '6px'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = css(rgb(s.ink))
    ctx.fillText(s.sign, X + W / 2, Y + 26)
    shadowBelow(ctx, X + 18, Y + 40, W - 36, 8, 0.35)
    for (let b = 0; b < 3; b++) {
      const cx = X + (b + 0.5) * (W / 3)
      const door = b === 1
      const ww = (door ? 1.7 : 2.9) * m
      const wx = cx - ww / 2,
        wy = Y + 52,
        wh = H - 24 - 52 - (door ? 0 : 10)
      ctx.fillStyle = '#2b2520'
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12)
      glass(ctx, wx, wy, ww, wh, seed * 13 + b, true)
      ctx.strokeStyle = '#3a3027'
      ctx.lineWidth = 4
      ctx.strokeRect(wx, wy, ww, wh)
      if (door) {
        ctx.beginPath()
        ctx.moveTo(cx, wy)
        ctx.lineTo(cx, wy + wh)
        ctx.stroke()
        ctx.fillStyle = '#c9a85a'
        ctx.fillRect(cx - 10, wy + wh * 0.5, 4, 16)
        ctx.fillRect(cx + 6, wy + wh * 0.5, 4, 16)
      } else {
        ctx.beginPath()
        ctx.moveTo(wx, wy + wh * 0.22)
        ctx.lineTo(wx + ww, wy + wh * 0.22)
        ctx.stroke()
        ctx.fillStyle = 'rgba(255,214,150,0.25)'
        ctx.fillRect(wx + 4, wy + wh * 0.6, ww - 8, wh * 0.4 - 4)
      }
    }
    // Polished granite plinth.
    const r = rng(seed)
    ctx.fillStyle = css(base)
    ctx.fillRect(X, Y + H - 24, W, 24)
    for (let k = 0; k < 500; k++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,230,220,0.18)'
      ctx.fillRect(X + r() * W, Y + H - 24 + r() * 24, 1.5, 1.5)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(X, Y + H - 24, W, 2)
  }
  function cornice(ctx, X, Y, s) {
    const W = 512
    const wall = rgb(s.wall),
      trim = rgb(s.trim)
    ctx.fillStyle = css(wall)
    ctx.fillRect(X, Y, W, 96)
    ctx.fillStyle = css(trim)
    ctx.fillRect(X, Y, W, 7)
    shadowBelow(ctx, X, Y + 7, W, 6, 0.25)
    const g = ctx.createLinearGradient(0, Y + 28, 0, Y + 52)
    g.addColorStop(0, css(trim.map((v) => v * 1.04)))
    g.addColorStop(1, css(trim.map((v) => v * 0.78)))
    ctx.fillStyle = g
    ctx.fillRect(X, Y + 28, W, 24)
    for (let x = X + 3; x < X + W; x += 12) {
      ctx.fillStyle = css(trim.map((v) => v * 0.92))
      ctx.fillRect(x, Y + 52, 7, 8)
      ctx.fillStyle = 'rgba(20,15,10,0.45)'
      ctx.fillRect(x + 7, Y + 52, 5, 8)
    }
    shadowBelow(ctx, X, Y + 60, W, 20, 0.45)
    for (let x = X + 32; x < X + W; x += 64) {
      const rg = ctx.createRadialGradient(x - 2, Y + 73, 1, x, Y + 75, 9)
      rg.addColorStop(0, css(trim))
      rg.addColorStop(1, css(trim.map((v) => v * 0.7)))
      ctx.fillStyle = rg
      ctx.beginPath()
      ctx.arc(x, Y + 75, 8, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = css(trim)
    ctx.fillRect(X, Y + 89, W, 7)
  }
  /** Plaster grain, blotches and rain streaks over a region; periodic so stacked floors tile. */
  function weather(ctx, X, Y, w, h, seed, amount = 1) {
    const blot = fbm(w, h, 4, Math.max(1, h >> 6), 4, seed),
      streak = fbm(w, h, 48, Math.max(2, h >> 6), 3, seed + 9),
      grain = fbm(w, h, 128, Math.max(2, h >> 2), 1, seed + 3)
    shade(ctx, X, Y, w, h, (x, y, i, c) => {
      const k =
        (0.9 + 0.18 * blot[i] + 0.08 * (grain[i] - 0.5)) * (1 - amount * 0.09 * smooth(0.6, 0.9, streak[i]) * smooth(0, h * 0.5, y + h * 0.2))
      return [c[0] * k, c[1] * k * 0.995, c[2] * k * 0.985, c[3]]
    })
  }
  function brick(ctx, [X, Y, w, h]) {
    const n = fbm(w, h, 8, 2, 3, 71)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const row = Math.floor(y / 8)
      const sx = (x + (row & 1 ? 8 : 0)) % w
      const id = row * 64 + (sx >> 4)
      const mortar = (y & 7) < 1.5 || (sx & 15) < 1.5
      const t = hash(id, 4)
      const c = mortar ? [0.6, 0.57, 0.52] : [0.52 + 0.12 * t, 0.27 + 0.06 * t, 0.2 + 0.04 * t]
      const k = 0.82 + 0.3 * n[i]
      return c.map((v) => v * k)
    })
  }
  function plaster(ctx, [X, Y, w, h]) {
    ctx.fillStyle = css(rgb(0xcfc4b0))
    ctx.fillRect(X, Y, w, h)
    weather(ctx, X, Y, w, h, 81, 1.4)
  }

  /** One cell of the owner's 4x4 facade sheet, inset past the black grid lines. */
  function cell(img, row, col, x0 = 0, y0 = 0, x1 = 1, y1 = 1) {
    const n = img.width / 4,
      pad = n * 0.02,
      w = n - 2 * pad
    return [col * n + pad + x0 * w, row * n + pad + y0 * w, (x1 - x0) * w, (y1 - y0) * w]
  }
  /** Draw a sheet crop into a rectangle, optionally mirrored, optionally with feathered edges. */
  function put(ctx, img, crop, x, y, w, h, { flip = false, feather = 0, tint = null } = {}) {
    const t = canvas(Math.ceil(w), Math.ceil(h))
    const g = t.getContext('2d')
    if (flip) {
      g.translate(t.width, 0)
      g.scale(-1, 1)
    }
    g.drawImage(img, ...crop, 0, 0, t.width, t.height)
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (tint) {
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = tint
      g.fillRect(0, 0, t.width, t.height)
    }
    if (feather) {
      const m = canvas(t.width, t.height)
      const mg = m.getContext('2d')
      mg.filter = `blur(${feather / 2}px)`
      mg.fillStyle = '#fff'
      mg.fillRect(feather, feather, t.width - 2 * feather, t.height - 2 * feather)
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(m, 0, 0)
    }
    ctx.drawImage(t, x, y)
  }
  /** Facade styles composed from the owner's facade sheet: wall, windows, balcony, cornice, shopfronts. */
  function ownerFacades(img) {
    const F = L.facades
    const c = canvas(F.size, F.size)
    const ctx = c.getContext('2d')
    const walls = [cell(img, 0, 0), cell(img, 0, 3), cell(img, 2, 3), cell(img, 0, 0)]
    const tints = [null, null, null, '#f3d2c4']
    const windows = [cell(img, 1, 0, 0.12, 0.06, 0.88, 0.96), cell(img, 1, 1, 0.12, 0.02, 0.88, 0.96)]
    const balcony = cell(img, 2, 0, 0.0, 0.02, 1, 0.98)
    const shops = [cell(img, 3, 1), cell(img, 1, 2), cell(img, 1, 3)]
    const ground = [[0, 1, 0], [2, 1, 0], [0, 1, 2], [0, 0, 1]]
    const cornice = cell(img, 2, 1, 0, 0.06, 1, 0.66)
    const bay = F.width / 3
    for (let k = 0; k < 4; k++) {
      const [X, Y] = F.styles[k]
      const tint = tints[k]
      // Mirrored wall tiles: neighbouring edges are copies of each other, so no seam shows.
      for (const [y, h] of [[Y, F.cornice], [Y + F.cornice, F.floor], [Y + F.cornice + F.floor, F.ground]])
        for (let b = 0; b < 3; b++) put(ctx, img, walls[k], X + b * bay, y, bay + 1, h, { flip: b === 1, tint })
      put(ctx, img, cornice, X, Y, bay + 1, F.cornice, { tint })
      put(ctx, img, cornice, X + bay, Y, bay + 1, F.cornice, { flip: true, tint })
      put(ctx, img, cornice, X + 2 * bay, Y, bay + 1, F.cornice, { tint })
      for (let b = 0; b < 3; b++) {
        const balc = k === 1 && b === 1
        const w = balc ? 150 : 104,
          h = balc ? 150 : 140
        put(ctx, img, balc ? balcony : windows[k % 2], X + b * bay + (bay - w) / 2, Y + F.cornice + F.floor - h - 6, w, h, { feather: 6, tint })
      }
      ctx.fillStyle = 'rgba(30,24,18,0.35)'
      ctx.fillRect(X, Y + F.cornice + F.floor - 6, F.width, 6)
      for (let b = 0; b < 3; b++)
        put(ctx, img, shops[ground[k][b]], X + b * bay + 4, Y + F.cornice + F.floor + 4, bay - 8, F.ground - 4, { feather: 3, tint })
    }
    const [bx, by, bw, bh] = F.brick
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) put(ctx, img, cell(img, 0, 1, 0, 0.1, 1, 0.35), bx + (i * bw) / 2, by + (j * bh) / 2, bw / 2, bh / 2, { flip: i === 1 })
    put(ctx, img, cell(img, 2, 3, 0, 0.3, 1, 0.55), ...F.plaster)
    return { facades: c }
  }

  /** Four facade styles (cornice, floor, ground bands), brick and plaster side walls. */
  window.paint.facades = () => {
    if (window.src?.facade) return ownerFacades(window.src.facade)
    const F = L.facades
    const c = canvas(F.size, F.size)
    const ctx = c.getContext('2d')
    styles.forEach((s, k) => {
      const [X, Y] = F.styles[k]
      cornice(ctx, X, Y, s)
      floor(ctx, X, Y + F.cornice, s, k + 1)
      ground(ctx, X, Y + F.cornice + F.floor, s, k + 1)
      weather(ctx, X, Y, F.width, F.cornice, 40 + k)
      weather(ctx, X, Y + F.cornice, F.width, F.floor, 50 + k)
      weather(ctx, X, Y + F.cornice + F.floor, F.width, F.ground, 60 + k, 0.6)
    })
    brick(ctx, F.brick)
    plaster(ctx, F.plaster)
    return { facades: c }
  }

  function foliage(ctx, [X, Y, w, h]) {
    const r = rng(91)
    // Branches.
    ctx.strokeStyle = '#4b3a2c'
    ctx.lineCap = 'round'
    for (let k = 0; k < 9; k++) {
      ctx.lineWidth = 10 - k * 0.6
      ctx.beginPath()
      ctx.moveTo(X + w / 2, Y + h)
      ctx.quadraticCurveTo(X + w / 2 + (r() - 0.5) * 120, Y + h * 0.6, X + w * (0.15 + 0.7 * r()), Y + h * (0.2 + 0.4 * r()))
      ctx.stroke()
    }
    const leaves = []
    for (let k = 0; k < 900; k++) {
      const a = r() * Math.PI * 2,
        d = Math.sqrt(r())
      const x = X + w / 2 + Math.cos(a) * d * w * 0.46
      const y = Y + h * 0.47 + Math.sin(a) * d * h * 0.42 - (1 - d) * 20
      leaves.push({ x, y, d, s: 14 + r() * 12, rot: r() * Math.PI * 2, t: r() })
    }
    leaves.sort((a, b) => a.y - b.y + (b.d - a.d) * 40)
    for (const leaf of leaves) {
      const light = 0.55 + 0.45 * (1 - (leaf.y - Y) / h) * leaf.d + 0.15 * leaf.t
      const g = [0.2 * light, 0.42 * light + 0.05, 0.12 * light]
      for (let f = 0; f < 7; f++) {
        const a = leaf.rot + (f - 3) * 0.42
        const len = leaf.s * (1 - Math.abs(f - 3) * 0.13)
        ctx.fillStyle = css(g.map((v) => v * (0.9 + 0.2 * hash(f, leaf.t * 1e6))))
        ctx.beginPath()
        ctx.ellipse(leaf.x + Math.cos(a) * len * 0.55, leaf.y + Math.sin(a) * len * 0.55, len * 0.55, len * 0.2, a, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // Chestnut flower candles.
    for (let k = 0; k < 18; k++) {
      const a = r() * Math.PI * 2,
        d = 0.3 + 0.6 * r()
      const x = X + w / 2 + Math.cos(a) * d * w * 0.4,
        y = Y + h * 0.42 + Math.sin(a) * d * h * 0.36
      for (let j = 0; j < 14; j++) {
        const t = j / 14
        ctx.fillStyle = `rgba(${236 - j * 2},${226 - j * 3},${200 - j * 2},0.85)`
        ctx.beginPath()
        ctx.arc(x + (r() - 0.5) * 8 * (1 - t), y - t * 18, 3.2 * (1 - t * 0.6), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  function stripes(ctx, [X, Y, w, h], color, seed) {
    const n = fbm(w, h, 8, 4, 3, seed)
    const c = rgb(color)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const band = Math.floor((x + y) / 22) & 1
      const frame = x < 6 || x > w - 7 || y < 6 || y > h - 7
      let v = frame ? [0.25, 0.25, 0.27] : band ? [0.93, 0.93, 0.9] : c
      const k = 0.85 + 0.2 * n[i]
      return v.map((q) => q * k)
    })
    for (const bx of [14, w - 14])
      for (const by of [14, h - 14]) {
        ctx.fillStyle = '#9aa0a6'
        ctx.beginPath()
        ctx.arc(X + bx, Y + by, 3, 0, Math.PI * 2)
        ctx.fill()
      }
  }
  function banner(ctx, [X, Y, w, h]) {
    const n = fbm(w, h, 6, 2, 3, 77)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const fold = 0.82 + 0.25 * Math.sin((x / w) * Math.PI * 7 + n[i] * 2)
      const weave = (x + y) & 1 ? 1 : 0.95
      return [0.1 * fold * weave, 0.32 * fold * weave, 0.78 * fold * weave]
    })
    ctx.fillStyle = 'rgba(250,250,245,0.92)'
    for (let k = 0; k < 3; k++) {
      const cx = X + w * (0.25 + 0.25 * k),
        cy = Y + h * 0.5
      ctx.beginPath()
      ctx.moveTo(cx - 22, cy - 16)
      ctx.lineTo(cx, cy + 6)
      ctx.lineTo(cx + 22, cy - 16)
      ctx.lineTo(cx + 22, cy - 4)
      ctx.lineTo(cx, cy + 18)
      ctx.lineTo(cx - 22, cy - 4)
      ctx.fill()
    }
  }
  function block(ctx, [X, Y, w, h]) {
    stripes(ctx, [X, Y, w, h], 0xd8382a, 61)
    ctx.strokeStyle = 'rgba(250,250,245,0.95)'
    ctx.lineWidth = 26
    ctx.beginPath()
    ctx.moveTo(X + 30, Y + 40)
    ctx.lineTo(X + w - 30, Y + h - 40)
    ctx.moveTo(X + w - 30, Y + 40)
    ctx.lineTo(X + 30, Y + h - 40)
    ctx.stroke()
    shade(ctx, X, Y, w, h, (x, y, i, c) => {
      const dirt = smooth(h * 0.6, h, y) * 0.25
      return c.map((v, j) => (j < 3 ? v * (1 - dirt) : v))
    })
  }
  function metal(ctx, [X, Y, w, h]) {
    const n = fbm(w, h, 2, 8, 4, 41)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const v = 0.72 + 0.16 * n[i] + (hash(x * 131 + y * 71, 2) - 0.5) * 0.05
      return [v, v, v]
    })
    const r = rng(42)
    for (let k = 0; k < 60; k++) {
      ctx.strokeStyle = `rgba(${r() < 0.5 ? '40,35,30' : '235,235,230'},${0.2 + r() * 0.3})`
      ctx.lineWidth = 1
      const x = X + r() * w,
        y = Y + r() * h
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (r() - 0.5) * 20, y + (r() - 0.5) * 6)
      ctx.stroke()
    }
  }
  function bark(ctx, [X, Y, w, h]) {
    const ridges = fbm(w, h, 12, 2, 4, 51),
      fine = fbm(w, h, 32, 16, 2, 52)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const r = smooth(0.35, 0.65, ridges[i])
      const v = 0.18 + 0.2 * r + 0.08 * fine[i]
      return [v * 1.15, v, v * 0.85]
    })
  }
  function line(ctx, [X, Y, w, h]) {
    const wear = fbm(w, h, 16, 4, 4, 33)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const edge = smooth(4, 10, Math.min(y, h - 1 - y))
      const a = edge * smooth(0.28, 0.42, wear[i])
      return [0.92, 0.91, 0.86, a]
    })
  }
  function granite(ctx, [X, Y, w, h]) {
    const n = fbm(w, h, 8, 4, 3, 35)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const s = hash((x >> 1) * 313 + (y >> 1) * 977, 8)
      const k = s < 0.12 ? 0.6 : s > 0.92 ? 1.15 : 1
      const v = (0.58 + 0.1 * n[i]) * k * (y > h - 8 ? 0.7 : 1)
      return [v, v * 0.99, v * 0.97]
    })
  }
  function grate(ctx, [X, Y, w, h]) {
    ctx.fillStyle = '#2b2a28'
    ctx.fillRect(X, Y, w, h)
    ctx.strokeStyle = '#4b4945'
    ctx.lineWidth = 4
    for (let r = 14; r < 64; r += 12) {
      ctx.beginPath()
      ctx.arc(X + w / 2, Y + h / 2, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (let a = 0; a < 16; a++) {
      ctx.beginPath()
      ctx.moveTo(X + w / 2, Y + h / 2)
      ctx.lineTo(X + w / 2 + Math.cos((a * Math.PI) / 8) * 64, Y + h / 2 + Math.sin((a * Math.PI) / 8) * 64)
      ctx.stroke()
    }
    ctx.fillStyle = '#3a2e22'
    ctx.beginPath()
    ctx.arc(X + w / 2, Y + h / 2, 12, 0, Math.PI * 2)
    ctx.fill()
  }
  function lampGlass(ctx, [X, Y, w, h]) {
    const g = ctx.createRadialGradient(X + w / 2, Y + h / 2, 2, X + w / 2, Y + h / 2, w / 2)
    g.addColorStop(0, '#fff6dc')
    g.addColorStop(1, '#d8c9a4')
    ctx.fillStyle = g
    ctx.fillRect(X, Y, w, h)
  }
  function sign(ctx, [X, Y, w, h]) {
    ctx.fillStyle = '#16367a'
    ctx.fillRect(X, Y, w, h)
    ctx.strokeStyle = '#f2f2ea'
    ctx.lineWidth = 4
    ctx.strokeRect(X + 6, Y + 6, w - 12, h - 12)
    ctx.fillStyle = '#f2f2ea'
    ctx.font = '600 26px Inter, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.letterSpacing = '1px'
    ctx.fillText('вул. Каштанова', X + w / 2, Y + h / 2 + 1)
  }

  /** Trees, lamps, curbs, lines and obstacle panels. */
  window.paint.props = () => {
    const P = L.props
    const c = canvas(P.size, P.size)
    const ctx = c.getContext('2d')
    foliage(ctx, P.foliage)
    bark(ctx, P.bark)
    metal(ctx, P.metal)
    stripes(ctx, P.jumpOrange, 0xf07a1e, 62)
    stripes(ctx, P.jumpPink, 0xe0379f, 63)
    const [px, py, pw, ph] = P.jumpPink
    ctx.fillStyle = '#fff5c8'
    ctx.beginPath()
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5,
        rr = k & 1 ? 12 : 28
      ctx.lineTo(px + pw / 2 + Math.cos(a) * rr, py + ph / 2 + Math.sin(a) * rr)
    }
    ctx.fill()
    banner(ctx, P.banner)
    block(ctx, P.block)
    line(ctx, P.line)
    granite(ctx, P.granite)
    grate(ctx, P.grate)
    lampGlass(ctx, P.glass)
    sign(ctx, P.sign)
    return { props: c }
  }

  /** Haze colour at the horizon; equals the fog colour in the Kyiv look. */
  const haze = rgb(0xc4d0db)
  function layer(ctx, [X, Y, w, h], seed, tone, amount, draw) {
    const r = rng(seed)
    const c = canvas(w, h)
    const g = c.getContext('2d')
    draw(g, w, h, r)
    // Aerial perspective: blend toward the haze colour, stronger at the bottom.
    shade(g, 0, 0, w, h, (x, y, i, p) => {
      if (p[3] === 0) return p
      const t = amount + (1 - amount) * smooth(h * 0.55, h, y) * 0.8
      return [mix(p[0] * tone, haze[0], t), mix(p[1] * tone, haze[1], t), mix(p[2] * tone, haze[2], t), p[3]]
    })
    ctx.drawImage(c, X, Y)
  }
  function blocks(g, w, h, r, top, count, palette, windows) {
    for (let k = 0; k < count; k++) {
      const bw = 30 + r() * 90,
        bx = r() * (w - bw),
        bh = top * (0.35 + 0.65 * r())
      const c = palette[Math.floor(r() * palette.length)]
      g.fillStyle = css(rgb(c))
      g.fillRect(bx, h - bh, bw, bh)
      g.fillStyle = 'rgba(0,0,0,0.12)'
      g.fillRect(bx + bw * 0.7, h - bh, bw * 0.3, bh)
      if (windows)
        for (let y = h - bh + 8; y < h - 6; y += 9)
          for (let x = bx + 4; x < bx + bw - 6; x += 8) {
            g.fillStyle = r() < 0.15 ? 'rgba(255,240,200,0.35)' : 'rgba(30,40,55,0.25)'
            g.fillRect(x, y, 4, 5)
          }
    }
  }
  /** Three matte-painting layers and a cloud strip. */
  window.paint.skyline = () => {
    const S = L.skyline
    const c = canvas(S.size, S.size)
    const ctx = c.getContext('2d')
    layer(ctx, S.far, 101, 0.9, 0.55, (g, w, h, r) => {
      g.fillStyle = '#6f8196'
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.62 - 26 * Math.sin(x / 140) - 14 * Math.sin(x / 37 + 1))
      g.lineTo(w, h)
      g.fill()
      blocks(g, w, h, r, 120, 26, [0x7d8ea0, 0x8a99a8, 0x6f8094], false)
      // Generic domes and a mast on the far bank.
      for (const [x, s] of [[250, 1], [640, 0.8], [700, 0.6]]) {
        g.fillStyle = '#8b98a4'
        g.fillRect(x - 14 * s, h - 120 * s, 28 * s, 120 * s)
        g.fillStyle = '#b8a777'
        g.beginPath()
        g.ellipse(x, h - 120 * s, 16 * s, 20 * s, 0, Math.PI, 0)
        g.fill()
        g.fillRect(x - 1, h - 160 * s, 2, 22 * s)
      }
      g.fillStyle = '#7b8a99'
      g.fillRect(880, h - 230, 5, 230)
      g.fillRect(872, h - 120, 21, 6)
    })
    const city = window.src?.skyline
    if (city) {
      // Owner's Kyiv layer, bottom-aligned, with a light haze that thickens toward its lower edge.
      const [X, Y, w, h] = S.city
      const ch = Math.min(h, (city.height * w) / city.width)
      const t = canvas(w, h)
      t.getContext('2d').drawImage(city, 0, h - ch, w, ch)
      shade(t.getContext('2d'), 0, 0, w, h, (x, y, i, p) => {
        if (p[3] === 0) return p
        const k = 0.14 + 0.7 * smooth(h * 0.78, h, y)
        return [mix(p[0], haze[0], k), mix(p[1], haze[1], k), mix(p[2], haze[2], k), p[3]]
      })
      ctx.drawImage(t, X, Y)
    } else
      layer(ctx, S.city, 103, 0.8, 0.18, (g, w, h, r) => {
        blocks(g, w, h, r, 300, 40, [0xb79f80, 0xc7b292, 0xa08e7c, 0xc2a48e], true)
        for (let k = 0; k < 70; k++) {
          g.fillStyle = css([0.28 + r() * 0.08, 0.4 + r() * 0.08, 0.22])
          g.beginPath()
          g.arc(r() * w, h - 10 - r() * 30, 14 + r() * 18, 0, Math.PI * 2)
          g.fill()
        }
      })
    const [X, Y, w, h] = S.clouds
    const n = fbm(w, h, 8, 2, 5, 104)
    pixels(ctx, X, Y, w, h, (x, y, i) => {
      const fade = Math.sin((y / h) * Math.PI)
      const a = smooth(0.48, 0.72, n[i]) * fade
      const v = 0.86 + 0.14 * (1 - y / h)
      return [v, v, v * 1.02, a]
    })
    return { skyline: c }
  }
})()
