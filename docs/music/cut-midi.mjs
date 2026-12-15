// One-off: cut a Standard MIDI File (format 1) to ticks [from, to) for shipping.
// Usage: node docs/music/cut-midi.mjs <in.mid> <out.mid> <from> <to>
// Keeps notes that start in the range (a note still held at `to` ends there), program changes, track names and the
// tempo, time and key signatures in effect at `from` (moved to tick 0) and those inside the range. Drops controllers,
// text and anything else the game's parser ignores. Every track ends at `to - from`, so the file loops at that bar.
import { readFileSync, writeFileSync } from 'node:fs'
const [src, dst, fromArg, toArg] = process.argv.slice(2)
const from = Number(fromArg), to = Number(toArg)
const b = readFileSync(src)
let p = 0
const u8 = () => b[p++], u16 = () => (u8() << 8) | u8(), u32 = () => ((u16() << 16) >>> 0) + u16()
const tag = () => String.fromCharCode(u8(), u8(), u8(), u8())
const vlq = () => { let v = 0; for (;;) { const c = u8(); v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) return v } }
if (tag() !== 'MThd') throw Error('not MIDI')
const hl = u32(), format = u16(), count = u16(), division = u16()
p = 8 + hl
if (format !== 1) throw Error('format 1 only')
const tracks = []
for (let t = 0; t < count; t++) {
  if (tag() !== 'MTrk') throw Error('chunk')
  const stop = u32() + p
  const ev = []
  let tick = 0, st = 0
  while (p < stop) {
    tick += vlq()
    let c = u8()
    if (c === 0xff) { const m = u8(), n = vlq(); ev.push({ tick, meta: m, data: [...b.subarray(p, p + n)] }); p += n; continue }
    if (c === 0xf0 || c === 0xf7) { p += vlq(); continue }
    if (c & 0x80) { st = c; c = u8() }
    const hi = st & 0xf0, two = hi !== 0xc0 && hi !== 0xd0, d = two ? u8() : 0
    ev.push({ tick, status: st, a: c, b: d })
  }
  p = stop
  tracks.push(ev)
}
let held = 0
const out = tracks.map((ev) => {
  const keep = [] // [tick, bytes]
  const last = new Map() // meta or program in effect at `from`
  const open = new Map()
  for (const e of ev) {
    if (e.meta !== undefined) {
      if (![0x03, 0x51, 0x58, 0x59].includes(e.meta)) continue
      if (e.tick <= from && e.meta !== 0x03) last.set('m' + e.meta, e)
      else if (e.meta === 0x03 || e.tick < to) keep.push([Math.max(0, e.tick - from), [0xff, e.meta, e.data.length, ...e.data], 0])
      continue
    }
    const hi = e.status & 0xf0, ch = e.status & 15
    if (hi === 0xc0) { if (e.tick <= from) last.set('p' + ch, e); else if (e.tick < to) keep.push([e.tick - from, [e.status, e.a], 0]); continue }
    if (hi !== 0x80 && hi !== 0x90) continue
    const id = ch * 128 + e.a
    if (hi === 0x90 && e.b > 0) {
      if (e.tick >= from && e.tick < to) { keep.push([e.tick - from, [e.status, e.a, e.b], 2]); open.set(id, (open.get(id) ?? 0) + 1) }
      else if (e.tick < from) open.set('x' + id, (open.get('x' + id) ?? 0) + 1)
      continue
    }
    // Note off: close a kept note (at `to` at the latest) or a note that started before `from`.
    if (open.get(id)) { open.set(id, open.get(id) - 1); keep.push([Math.min(e.tick, to) - from, [0x80 | ch, e.a, 0], 1]) }
    else if (open.get('x' + id)) { open.set('x' + id, open.get('x' + id) - 1); if (e.tick > from) held++ }
  }
  for (const [id, n] of open) if (typeof id === 'number') for (let i = 0; i < n; i++) keep.push([to - from, [0x80 | (id >> 7), id & 127, 0], 1])
  const head = [...last.values()].map((e) => [0, e.meta !== undefined ? [0xff, e.meta, e.data.length, ...e.data] : [e.status, e.a], 0])
  // At one tick: meta and program first, then note offs, then note ons.
  const all = [...head, ...keep].map((k, i) => [...k, i]).sort((x, y) => x[0] - y[0] || x[2] - y[2] || x[3] - y[3])
  const bytes = []
  const v = (n) => { const o = [n & 0x7f]; while ((n >>= 7)) o.unshift((n & 0x7f) | 0x80); return o }
  let at = 0, run = 0
  for (const [tick, data] of all) {
    bytes.push(...v(tick - at)); at = tick
    if (data[0] !== 0xff && data[0] === run) bytes.push(...data.slice(1))
    else { bytes.push(...data); run = data[0] === 0xff ? 0 : data[0] }
  }
  bytes.push(...v(to - from - at), 0xff, 0x2f, 0)
  return bytes
})
const chunk = (t, d) => [...Buffer.from(t), (d.length >>> 24) & 255, (d.length >>> 16) & 255, (d.length >>> 8) & 255, d.length & 255, ...d]
const file = [...chunk('MThd', [0, 1, 0, out.length, division >> 8, division & 255]), ...out.flatMap((d) => chunk('MTrk', d))]
writeFileSync(dst, Buffer.from(file))
console.log(dst, file.length, 'bytes;', held, 'notes held across the cut start were dropped')
