import { describe, expect, it } from 'vitest'
import { fuzzyRecordMatch } from '../../apps/recorder/src/lib/recordSearch'
describe('Recorder search', () => {
  it('matches title, address and description with accents, typos and transpositions', () => {
    const fields = ['Café entrance', '17 Kai Tak Road', 'Broken shutter']
    for (const q of ['cafe', 'Kai shutter', 'entrnce', 'shuttre', 'brokxn'])
      expect(fuzzyRecordMatch(q, fields)).toBe(true)
    expect(fuzzyRecordMatch('unrelated', fields)).toBe(false)
    expect(fuzzyRecordMatch('cafe missing', fields)).toBe(false)
    expect(fuzzyRecordMatch('', [null])).toBe(true)
  })
})
