import { expect, test } from '@playwright/test'
import { comparisonPeriods } from '../src/lib/periodComparison'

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
  await page.route('**/api/servicem8/revenue-comparison?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    const date = params.get('date')!
    const period = comparisonPeriods(date).find(
      (p) => p.key === params.get('period'),
    )!
    const revenue = date === '2026-12-10' ? 25000 : 10000
    return route.fulfill({
      json: {
        periods: [
          {
            ...period,
            priorMetrics: { revenue, jobs: 1, ajv: revenue },
            currentMetrics: {
              revenue: period.key === 'day' ? null : 50000,
              jobs: period.key === 'day' ? null : 1,
              ajv: period.key === 'day' ? null : 50000,
            },
          },
        ],
        checkedAt: new Date().toISOString(),
        errors: [],
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.mobile-dashboard')).toBeVisible()
  await expect(page.locator('.desktop-dashboard')).toBeHidden()
  await expect(page.locator('.desktop-build')).toBeHidden()
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£199.00')
  const jobMeta = page.locator('.app-home-job-meta').first()
  await expect(jobMeta).toHaveText(/George\s*·\s*Work order/)
  await expect(jobMeta.locator('.app-home-engineer-dot')).toBeVisible()
  await expect(jobMeta.locator('.app-home-job-status-label')).toHaveCSS(
    'color',
    'rgb(40, 90, 155)',
  )
  await expect(page.locator('.topbar')).toBeHidden()
  await expect(page.locator('.app-revenue-panel')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  )
  await expect(page.locator('.app-home-date')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  )
  await expect(page.locator('.app-home-postcode')).toHaveCSS(
    'background-color',
    'rgb(242, 247, 254)',
  )
  await expect(page.locator('.mobile-tabbar')).toHaveCSS(
    'background-color',
    'rgba(255, 255, 255, 0.88)',
  )
  const refreshed = page.waitForRequest(
    (req) =>
      req.url().includes('/api/servicem8/dispatch?') &&
      new URL(req.url()).searchParams.get('fresh') === '1',
  )
  await page.getByRole('button', { name: 'Refresh Home' }).click()
  await refreshed
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£199.00')
  await page.getByLabel('Home reporting date').fill('2026-12-09')
  await expect(page.locator('.app-home-yoy')).toContainText('Last year £100.00')
  await expect(page.locator('.app-home-yoy .is-up')).toHaveText('+99.0%')
  await page
    .getByRole('group', { name: 'Revenue period' })
    .getByRole('button', { name: 'Week', exact: true })
    .click()
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£500.00')
  await expect(page.locator('.app-home-yoy .is-up')).toHaveText('+400.0%')
  await page
    .getByRole('group', { name: 'Revenue period' })
    .getByRole('button', { name: 'Day', exact: true })
    .click()
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£199.00')
  await expect(
    page
      .locator('.app-today-stats')
      .getByRole('link')
      .filter({ hasText: 'Average job value' }),
  ).toContainText('£199.00')
  await expect(
    page
      .locator('.app-home-engineers')
      .getByRole('link')
      .filter({ hasText: 'George' })
      .locator('strong'),
  ).toHaveText('1')
  await expect(
    page
      .locator('.app-home-engineers')
      .getByRole('link')
      .filter({ hasText: 'Jove' })
      .locator('strong'),
  ).toHaveText('0')
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  const today = await page.getByLabel('Home reporting date').inputValue()
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(
    page.getByRole('heading', { name: 'Yesterday', exact: true }),
  ).toBeVisible()
  expect(await page.getByLabel('Home reporting date').inputValue()).not.toBe(
    today,
  )
  await page.getByLabel('Home reporting date').fill('2026-12-10')
  await expect(page.locator('.app-home-yoy')).toContainText('Last year £250.00')
  await expect(page.locator('.app-home-yoy .is-down')).toHaveText('-20.4%')
  await expect(page.locator('.app-revenue-hero strong')).toHaveText('£199.00')
  await page
    .locator('.app-home-engineers')
    .getByRole('link')
    .filter({ hasText: 'George' })
    .click()
  await expect(page.getByLabel('Diary date')).toHaveValue('2026-12-10')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Home reporting date')).toHaveValue('2026-12-10')
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page.getByLabel('Home reporting date')).toHaveValue(today)
  const nav = page.getByRole('navigation', { name: 'Quick navigation' })
  await expect(nav).toHaveCSS('position', 'fixed')
  const bounds = await nav.boundingBox()
  expect(bounds?.x).toBeGreaterThan(0)
  await page.route('**/api/servicem8/dispatch/staff', (route) =>
    route.fulfill({
      json: {
        staff: [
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
        ],
        checkedAt: new Date().toISOString(),
      },
    }),
  )
  await page.route('**/api/servicem8/mobile-records?*', (route) => {
    const kind = new URL(route.request().url()).searchParams.get('kind')
    if (kind === 'client')
      return route.fulfill({
        json: {
          client: {
            id: 'client',
            name: 'Test Customer',
            address: 'Test location',
            billingAddress: '',
          },
        },
      })
    if (kind === 'job-contacts')
      return route.fulfill({ json: { contacts: [] } })
    if (kind === 'job-notes')
      return route.fulfill({ json: { notes: [], next: '' } })
    if (kind === 'history-ordered')
      return route.fulfill({ json: { jobs: [], next: '' } })
    if (kind !== 'job')
      return route.fulfill({ status: 503, json: { error: 'test_unavailable' } })
    return route.fulfill({
      json: {
        job: {
          id: 'job',
          clientId: 'client',
          number: '7000',
          status: 'Work Order',
          address: 'Test location',
          area: 'Test area',
          description: 'Test appointment',
          workDone: '',
          grossPence: 23880,
          completionDate: '',
          invoiceDate: '',
          paid: false,
        },
      },
    })
  })
  await nav.getByRole('tab', { name: 'Diary', exact: true }).click()
  await page
    .getByRole('link', { name: 'George Whitfield', exact: true })
    .click()
  await page.getByLabel('Diary date', { exact: true }).fill('2026-12-10')
  await page.getByRole('button', { name: /Select engineers:/ }).click()
  await page.getByRole('checkbox', { name: 'Jove Roberts' }).check()
  await page.getByRole('button', { name: 'Show 2 engineers' }).click()
  await expect(
    page.getByRole('button', { name: 'Select engineers: All engineers' }),
  ).toBeVisible()
  await expect(page.getByLabel('Diary date')).toHaveValue('2026-12-10')
  await page.getByRole('button', { name: /Select engineers:/ }).click()
  await page.getByRole('checkbox', { name: 'Jove Roberts' }).uncheck()
  await page.getByRole('button', { name: 'Show 1 engineer' }).click()
  await expect(
    page.getByRole('button', { name: 'Select engineers: George Whitfield' }),
  ).toBeVisible()
  await page.getByRole('link').filter({ hasText: 'Test appointment' }).click()
  await expect(page.getByRole('heading', { name: 'Job #7000' })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Diary date', { exact: true })).toHaveValue(
    '2026-12-10',
  )
  await page.getByRole('button', { name: 'calendar view', exact: true }).click()
  await expect(page.locator('.mh-timeline')).toBeVisible()
  await page.getByRole('button', { name: 'list view', exact: true }).click()
  await nav.getByRole('tab', { name: 'More workspaces' }).click()
  await expect(
    page.getByRole('heading', { name: 'More', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('link', { name: 'Revenue performance', exact: true })
    .first()
    .click()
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
