import { expect, test } from '@playwright/test'

test('installable app has real PNG icons and standalone manifest', async ({
  request,
}) => {
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBeTruthy()
  const manifest = await response.json()
  expect(manifest.name).toBe('WhitfieldOS')
  expect(manifest.display).toBe('standalone')
  expect(manifest.scope).toBe('/')
  for (const size of [180, 192, 512]) {
    const icon = await request.get('/icons/whitfield-' + size + '.png')
    expect(icon.ok()).toBeTruthy()
    const body = await icon.body()
    expect(body.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    )
    expect(body.readUInt32BE(16)).toBe(size)
    expect(body.readUInt32BE(20)).toBe(size)
  }
})

test('mobile shortcuts and navigation drawer work without horizontal overflow', async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width || 1000) > 800,
    'Mobile application layout',
  )
  await page.route('**/api/servicem8/**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"test_offline"}',
    }),
  )
  await page.goto('/')
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveAttribute(
    'href',
    '/icons/whitfield-180.png',
  )
  const navigation = page.getByRole('navigation', { name: 'Quick navigation' })
  await expect(navigation).toBeVisible()
  await navigation.getByRole('link', { name: 'Routes' }).click()
  await expect(page).toHaveURL(/\/route-planner$/)
  await expect(
    page.getByRole('heading', { name: 'Route Planner', exact: true }),
  ).toBeVisible()
  await navigation.getByRole('link', { name: 'More workspaces' }).click()
  await expect(
    page.getByRole('heading', { name: 'More', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Customers', exact: true }),
  ).toBeVisible()
  await expect(navigation).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy()
})
