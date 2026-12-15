// Offline cache rules (src/offline.ts, used by the worker src/sw/worker.ts; docs/visual/offline/decision.md).
import { describe, expect, it } from 'vitest'
import { buildId, cacheable, cacheName, classify, inBuild, prefix, servesBuild, staleCaches, type Build } from '../src/offline'

const pages = 'https://example.github.io/Tag-chain/'
const root = 'https://tag-chain-lookdev.vercel.app/'
const get = (url: string, mode = 'cors') => ({ url, method: 'GET', mode, range: false })
const build: Build = {
  id: 'abc',
  entry: 'assets/index-B8ptgq5J.js',
  shell: ['assets/index-B8ptgq5J.js', 'assets/index-D3z_D_mf.css'],
  files: ['assets/index-B8ptgq5J.js', 'assets/index-D3z_D_mf.css', 'assets/facades-pv6Z1rJA.avif', 'assets/maybe-Ab_c-123.mid'],
}

describe('request classification', () => {
  it('sends the page network first, under a sub-path and at the domain root', () => {
    expect(classify(get(pages, 'navigate'), pages)).toBe('navigation')
    expect(classify(get(pages + '?tier=medium&perf=1', 'navigate'), pages)).toBe('navigation')
    expect(classify(get(pages + 'index.html', 'navigate'), pages)).toBe('navigation')
    expect(classify(get(root + '?tier=lite', 'navigate'), root)).toBe('navigation')
  })
  it('keeps test and kill-switch pages and other pages out of the worker', () => {
    for (const q of ['?debug', '?tier=medium&debug', '?lookdev&view=run', '?nosw']) expect(classify(get(pages + q, 'navigate'), pages)).toBe('bypass')
    expect(classify(get(pages + 'docs/', 'navigate'), pages)).toBe('bypass')
  })
  it('treats Vite content-hashed files as immutable, whatever their type', () => {
    for (const f of ['assets/index-B8ptgq5J.js', 'assets/facades-pv6Z1rJA.avif', 'assets/mh-runner-BXnY5-1q.bin', 'assets/maybe-Ab_c-123.mid'])
      expect(classify(get(pages + f), pages)).toBe('hashed')
    expect(classify(get(root + 'assets/index-D3z_D_mf.css', 'no-cors'), root)).toBe('hashed')
  })
  it('treats other files of the site as unhashed (network first)', () => {
    expect(classify(get(pages + 'favicon.webp'), pages)).toBe('unhashed')
    expect(classify(get(pages + 'assets/facades.avif'), pages)).toBe('unhashed')
  })
  it('bypasses non-GET, Range, other origins, other paths, the worker and dot files', () => {
    expect(classify({ ...get(pages + 'assets/index-B8ptgq5J.js'), method: 'POST' }, pages)).toBe('bypass')
    expect(classify({ ...get(pages + 'assets/maybe-Ab_c-123.mid'), range: true }, pages)).toBe('bypass')
    expect(classify(get('https://other.example/Tag-chain/assets/index-B8ptgq5J.js'), pages)).toBe('bypass')
    expect(classify(get('https://example.github.io/Other/assets/index-B8ptgq5J.js'), pages)).toBe('bypass')
    expect(classify(get(pages + 'sw.js'), pages)).toBe('bypass')
    expect(classify(get(pages + '.vite/manifest.json'), pages)).toBe('bypass')
  })
})

describe('build caches', () => {
  it('names the cache after the build id, and the id after the build output', () => {
    const files = ['assets/index-B8ptgq5J.js', 'assets/facades-pv6Z1rJA.avif']
    const id = buildId(files, '<script src="/Tag-chain/assets/index-B8ptgq5J.js">')
    expect(id).toMatch(/^[0-9a-f]{16}$/)
    expect(buildId([...files].reverse(), '<script src="/Tag-chain/assets/index-B8ptgq5J.js">')).toBe(id)
    expect(buildId(['assets/index-Zz9xYw8v.js', files[1]], '<script src="/Tag-chain/assets/index-B8ptgq5J.js">')).not.toBe(id)
    expect(buildId(files, '<script src="./assets/index-B8ptgq5J.js">')).not.toBe(id)
    expect(cacheName(id)).toBe(prefix + id)
  })
  it('deletes every older cache of the game on activate, and nothing of other sites', () => {
    const current = cacheName('new')
    expect(staleCaches([cacheName('old'), current, cacheName('older'), 'other-site-v1', 'some-other-cache'], current)).toEqual([
      cacheName('old'),
      cacheName('older'),
    ])
    expect(staleCaches([current], current)).toEqual([])
  })
  it('stores only complete same-origin answers', () => {
    expect(cacheable({ status: 200, type: 'basic' })).toBe(true)
    expect(cacheable({ status: 0, type: 'opaque' })).toBe(false)
    expect(cacheable({ status: 206, type: 'basic' })).toBe(false)
    expect(cacheable({ status: 404, type: 'basic' })).toBe(false)
    expect(cacheable({ status: 200, type: 'cors' })).toBe(false)
  })
  it('keeps only files of its own build, and a page only when it loads its own entry', () => {
    expect(inBuild(pages + 'assets/facades-pv6Z1rJA.avif', pages, build)).toBe(true)
    expect(inBuild(pages + 'assets/facades-OLDhash1.avif', pages, build)).toBe(false)
    expect(inBuild(root + 'assets/facades-pv6Z1rJA.avif', pages, build)).toBe(false)
    expect(servesBuild('<script type="module" crossorigin src="/Tag-chain/assets/index-B8ptgq5J.js"></script>', build)).toBe(true)
    expect(servesBuild('<script type="module" crossorigin src="./assets/index-NEWhash1.js"></script>', build)).toBe(false)
  })
})
