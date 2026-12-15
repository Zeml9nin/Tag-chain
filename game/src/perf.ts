// Phone performance overlay, opened only with `?perf` (main.ts loads this chunk lazily; docs/visual/perf/README.md).
// It measures frame intervals in its own requestAnimationFrame callback (no allocation there: typed-array ring and
// histograms), reads the renderer's draw calls and triangles of the last frame, and rewrites its text twice a second
// outside the frame callback. After a run the result screen keeps a summary panel with a copy button. Nothing is sent
// anywhere: everything stays on the screen.
import { probe } from './probe'
import { baseReason, readSetting, tierKey, type Quality } from './tier'
import { GovernorLog, Histograms, Ring, budget, jitter, minuteOf, ms1, pct, summary, type Summary } from './perf-stats'

/** Session minutes kept in the per-minute history, then slots for the last run, all runs and the menu. */
const minutes = 60
const LAST = minutes,
  RUNS = minutes + 1,
  MENU = minutes + 2
/** Rolling window of the live line: the last 600 frames (10 s at 60 Hz). */
const ring = new Ring(600)
const hist = new Histograms(minutes + 3)
const governor = new GovernorLog()
const live = summary(),
  slot = summary()

let last = 0,
  prev = '',
  runs = 0,
  calls = 0,
  triangles = 0,
  frameCost = 0,
  frameCount = 0,
  updateCost = 0,
  updates = 0,
  longTasks = -1,
  longMs = 0,
  runLong = 0,
  heapPeak = 0,
  dpr = 0,
  canvas = '',
  gpu = '',
  started = 0

/** The overlay's own frame callback: one interval per frame into the ring and histograms, no allocation. */
function tick(now: number) {
  requestAnimationFrame(tick)
  const t0 = performance.now()
  const phase = probe.phase
  if (phase !== prev) {
    prev = phase
    last = 0
    ring.clear()
    if (phase === 'run') {
      runs++
      runLong = 0
      hist.clear(LAST)
    }
  }
  if (last && (phase === 'menu' || phase === 'run')) {
    const ms = now - last
    ring.push(ms)
    if (phase === 'run') {
      hist.add(minuteOf(now), ms)
      hist.add(LAST, ms)
      hist.add(RUNS, ms)
    } else hist.add(MENU, ms)
  }
  last = now
  const r = probe.renderer
  if (r) {
    calls = r.info.render.calls
    triangles = r.info.render.triangles
  }
  frameCost += performance.now() - t0
  frameCount++
}

type Memory = { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number }
const memory = () => (performance as Performance & { memory?: Memory }).memory
const mb = (b: number) => (b / 1048576).toFixed(1) + ' MB'
const k = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n))
const frames = (s: Summary) =>
  `p50 ${ms1(s.p50)} p95 ${ms1(s.p95)} worst ${ms1(s.worst)} ms · >16.7 ${pct(s.over)} · >33.3 ${pct(s.over2)} (n ${s.n})`

let device = ''
/** Device hints the page may read; stays on the screen. */
async function describe() {
  const nav = navigator as Navigator & {
    deviceMemory?: number
    userAgentData?: {
      mobile?: boolean
      platform?: string
      brands?: { brand: string; version: string }[]
      getHighEntropyValues?: (h: string[]) => Promise<{ model?: string; platformVersion?: string }>
    }
  }
  const ua = nav.userAgentData
  let model = '',
    version = ''
  try {
    const high = await ua?.getHighEntropyValues?.(['model', 'platformVersion'])
    model = high?.model ?? ''
    version = high?.platformVersion ?? ''
  } catch {}
  const brand = ua?.brands?.find((b) => !/not|chromium/i.test(b.brand)) ?? ua?.brands?.find((b) => /chromium/i.test(b.brand))
  const os = ua?.platform ? `${ua.platform} ${version.split('.')[0]}`.trim() : (/(Android [\d.]+|iPhone OS [\d_]+|Mac OS X [\d_]+|Windows NT [\d.]+)/.exec(navigator.userAgent)?.[1] ?? '')
  const browser = brand ? `${brand.brand} ${brand.version}` : (/(Firefox|Version|Chrome)\/(\d+)/.exec(navigator.userAgent)?.slice(1).join(' ') ?? '')
  device = [model || '(model hidden)', os, browser, `${navigator.hardwareConcurrency ?? '?'} cores`, nav.deviceMemory ? `${nav.deviceMemory} GB` : 'memory ?', `screen ${screen.width}x${screen.height} @${devicePixelRatio}`].filter(Boolean).join(' · ')
}

/** Renderer string, read once from the game's own context (no extra context, no per-frame query). */
function readGpu() {
  const r = probe.renderer
  if (gpu || !r) return
  try {
    const gl = r.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  } catch {
    gpu = 'unknown'
  }
}

function tierLine(quality: Quality, initial: string) {
  const url = new URLSearchParams(location.search).get('tier')
  let stored = false
  try {
    stored = !!localStorage.getItem(tierKey)
  } catch {}
  const source =
    quality.setting !== initial ? 'menu' : url && url === readSetting(undefined, location.search) ? '?tier=' : stored ? 'stored choice' : 'auto'
  const drawn = probe.loaded[probe.phase === 'menu' ? 'menu' : 'run']?.tier
  return `tier ${quality.selected} · setting ${quality.setting} from ${source} · ${quality.reason}${drawn ? ` · drawn ${drawn}` : ''}`
}
function loadLine(kind: string) {
  const l = probe.loaded[kind]
  if (!l) return `load ${kind}: -`
  const steps = Object.entries(l.ms)
    .map(([id, ms]) => `${id} ${ms}`)
    .join(', ')
  return `load ${kind} ${l.total} ms (${l.tier}${l.timedOut ? ', timed out' : ''}${l.skipped.length ? ', skipped ' + l.skipped.join('/') : ''}): ${steps}`
}
function heapLine() {
  const m = memory()
  if (!m) return 'heap: n/a (Chrome-only)'
  heapPeak = Math.max(heapPeak, m.usedJSHeapSize)
  // Chrome rounds this figure into coarse buckets (a phone read a flat 9.5 MB all session): a trend at best.
  return `heap ${mb(m.usedJSHeapSize)} peak ${mb(heapPeak)} (coarse, Chrome-only)`
}
function longLine(all = false) {
  if (longTasks < 0) return 'long tasks: n/a'
  return all ? `long tasks ${longTasks} (${Math.round(longMs)} ms), this run ${runLong}` : `long tasks ${runLong} this run, ${longTasks} all`
}
function costLine() {
  const elapsed = performance.now() - started
  const share = elapsed > 0 ? (frameCost + updateCost) / elapsed : 0
  return `overlay cost ${frameCount ? ((frameCost / frameCount) * 1000).toFixed(0) : 0} us/frame + ${updates ? (updateCost / updates).toFixed(2) : 0} ms/update x2/s = ${(share * 100).toFixed(2)}% of main thread`
}
function minuteRows() {
  const out: string[] = []
  for (let m = 0; m < minutes; m++) if (hist.totals[m]) out.push(`m${m} ${hist.quantile(m, 0.5).toFixed(1)}/${hist.quantile(m, 0.95).toFixed(1)}`)
  return out
}
/** The raw hints `Quality` started from and the rule that decided the auto base tier; missing hints print `?`. */
function signalsLine(quality: Quality) {
  const h = quality.hints
  const rule = baseReason(h)
  const known = (v: unknown, text: string) => (v === undefined ? '?' : text)
  return [
    `signals: mem ${h.memory ?? '?'}`,
    `cores ${h.cores ?? '?'}`,
    `webgl2 ${known(h.webgl, h.webgl ? 'ok' : 'no')}`,
    `gpu ${h.gpu ? 'software' : h.webgl ? 'hw' : '?'}`,
    `saveData ${known(h.saveData, h.saveData ? 'yes' : 'no')}`,
    `downlink ${h.downlink ?? '?'}`,
    `net ${h.effectiveType ?? '?'} → base ${rule ? 'lite' : 'max'} (rule: ${rule || 'none'})`,
  ].join(' · ')
}
/** File name of the entry script, so a screenshot names the build it measured. */
function buildLine() {
  const src = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src') ?? ''
  return `build ${src.split('/').pop()?.split('?')[0] || '?'}`
}
function governorLine() {
  const lines = governor.lines()
  return 'governor: ' + (lines.length ? lines.join(' | ') : 'no change')
}
function renderLine() {
  return `dpr ${dpr.toFixed(2)} · canvas ${canvas || '-'} · calls ${calls} · tris ${k(triangles)}`
}

function liveText(quality: Quality, initial: string) {
  ring.read(live)
  const now = performance.now()
  const rows = minuteRows()
  return [
    `PERF ${probe.phase}${runs ? ' · run ' + runs : ''} · m${(now / 60000).toFixed(1)}`,
    tierLine(quality, initial),
    signalsLine(quality),
    `last ${live.n} frames: ` + frames(live),
    renderLine(),
    heapLine() + ' · ' + longLine(),
    governorLine(),
    rows.length ? 'p50/p95 per min: ' + rows.slice(-4).join(' ') : 'p50/p95 per min: (run frames only)',
    costLine(),
  ].join('\n')
}
function summaryText(quality: Quality, initial: string) {
  const rows = minuteRows()
  return [
    `TAG CHAIN PERF · after run ${runs} · session ${(performance.now() / 60000).toFixed(1)} min`,
    `device: ${device}`,
    `gpu: ${gpu || 'unknown'}`,
    buildLine(),
    tierLine(quality, initial),
    signalsLine(quality),
    `last run: ${frames(hist.read(LAST, slot))}`,
    `all runs: ${frames(hist.read(RUNS, slot))}`,
    `menu: ${frames(hist.read(MENU, slot))}`,
    renderLine() + ' (last frame drawn)',
    heapLine(),
    longLine(true),
    governorLine(),
    loadLine('menu'),
    loadLine('run'),
    `p50/p95 per session minute (ms, run frames only):`,
    rows.length ? rows.join('  ') : '-',
    costLine(),
    `frame = interval between frames; over 16.7/33.3 counted past +${jitter} ms vsync jitter`,
  ].join('\n')
}

/** Per-minute p50 (white) and p95 (yellow) of the run frames, with the 16.7 and 33.3 ms lines. */
function sparkline(node: HTMLCanvasElement) {
  const w = (node.width = 600),
    h = (node.height = 120)
  const g = node.getContext('2d')
  if (!g) return
  let used = 0,
    top = 40
  for (let m = 0; m < minutes; m++)
    if (hist.totals[m]) {
      used = m + 1
      top = Math.max(top, Math.min(320, hist.quantile(m, 0.95) * 1.15))
    }
  const y = (ms: number) => h - (Math.min(ms, top) / top) * (h - 6) - 3
  g.clearRect(0, 0, w, h)
  g.lineWidth = 2
  for (const line of budget) {
    g.strokeStyle = '#ffffff55'
    g.beginPath()
    g.moveTo(0, y(line))
    g.lineTo(w, y(line))
    g.stroke()
  }
  const span = Math.max(used, 5)
  for (const [p, colour] of [[0.5, '#ffffff'], [0.95, '#ffdc2f']] as const) {
    g.strokeStyle = colour
    g.fillStyle = colour
    g.beginPath()
    let pen = false
    for (let m = 0; m < used; m++) {
      if (!hist.totals[m]) {
        pen = false
        continue
      }
      const x = ((m + 0.5) / span) * w
      const v = y(hist.quantile(m, p))
      if (pen) g.lineTo(x, v)
      else g.moveTo(x, v)
      pen = true
      g.fillRect(x - 3, v - 3, 6, 6)
    }
    g.stroke()
  }
  g.fillStyle = '#ffffffaa'
  g.font = '20px monospace'
  g.fillText(`${Math.round(top)} ms`, 4, 20)
  g.fillText('16.7', 4, y(budget[0]) - 4)
}

const css = `#perf,#perf-sum{position:fixed;z-index:20;left:4px;font:10px/1.25 monospace;color:#fff;background:#000b;border-radius:6px;
padding:4px 6px;white-space:pre-wrap;text-align:left;text-transform:none;letter-spacing:0;margin:0}
#perf{top:34%;max-width:min(78%,460px);pointer-events:none}
#perf-sum{top:max(6px,env(safe-area-inset-top));right:4px;max-height:62vh;overflow:auto;pointer-events:auto;user-select:text;-webkit-user-select:text;touch-action:pan-y}
#perf-sum pre{margin:0;white-space:pre-wrap;font:inherit}
#perf-sum canvas{position:static;width:100%;height:60px;display:block;margin:4px 0}
#perf-sum button{font:bold 12px monospace;padding:4px 10px;margin:4px 6px 0 0;border-radius:6px;border:0;box-shadow:none;flex:none;letter-spacing:0;color:#101f42;background:#ffdc2f}`

/** Start the overlay. Called once, after main.ts created the tier governor. */
export function start(quality: Quality) {
  started = performance.now()
  const initial = quality.setting
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const overlay = document.createElement('pre')
  overlay.id = 'perf'
  document.body.append(overlay)
  let panel: HTMLElement | null = null
  quality.watch = (from, to, cause) => governor.add(performance.now(), from, to, cause)
  void describe()
  try {
    if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      longTasks = 0
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          longTasks++
          longMs += e.duration
          if (probe.phase === 'run') runLong++
        }
      }).observe({ type: 'longtask', buffered: true })
    }
  } catch {}
  document.addEventListener('visibilitychange', () => (last = 0))
  requestAnimationFrame(tick)

  function show() {
    const node = document.createElement('div')
    node.id = 'perf-sum'
    node.innerHTML = '<pre></pre><canvas></canvas><div><button id="perf-copy">copy</button><button id="perf-hide">hide</button></div>'
    const text = summaryText(quality, initial)
    node.querySelector('pre')!.textContent = text
    sparkline(node.querySelector('canvas')!)
    const copy = node.querySelector<HTMLButtonElement>('#perf-copy')!
    copy.onclick = () => {
      const select = () => {
        const range = document.createRange()
        range.selectNodeContents(node.querySelector('pre')!)
        getSelection()?.removeAllRanges()
        getSelection()?.addRange(range)
        copy.textContent = 'selected: copy it'
      }
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => (copy.textContent = 'copied'), select)
      else select()
    }
    node.querySelector<HTMLButtonElement>('#perf-hide')!.onclick = () => node.remove()
    document.body.append(node)
    return node
  }
  function update() {
    const t0 = performance.now()
    readGpu()
    const r = probe.renderer
    if (r) {
      dpr = r.getPixelRatio()
      canvas = `${r.domElement.width}x${r.domElement.height}`
    }
    if (probe.phase === 'result') {
      overlay.hidden = true
      if (!panel) panel = show()
    } else {
      panel?.remove()
      panel = null
      overlay.hidden = false
      overlay.textContent = liveText(quality, initial)
    }
    updateCost += performance.now() - t0
    updates++
  }
  setInterval(update, 500)
  update()
}
