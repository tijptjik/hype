// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import {
  schedulePanelPreloads,
  sharedImport,
} from '#lib/bits/patterns/panels/publicPanelModules.js'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shares early clicks and clears failed attempts', async () => {
  const load = vi.fn(async () => 1).mockRejectedValueOnce(new Error('offline'))
  const panel = sharedImport(load)
  const opening = panel()
  expect(panel()).toBe(opening)
  await expect(opening).rejects.toThrow('offline')
  expect(await panel()).toBe(1)
  expect(await panel()).toBe(1)
  expect(load).toHaveBeenCalledTimes(2)
})

it('yields between imports, skips failures and cancels outstanding work', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('requestIdleCallback', undefined)
  const slow = vi.fn(() => new Promise(() => {}))
  const failed = vi.fn(async () => {
    throw new Error('offline')
  })
  const next = vi.fn(async () => {})
  const last = vi.fn(async () => {})
  const cancel = schedulePanelPreloads([slow, failed, next, last])
  expect(slow).not.toHaveBeenCalled()
  await vi.advanceTimersToNextTimerAsync()
  expect(slow).toHaveBeenCalledOnce()
  expect(failed).not.toHaveBeenCalled()
  await vi.advanceTimersToNextTimerAsync()
  await vi.advanceTimersToNextTimerAsync()
  expect(next).toHaveBeenCalledOnce()
  cancel()
  await vi.runAllTimersAsync()
  expect(last).not.toHaveBeenCalled()
})
