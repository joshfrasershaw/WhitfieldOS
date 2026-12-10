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
  await navigation.getByRole('tab', { name: 'Routes' }).click()
  await expect(page).toHaveURL(/\/route-planner$/)
  await expect(
    page.getByRole('heading', { name: 'Route Planner', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.topbar')).toBeHidden()
  await page.getByRole('button', { name: 'Build a route' }).click()
  await expect(page.getByLabel('Start postcode', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Postcode', { exact: true })).toBeVisible()
  await navigation.getByRole('tab', { name: 'More workspaces' }).click()
  await expect(
    page.getByRole('heading', { name: 'More', exact: true }),
  ).toBeVisible()
  await expect(
    navigation.getByRole('tab', { name: 'Customers', exact: true }),
  ).toBeVisible()
  await expect(navigation).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy()
})

test('customer hub opens records, search and recent customers', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width || 1000) > 800, 'Mobile customer hub')
  const customer = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Test Customer',
    address: 'Test address',
    billingAddress: '',
  }
  await page.route('**/api/servicem8/mobile-records?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    if (params.get('kind') === 'clients')
      return route.fulfill({ json: { clients: [customer], next: '' } })
    if (params.get('kind') === 'client')
      return route.fulfill({ json: { client: customer } })
    if (params.get('kind') === 'messages')
      return route.fulfill({ json: { messages: [], nextOffset: null } })
    return route.fulfill({ status: 503, json: { error: 'test_unavailable' } })
  })
  await page.goto('/clients')
  const nav = page.getByRole('navigation', { name: 'Quick navigation' })
  await expect(
    nav.getByRole('tab', { name: 'Customers', exact: true }),
  ).toHaveClass('active')
  await expect(
    page.getByRole('heading', { name: 'Customers', exact: true }),
  ).toBeVisible()
  await page.getByLabel('Search customers').fill('07700900123')
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  await expect(page.getByLabel('Search customers')).toHaveValue('07700900123')
  await page.getByRole('link').filter({ hasText: 'Test Customer' }).click()
  await expect(
    page.getByRole('heading', { name: 'Test Customer' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Message history' }).click()
  await expect(page.getByRole('heading', { name: 'Messaging' })).toBeVisible()
  await nav.getByRole('tab', { name: 'Customers', exact: true }).click()
  await expect(
    page.getByRole('link').filter({ hasText: 'Test Customer' }),
  ).toBeVisible()
  await page.getByLabel('Add customer').click()
  await expect(
    page.getByRole('heading', { name: 'Add customer' }),
  ).toBeVisible()
})

test('mobile glass navigation tracks drag and supports keyboard and reduced motion', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width || 1000) > 800, 'Mobile tab bar')
  await page.route('**/api/servicem8/**', (route) =>
    route.fulfill({ status: 503, json: { error: 'test_unavailable' } }),
  )
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Quick navigation' })
  const home = nav.getByRole('tab', { name: 'Home' })
  const customers = nav.getByRole('tab', { name: 'Customers' })
  await expect(home).toHaveAttribute('aria-selected', 'true')
  await expect(nav.getByRole('tab')).toHaveCount(5)
  const a = (await home.boundingBox())!,
    b = (await customers.boundingBox())!
  expect(a.height).toBeGreaterThanOrEqual(44)
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await expect(nav.locator('.w-glass-track')).toHaveClass(/is-pressed/)
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
  await expect(customers).toHaveClass('active')
  await expect(page).toHaveURL(/\/$/)
  await page.mouse.up()
  await expect(page).toHaveURL(/\/clients$/)
  await expect(customers).toHaveAttribute('aria-selected', 'true')
  await customers.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/\/more$/)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(nav.locator('.w-glass-lens')).toHaveCSS(
    'transition-duration',
    '0s',
  )
  await expect(nav.getByRole('tab', { name: 'More workspaces' })).toHaveCSS(
    'color',
    'rgb(40, 90, 155)',
  )
})

test('customer jobs open the job diary and linked certificate', async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width || 1000) > 800,
    'Mobile customer workflow',
  )
  const id = '123e4567-e89b-12d3-a456-426614174000'
  const jobId = '123e4567-e89b-12d3-a456-426614174001'
  const docId = '123e4567-e89b-12d3-a456-426614174002'
  const client = {
    id,
    name: 'Test Customer',
    address: 'Test address',
    billingAddress: '',
  }
  const job = {
    id: jobId,
    clientId: id,
    number: '123',
    status: 'Work Order',
    address: 'Test address',
    area: '',
    description: 'Test boiler service',
    workDone: '',
    grossPence: 23880,
    completionDate: '',
    invoiceDate: '',
    paid: false,
  }
  await page.route('**/api/servicem8/mobile-records?*', (route) => {
    const kind = new URL(route.request().url()).searchParams.get('kind')
    if (kind === 'client') return route.fulfill({ json: { client } })
    if (kind === 'history-ordered')
      return route.fulfill({ json: { jobs: [job], next: '' } })
    if (kind === 'job') return route.fulfill({ json: { job } })
    if (kind === 'job-contacts')
      return route.fulfill({
        json: {
          contacts: [
            {
              id: docId,
              name: 'Billing Person',
              type: 'billing',
              email: 'billing@example.test',
              phone: '',
              mobile: '',
            },
          ],
        },
      })
    if (kind === 'job-notes')
      return route.fulfill({
        json: {
          notes: [
            { id: docId, note: 'Engineer test note', timestamp: '2026-12-10' },
          ],
          next: '',
        },
      })
    if (kind === 'job-documents')
      return route.fulfill({
        json: {
          documents: [
            {
              id: docId,
              name: 'Gas safety certificate',
              source: '',
              timestamp: '',
            },
          ],
          next: '',
        },
      })
    return route.fulfill({ status: 503, json: { error: 'test_unavailable' } })
  })
  await page.goto('/clients/' + id)
  await page
    .getByRole('link')
    .filter({ hasText: 'Test boiler service' })
    .click()
  await expect(page.getByRole('heading', { name: 'Job #123' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Billing contact' }),
  ).toBeVisible()
  await expect(page.getByText('Engineer test note')).toBeVisible()
  await page.getByRole('button', { name: 'Documents', exact: true }).click()
  await expect(
    page.getByRole('link', { name: /Gas safety certificate/ }),
  ).toHaveAttribute(
    'href',
    '/api/servicem8/mobile-document?job=' + jobId + '&id=' + docId,
  )
})
