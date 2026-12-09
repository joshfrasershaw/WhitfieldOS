import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

async function expectInsideMap(pin: Locator, map: Locator) {
  await expect(pin).toBeVisible()
  await expect(pin).toHaveCSS('position', 'absolute')
  await expect
    .poll(async () => {
      const p = await pin.boundingBox()
      const m = await map.boundingBox()
      return (
        !!p &&
        !!m &&
        p.x >= m.x &&
        p.y >= m.y &&
        p.x + p.width <= m.x + m.width &&
        p.y + p.height <= m.y + m.height
      )
    })
    .toBe(true)
}

test('renders booked route and prospective postcode within the map', async ({
  page,
}) => {
  await page.route('**/api/servicem8/dispatch?*', async (route) => {
    const date = new URL(route.request().url()).searchParams.get('start')!
    const points = [
      { lat: 52.71, lng: -2.75 },
      { lat: 52.86, lng: -2.55 },
      { lat: 52.97, lng: -2.68 },
    ]
    const jobs = points.map((point, i) => ({
      id: 'job-' + i,
      excluded: false,
      number: String(7000 + i),
      title: 'Test job',
      status: 'Work Order',
      address: 'SY1 1AA',
      area: 'Test area',
      point,
      valuePence: 19900,
      completionDay: '',
      scheduledEndDay: date,
      invoiceDay: '',
    }))
    await route.fulfill({
      json: {
        checkedAt: new Date().toISOString(),
        staff: [
          {
            id: 'engineer',
            name: 'Test engineer',
            point: points[0],
            locationAt: '',
            status: '',
          },
        ],
        jobs,
        activities: jobs.map((j, i) => ({
          id: 'activity-' + i,
          jobId: j.id,
          staffId: 'engineer',
          start: date + ' 0' + (6 + i) + ':00:00',
          end: date + ' 0' + (7 + i) + ':00:00',
        })),
      },
    })
  })
  await page.route('https://api.postcodes.io/postcodes/**', (route) =>
    route.fulfill({
      json: {
        result: { latitude: 52.8, longitude: -2.7, postcode: 'SY1 1AA' },
      },
    }),
  )
  // Keep test hermetic: tile network access isn't required to verify overlays.
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8eee4"/></svg>',
    }),
  )
  await page.goto('/route-planner')
  const map = page.getByLabel('Interactive street map')
  await expect(map.locator('.wos-route-stop-pin')).toHaveCount(3)
  await expect(page.locator('.wos-route-toolbar')).toHaveCSS(
    'display',
    /grid|flex/,
  )
  for (const pin of await map.locator('.wos-route-stop-pin').all())
    await expectInsideMap(pin, map)
  await expect(
    map.locator('.wos-route-lines polyline[stroke="#2869a6"]'),
  ).toBeVisible()
  await expect(map.locator('.wos-route-scale')).toBeVisible()
  const marker = map.locator('.wos-route-stop-pin').first()
  await expect
    .poll(async () => (await marker.boundingBox())?.width ?? 100)
    .toBeLessThanOrEqual(24)
  const originalHeight = (await map.boundingBox())!.height
  await page.getByRole('button', { name: 'Expand map' }).click()
  await expect
    .poll(async () => (await map.boundingBox())?.height ?? 0)
    .toBeGreaterThan(originalHeight)
  for (const pin of await map.locator('.wos-route-stop-pin').all())
    await expectInsideMap(pin, map)
  await page.getByRole('button', { name: 'Reduce map' }).click()
  await page.getByLabel('Where is the new job?').fill('SY1 1AA')
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  const candidate = map.getByRole('button', { name: 'Prospective job SY1 1AA' })
  await expectInsideMap(candidate, map)
  await expect(map.locator('polyline[stroke-dasharray]')).toBeVisible()
  await expect(page.locator('.wos-route-fit')).toContainText(
    'Best geographic insertion',
  )
  await page.getByRole('button', { name: 'Next day' }).click()
  await expectInsideMap(candidate, map)
  await expect(map.locator('.wos-route-stop-pin')).toHaveCount(3)
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    )
    .toBe(true)
})
