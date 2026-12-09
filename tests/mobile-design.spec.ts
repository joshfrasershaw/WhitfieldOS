import { expect, test } from '@playwright/test'

test('mobile workspace has its own home, floating navigation and retained diary context', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width || 1000) > 800, 'Mobile design')
  await page.route('**/api/servicem8/**', (route) =>
    route.fulfill({ status: 503, json: { error: 'test_unavailable' } }),
  )
  await page.route('**/api/servicem8/dispatch?*', (route) => {
    const date = new URL(route.request().url()).searchParams.get('start')!
    const staff = [
      {
        id: 'george',
        name: '(1) - George Whitfield',
        point: null,
        locationAt: '',
        status: '',
      },
      {
        id: 'jove',
        name: '(2) - Jove Roberts',
        point: null,
        locationAt: '',
        status: '',
      },
    ]
    return route.fulfill({
      json: {
        checkedAt: new Date().toISOString(),
        staff,
        jobs: [
          {
            id: 'job',
            number: '7000',
            title: 'Test appointment',
            status: 'Work Order',
            excluded: false,
            area: 'Test area',
            address: 'Test location',
            point: { lat: 52.7, lng: -2.7 },
            valuePence: 19900,
            completionDay: '',
            scheduledEndDay: date,
            invoiceDay: '',
          },
        ],
        activities: [
          {
            id: 'activity',
            jobId: 'job',
            staffId: 'george',
            start: date + ' 09:00:00',
            end: date + ' 10:00:00',
          },
        ],
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.mobile-dashboard')).toBeVisible()
  await expect(page.locator('.desktop-dashboard')).toBeHidden()
  await expect(page.locator('.desktop-build')).toBeHidden()
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£199.00')
  const nav = page.getByRole('navigation', { name: 'Quick navigation' })
  await expect(nav).toHaveCSS('position', 'fixed')
  const bounds = await nav.boundingBox()
  expect(bounds?.x).toBeGreaterThan(0)
  await nav.getByRole('link', { name: 'Diary', exact: true }).click()
  await expect(page.locator('.app-date-strip')).toBeVisible()
  await page.getByLabel('Start date', { exact: true }).fill('2026-12-10')
  const appointment = page
    .locator('.wos-mobile-agenda')
    .getByRole('button')
    .filter({ hasText: 'Test appointment' })
  await appointment.click()
  await expect(
    page.getByRole('dialog', { name: 'Appointment details' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Close details' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Appointment details' }),
  ).toBeHidden()
  await nav.getByRole('link', { name: 'Home', exact: true }).click()
  await nav.getByRole('link', { name: 'Diary', exact: true }).click()
  await expect(page.getByLabel('Start date', { exact: true })).toHaveValue(
    '2026-12-10',
  )
  await nav.getByRole('button', { name: 'More workspaces' }).click()
  await expect(page.locator('.mobile-sheet-title')).toBeVisible()
  await page.getByRole('button', { name: 'Close menu' }).click()
  await nav.getByRole('link', { name: 'Revenue', exact: true }).click()
  await page
    .locator('.app-period-tabs')
    .getByRole('button', { name: 'Month', exact: true })
    .click()
  await expect(page.locator('.app-period-active h3')).toHaveText(
    'Month to date',
  )
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy()
})
