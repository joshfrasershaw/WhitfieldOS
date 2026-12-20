import { expect, test } from '@playwright/test'

test('Passport loads customer records, filters documents and opens the protected file route', async ({
  page,
}) => {
  const jobId = '33333333-3333-4333-8333-333333333333'
  const certId = '66666666-6666-4666-8666-666666666666'
  await page.route('**/api/passport', (route) =>
    route.fulfill({
      json: {
        customer: { name: 'Example Customer', address: 'Example property' },
        checkedAt: '2026-12-20T12:00:00Z',
        documentsIncomplete: false,
        appointmentsIncomplete: false,
        jobs: [
          {
            id: jobId,
            title: 'Boiler service',
            status: 'Completed',
            number: '123',
            date: '2026-02-01',
            completedDate: '2026-02-01',
            invoiceDate: '',
            invoiceSent: false,
            grossPence: null,
            paid: false,
            workDone: 'Service completed',
          },
        ],
        documents: [
          {
            id: certId,
            jobId,
            jobNumber: '123',
            category: 'certificate',
            name: 'Gas safety certificate',
            date: '2026-02-01',
          },
        ],
        appointments: [],
      },
    }),
  )
  await page.route('**/api/passport/heating', (route) =>
    route.fulfill({ json: { record: null } }),
  )
  await page.goto('/passport')
  await expect(
    page.getByRole('heading', { name: 'Hello Example' }),
  ).toBeVisible()
  await expect(
    page.getByText('Example property', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Customer app navigation' }),
  ).toBeVisible()
  await expect(page.locator('.sidebar')).toHaveCount(0)
  await expect(page.getByText('Model not recorded')).toBeVisible()
  await expect(page.getByText('No warranty certificate on file')).toBeVisible()
  await expect(page.locator('.wc-hero img')).toBeVisible()
  await expect(page.locator('.wc-product img')).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator('.wc-product img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0)
  await page.screenshot({
    path: `test-results/whitfield-app-${test.info().project.name}.png`,
    fullPage: true,
  })
  await page
    .getByRole('button', { name: 'Service history', exact: true })
    .click()
  await page.getByText('Boiler service', { exact: true }).click()
  await expect(page.getByText('Service completed')).toBeVisible()
  await page
    .getByRole('button', { name: 'Records', exact: true })
    .first()
    .click()
  await page.getByRole('button', { name: 'Documents and certificates' }).click()
  await expect(
    page.getByRole('link', { name: 'Open PDF: Gas safety certificate' }),
  ).toHaveAttribute(
    'href',
    '/api/passport/document?id=' + certId + '&job=' + jobId,
  )
  await page
    .getByRole('searchbox', { name: 'Search records' })
    .fill('not-present')
  await expect(page.getByText('No matching documents.')).toBeVisible()
  await page
    .getByRole('button', { name: 'Records', exact: true })
    .first()
    .click()
  await page
    .getByRole('button', { name: 'Warranty cover', exact: true })
    .click()
  await expect(
    page.getByText('No warranty certificates found on file.'),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Records', exact: true })
    .first()
    .click()
  await page.getByRole('button', { name: 'Appointments', exact: true }).click()
  await expect(page.getByText('No upcoming appointments found.')).toBeVisible()
  await page.getByRole('button', { name: 'Contact', exact: true }).click()
  await expect(
    page.getByRole('link', { name: 'Call 01743 624 123' }),
  ).toHaveAttribute('href', 'tel:+441743624123')
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await expect(
    page.getByRole('link', { name: 'Return to Whitfield OS' }),
  ).toHaveAttribute('href', '/')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
test('Passport handles unavailable API without displaying mock customer data', async ({
  page,
}) => {
  await page.route('**/api/passport', (route) =>
    route.fulfill({ status: 401, json: { error: 'staff_sign_in_required' } }),
  )
  await page.goto('/passport')
  await expect(page.getByText('Records unavailable')).toBeVisible()
  await expect(page.getByText('Connected to ServiceM8')).toHaveCount(0)
})

test('customer adds and edits boiler details, reloads and sees them in the staff customer record', async ({
  page,
}) => {
  const id = '11111111-1111-4111-8111-111111111111'
  let record: {
    details: Record<string, string>
    updatedAt: string
    source: string
    version: string
  } | null = null
  await page.route('**/api/passport', (route) =>
    route.fulfill({
      json: {
        customer: { name: 'Example Customer', address: 'Example property' },
        checkedAt: '2026-12-20T12:00:00Z',
        jobs: [],
        documents: [],
        appointments: [],
        documentsIncomplete: false,
        appointmentsIncomplete: false,
      },
    }),
  )
  await page.route('**/api/passport/heating', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      expect(body.expectedVersion).toBe(record?.version ?? null)
      record = {
        details: body.details,
        updatedAt: '2026-12-20T12:00:00Z',
        source: 'customer',
        version: crypto.randomUUID(),
      }
    }
    await route.fulfill({ json: { record } })
  })
  await page.route('**/api/customers/heating?*', (route) => {
    expect(new URL(route.request().url()).searchParams.get('client')).toBe(id)
    return route.fulfill({ json: { record } })
  })
  await page.route('**/api/servicem8/mobile-records?*', (route) => {
    const kind = new URL(route.request().url()).searchParams.get('kind')
    return route.fulfill({
      json:
        kind === 'client'
          ? {
              client: {
                id,
                name: 'Example Customer',
                address: 'Example property',
                billingAddress: '',
              },
            }
          : { jobs: [], clients: [], contacts: [], next: null },
    })
  })
  page.setDefaultTimeout(8000)
  await page.goto('/passport')
  await page.getByRole('button', { name: /Your heating system/ }).click()
  await page.getByLabel('Manufacturer').fill('Worcester Bosch')
  await page.getByLabel('Model', { exact: true }).fill('2000')
  await page.getByLabel('Installation year (approximate)').fill('2020')
  await page
    .getByRole('combobox', { name: 'Fuel', exact: true })
    .selectOption('Natural gas')
  await page.getByRole('button', { name: 'Save boiler details' }).click()
  await expect(page.getByText('Boiler details saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Home', exact: true }).last().click()
  await expect(
    page.getByText('Worcester Bosch 2000', { exact: true }),
  ).toBeVisible()
  await expect(page.locator('.wc-product img')).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByText('Worcester Bosch 2000', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Your heating system/ }).click()
  await page.getByRole('button', { name: 'Edit boiler details' }).click()
  await expect(page.getByLabel('Manufacturer')).toHaveValue('Worcester Bosch')
  await page.getByLabel('Output (kW)').fill('25')
  await page.getByRole('button', { name: 'Save boiler details' }).click()
  await expect(page.getByText('Boiler details saved.')).toBeVisible()
  await page.goto('/clients/' + id)
  await expect(
    page.getByRole('heading', { name: 'Heating system' }),
  ).toBeVisible()
  await expect(page.getByText('Worcester Bosch', { exact: true })).toBeVisible()
  await expect(page.getByText('2000', { exact: true })).toBeVisible()
  await expect(page.getByText('25', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Customer-supplied · Not engineer-verified'),
  ).toBeVisible()
})
