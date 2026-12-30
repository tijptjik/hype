// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte/pure'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StatsPips from '#lib/bits/custom/featureStats/components/StatsPips.svelte'

beforeEach(() => vi.useRealTimers())
afterEach(cleanup)

it('keeps delegated status labels and tri-state colors current without tooltip trees', async () => {
  const view = render(StatsPips, {
    title: 'Content',
    tooltipMode: 'native',
    statuses: { Published: true, 'No description': false, 'Translation pending': null },
  })
  expect(screen.getByRole('img', { name: 'Published · Yes' }).className).toContain(
    '--ok',
  )
  expect(screen.getByRole('img', { name: 'No description · No' }).className).toContain(
    '--error',
  )
  expect(
    screen.getByRole('img', { name: 'Translation pending · Partial' }).className,
  ).toContain('--pending')
  expect(
    screen.getByRole('img', { name: 'Published · Yes' }).getAttribute('data-tooltip'),
  ).toBe('Published · Yes')
  expect(view.container.querySelector('[data-tooltip-trigger]')).toBeNull()
  await view.rerender({
    title: 'Content',
    tooltipMode: 'native',
    statuses: { 'Not published': false },
  })
  expect(screen.queryByRole('img', { name: 'Published · Yes' })).toBeNull()
  expect(screen.getByRole('img', { name: 'Not published · No' }).className).toContain(
    '--error',
  )
})
