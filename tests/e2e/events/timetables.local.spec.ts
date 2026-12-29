// TESTS
import { expect, test } from '@playwright/test'

// Requires scripts/events/timetables.py on a private test persona.
for (const width of [1440, 390]) {
  test(
    'edition switching and donor reservations at ' + width + 'px',
    async ({ page }) => {
      test.setTimeout(100000)
      await page.setViewportSize({ width, height: 900 })
      expect((await page.goto('/admin'))?.ok()).toBe(true)
      expect(new URL(page.url()).pathname).toMatch(/^\/admin(?:\/|$)/)
      const session = await page.request.get('/api/auth/get-session')
      expect((await session.json()).user.id).toBe('hype-local-agent-admin')
      await page.goto('/events/vGBvWfSZNELM')
      for (const [date, count] of [
        ['2025-09-17', 13],
        ['2024-11-16', 4],
        ['2026-02-27', 11],
      ] as const) {
        const button = page.getByRole('button', { name: date, exact: true })
        await button.click()
        const section = page.locator('section').filter({ has: button }).last()
        await expect(section.locator(':scope > details > summary')).toHaveCount(count)
        await section.locator(':scope > details > summary').first().click()
        await expect(section.locator(':scope > details[open] span')).toHaveCount(9)
        await expect(section.locator(':scope > details[open] span').last()).toHaveText(
          '22:00',
        )
      }
      await page.goto('/events/UMsz5DHb29Lx')
      const donors = page
        .locator('section')
        .filter({ hasText: 'Pickups · Next 31 days' })
        .last()
      const marker = donors.locator('button.maplibregl-marker')
      await expect(marker).toHaveCount(1)
      await marker.click()
      await expect(donors.locator(':scope > details > summary')).toContainText(
        /Next available|Available now/,
      )
      const reserved = donors.getByText('Your reservation', { exact: true })
      const before = await reserved.count()
      await donors.getByRole('button', { name: 'Claim pickup' }).first().click()
      await expect(reserved).toHaveCount(before + 1)
      await expect(marker).toHaveCount(1)
      await page.reload()
      await marker.click()
      await expect(reserved).toHaveCount(before + 1)
    },
  )
}
