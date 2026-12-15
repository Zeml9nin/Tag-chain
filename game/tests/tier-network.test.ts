import { describe, expect, it } from 'vitest'
import { Quality, baseReason, defaultTier, detect, deviceRule, type Signals } from '../src/tier'

// A capable phone as the owner's overlay saw it: 8 cores, 8 GB, hardware GPU, WebGL2.
const phone: Signals = { memory: 8, cores: 8, webgl: true, effectiveType: '4g' }

describe('auto tier and network hints', () => {
  it('starts a capable device on max whatever the downlink estimate says', () => {
    for (const downlink of [0.5, 1.9]) {
      const q = new Quality('auto', { ...phone, downlink })
      expect(q.selected).toBe('max')
      expect(q.reason).toBe('steady')
      expect(baseReason({ ...phone, downlink })).toBe('')
    }
  })

  it('keeps lite for the data saver and 2g connection types', () => {
    expect(new Quality('auto', { ...phone, saveData: true }).selected).toBe('lite')
    expect(new Quality('auto', { ...phone, effectiveType: '2g' }).selected).toBe('lite')
    expect(new Quality('auto', { ...phone, effectiveType: 'slow-2g' }).selected).toBe('lite')
    expect(new Quality('auto', { ...phone, effectiveType: '3g', downlink: 0.4 }).selected).toBe('max')
  })

  it('names the rule behind the base tier', () => {
    expect(baseReason(phone)).toBe('')
    expect(baseReason({})).toBe('')
    expect(baseReason({ ...phone, saveData: true })).toBe('save-data')
    expect(baseReason({ ...phone, effectiveType: '2g' })).toBe('2g')
    expect(baseReason({ ...phone, effectiveType: 'slow-2g' })).toBe('2g')
    expect(baseReason({ ...phone, webgl: false })).toBe('no-webgl2')
    expect(baseReason({ ...phone, gpu: 'software' })).toBe('software')
    expect(baseReason({ ...phone, memory: 2 })).toBe('memory')
    expect(baseReason({ ...phone, cores: 4 })).toBe('cores')
    expect(deviceRule(30, phone)).toBe('frames')
    expect(deviceRule(16, phone)).toBe('')
  })

  it('agrees with the tier auto selects, detect and defaultTier over a table of hints', () => {
    const table: Signals[] = [
      phone,
      {},
      { ...phone, downlink: 0.5 },
      { ...phone, downlink: 12 },
      { ...phone, saveData: true },
      { ...phone, saveData: false, effectiveType: 'slow-2g' },
      { ...phone, effectiveType: '3g' },
      { webgl: false },
      { ...phone, gpu: 'SwiftShader' },
      { memory: 2.5, cores: 8 },
      { memory: 4, cores: 4 },
      { cores: 6, coarse: true },
    ]
    for (const hints of table) {
      const rule = baseReason(hints)
      expect(new Quality('auto', hints).selected, JSON.stringify(hints)).toBe(rule ? 'lite' : 'max')
      if (rule !== 'save-data' && rule !== '2g') {
        expect(detect(16, hints)).toBe(rule ? 'lite' : 'medium')
        expect(defaultTier(16, hints)).toBe(rule ? 'lite' : 'max')
      }
    }
  })
})
