import { expect, test } from '@playwright/test'

test('dark mode persists and remains available across the workspace', async ({
  page,
}) => {
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Dark mode', exact: true })
  const root = page.locator('html')

  await expect(toggle).toBeVisible()
  await expect(root).toHaveAttribute('data-theme', 'light')
  await toggle.click()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(root).toHaveCSS('color-scheme', 'dark')

  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')

  for (const path of ['/route-planner', '/triage', '/inventory']) {
    await page.goto(path)
    await expect(toggle).toBeVisible()
    await expect(root).toHaveAttribute('data-theme', 'dark')
  }

  await toggle.click()
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'light')
})
