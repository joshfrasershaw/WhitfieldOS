import { test, expect } from '@playwright/test'
import { BarcodeFormat, QRCodeWriter } from '@zxing/library'

type MockProduct = {
  id: string
  sku: string
  code: string
  name: string
  quantity: number
  version: number
  cost_price: number | null
  sale_price: number | null
  supplier: string | null
}

test('continuous stocktake counts each label once, creates unknown products and pauses on failed saves', async ({
  page,
}) => {
  // A synthetic camera supplies real QR frames to the actual ZXing decoder.
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 480
    const context = canvas.getContext('2d')!
    const draw = (pixels: number[][] | null) => {
      context.fillStyle = '#fff'
      context.fillRect(0, 0, 480, 480)
      if (!pixels) return
      const scale = Math.floor(384 / pixels.length)
      const offset = Math.floor((480 - pixels.length * scale) / 2)
      context.fillStyle = '#000'
      pixels.forEach((row, y) =>
        row.forEach((pixel, x) => {
          if (pixel)
            context.fillRect(
              offset + x * scale,
              offset + y * scale,
              scale,
              scale,
            )
        }),
      )
    }
    draw(null)
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => canvas.captureStream(15),
    })
    const originalPlay = HTMLAudioElement.prototype.play
    let beeps = 0
    HTMLAudioElement.prototype.play = function () {
      return originalPlay.call(this).then(() => {
        beeps++
      })
    }
    Object.assign(window, {
      drawStocktakeBarcode: draw,
      stocktakeBeeps: () => beeps,
    })
  })
  async function showCode(code: string | null) {
    const matrix = code
      ? new QRCodeWriter().encode(code, BarcodeFormat.QR_CODE, 0, 0, new Map())
      : null
    const pixels = matrix
      ? Array.from({ length: matrix.getHeight() }, (_, y) =>
          Array.from({ length: matrix.getWidth() }, (_, x) =>
            Number(matrix.get(x, y)),
          ),
        )
      : null
    await page.evaluate((data) => {
      ;(
        window as unknown as {
          drawStocktakeBarcode: (p: number[][] | null) => void
        }
      ).drawStocktakeBarcode(data)
    }, pixels)
  }
  const makeProduct = (code: string, name: string): MockProduct => ({
    id: code,
    sku: 'WFS-' + code,
    code,
    name,
    quantity: 0,
    version: 1,
    cost_price: null,
    sale_price: null,
    supplier: null,
  })
  const stock = new Map([
    ['ITEM-A', makeProduct('ITEM-A', 'Product A')],
    ['ITEM-B', makeProduct('ITEM-B', 'Product B')],
    ['FAIL', makeProduct('FAIL', 'Failed product')],
  ])
  const writes: Record<string, unknown>[] = []
  await page.route('**/api/inventory**', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      const code = new URL(req.url()).searchParams.get('code')
      await route.fulfill({ json: { product: stock.get(code ?? '') ?? null } })
      return
    }
    const payload = req.postDataJSON()
    writes.push(payload)
    if (payload.action === 'create') {
      const product = {
        ...makeProduct(payload.code, payload.name),
        quantity: payload.quantity,
      }
      stock.set(product.code, product)
      await route.fulfill({ json: { product } })
      return
    }
    const product = stock.get(payload.id)!
    if (product.code === 'FAIL') {
      await route.fulfill({ status: 503, json: { error: 'Unavailable' } })
      return
    }
    expect(payload.action).toBe('add')
    expect(payload.quantity).toBe(1)
    expect(payload.version).toBe(product.version)
    product.quantity++
    product.version++
    await route.fulfill({ json: { product } })
  })
  await page.goto('/inventory')
  await page.getByRole('button', { name: /Stock take/ }).click()
  await page.getByRole('button', { name: '+1 mode' }).click()
  const beepCount = () =>
    page.evaluate(() =>
      (window as unknown as { stocktakeBeeps: () => number }).stocktakeBeeps(),
    )
  await expect.poll(beepCount).toBe(1)
  await page.getByRole('button', { name: 'Test beep' }).click()
  await expect.poll(beepCount).toBe(2)
  await showCode('ITEM-A')
  await expect(
    page.getByText('Product A · +1 added · 1 in stock'),
  ).toBeVisible()
  await expect(page.getByText('1 units added this session')).toBeVisible()
  await page.waitForTimeout(1250)
  expect(writes).toHaveLength(1)
  await expect.poll(beepCount).toBe(3)
  await showCode('ITEM-B')
  await expect(
    page.getByText('Product B · +1 added · 1 in stock'),
  ).toBeVisible()
  await showCode(null)
  await page.waitForTimeout(1500)
  await showCode('ITEM-B')
  await expect(
    page.getByText('Product B · +1 added · 2 in stock'),
  ).toBeVisible()
  await showCode('NEW')
  await expect(page.getByRole('heading', { name: 'New product' })).toBeVisible()
  await expect(
    page.getByText('Barcode not registered.', { exact: false }),
  ).toBeVisible()
  await expect(page.locator('#inventory-quantity')).toHaveValue('1')
  await expect.poll(beepCount).toBe(5)
  await page
    .getByLabel('Product name', { exact: true })
    .fill('New product from scan')
  await page.getByRole('button', { name: 'Save & scan next' }).click()
  await expect(page.getByText('4 units added this session')).toBeVisible()
  await expect(
    page.getByText('New product from scan saved · 1 in stock'),
  ).toBeVisible()
  await page.waitForTimeout(1250)
  expect(writes).toHaveLength(4)
  await expect.poll(beepCount).toBe(6)
  await showCode('FAIL')
  await expect(
    page.getByText('Save not confirmed for FAIL.', { exact: false }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Resume +1 scanning' }),
  ).toBeVisible()
  await page.waitForTimeout(1000)
  expect(writes).toHaveLength(5)
  await expect.poll(beepCount).toBe(6)
  await expect(page.getByText('4 units added this session')).toBeVisible()
})
