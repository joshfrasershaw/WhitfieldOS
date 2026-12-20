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
