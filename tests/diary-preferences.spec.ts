import { test, expect } from '@playwright/test'
test('engineer preferences hide placeholders, reorder and survive reload', async ({
  page,
}) => {
  await page.route('**/api/servicem8/dispatch?*', (route) =>
    route.fulfill({
      json: {
        checkedAt: new Date().toISOString(),
        staff: [
          '(3) - -',
          '(Office) -',
          'Maps TV',
          '(2) - Jove Roberts',
          '(1) - George Whitfield',
        ].map((name, i) => ({
          id: String(i),
          name,
          point: null,
          locationAt: '',
          status: '',
        })),
        jobs: [],
        activities: [],
      },
    }),
  )
  await page.goto('/dispatch')
  const mobile = (page.viewportSize()?.width || 1000) <= 800
  const names = mobile
    ? page.locator('.wos-agenda-group header strong')
    : page.locator('.wos-diary-row .wos-engineer strong')
  await expect(names).toHaveText(['George Whitfield', 'Jove Roberts'])
  await page.getByRole('button', { name: 'Engineers', exact: true }).click()
  await page
    .getByRole('button', { name: 'Move (2) - Jove Roberts up', exact: true })
    .click()
  await expect(names).toHaveText(['Jove Roberts', 'George Whitfield'])
  await page.getByRole('checkbox', { name: 'Maps TV', exact: true }).check()
  await expect(names).toHaveText([
    'Jove Roberts',
    'George Whitfield',
    'Maps TV',
  ])
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.reload()
  await expect(names).toHaveText([
    'Jove Roberts',
    'George Whitfield',
    'Maps TV',
  ])
  if (mobile) {
    await page.getByRole('button', { name: 'Timeline', exact: true }).click()
    await expect(
      page.getByRole('region', { name: 'Time based engineer diary' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Agenda', exact: true }).click()
    await expect(page.locator('.wos-mobile-agenda')).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Quick navigation' })
    await expect(nav).toHaveCSS('position', 'fixed')
    const box = await nav.boundingBox()
    expect(box?.x).toBeGreaterThan(0)
    expect((box?.x || 0) + (box?.width || 0)).toBeLessThan(
      page.viewportSize()!.width,
    )
  }
})
