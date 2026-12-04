import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { chromium, expect } from '@playwright/test'

// Run against a running shop. EDGE_CHANNEL=msedge uses an installed Edge browser.
const base = process.env.SHOP_URL || 'http://127.0.0.1:3000'
const require = createRequire(import.meta.url)
const browser = await chromium.launch({ channel: process.env.EDGE_CHANNEL || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
const result = { checkedAt: new Date().toISOString(), browser: browser.version(), products: [], checks: [] }
const samples = [
  ['00432401', 'Serum', 'Aroma zone Sérum Niacinamide 10%, cuivre & zinc', 'Niacinamide', 936],
  ['3401345935571', 'Cleanser', 'Bioderma Sensibio H2O Micellar Water', 'XYLITOL', 6912],
  ['4005808890576', 'Cream', 'NIVEA Soft Moisturising Cream', 'Glycerin', 753],
  ['3337875597395', 'Lotion', 'CeraVe Hydraterende Melk', 'GLYCERIN', 753],
]
const expectLive = { timeout: 35000 }
try {
  for (const [barcode, category, name, term, cid] of samples) {
    await page.goto(base)
    const tile = page.getByRole('link', { name, exact: true })
    await tile.click()
    await expect(page).toHaveURL(base + '/product.html?barcode=' + barcode)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    assert.equal(await page.locator('#product-photo').evaluate(async img => { await img.decode(); return img.naturalWidth > 0 }), true)
    const summary = page.getByText('Show ingredients', { exact: true })
    await summary.focus()
    const labelResponse = page.waitForResponse(r => r.url().endsWith('/api/labels/' + barcode))
    await page.keyboard.press('Enter')
    const label = await (await labelResponse).json()
    assert.equal(label.saved, false, 'Live label required')
    assert.ok(label.ingredients.includes(term))
    await expect(page.locator('#label-text')).toHaveText(label.text)
    const compoundResponse = page.waitForResponse(r => r.url().includes('/compound?name='))
    await page.getByLabel('Select an ingredient').selectOption(term)
    const compound = await (await compoundResponse).json()
    assert.equal(compound.cid, cid)
    await expect(page.locator('#compound')).toContainText(compound.chemicalName, expectLive)
    assert.ok(compound.alternatives.length)
    await expect(page.locator('#compound')).toContainText(compound.alternatives[0])
    await expect(page.locator('#compound a')).toHaveAttribute('href', 'https://pubchem.ncbi.nlm.nih.gov/compound/' + cid)
    await expect(page.locator('#label-source a').first()).toHaveAttribute('href', 'https://world.openbeautyfacts.org/product/' + barcode)
    await expect(page.locator('#label-text')).toBeVisible()
    result.products.push({ barcode, name, selected: term, label, compound })
    if (category === 'Cream') {
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
      const audit = await page.evaluate(() => window.axe.run(document, { runOnly: {
        type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      } }))
      const summary = { page: page.url(), checkedAt: audit.timestamp, engine: audit.testEngine,
        passRules: audit.passes.length, violations: audit.violations.map(v => v.id),
        manualReview: audit.incomplete.map(v => v.id) }
      await writeFile('evidence/accessibility-check.json', JSON.stringify(summary, null, 2) + '\n')
      assert.deepEqual(summary.violations, [])
      await page.screenshot({ path: 'evidence/product-and-ingredient.png', fullPage: true })
      await page.getByLabel('Select an ingredient').selectOption('Parfum')
      await expect(page.locator('#lookup-status')).toContainText('No single PubChem record')
      await expect(page.locator('#compound a')).toHaveCount(0)
      await page.getByRole('button', { name: 'Add to bag' }).click()
      await page.getByRole('link', { name: 'View bag' }).click()
      await expect(page.locator('#bag-items')).toContainText(name)
      await expect(page.locator('#subtotal')).toHaveText('Subtotal £6.50')
      await page.reload()
      await page.getByRole('button', { name: 'Remove one ' + name }).click()
      await expect(page.getByRole('status')).toHaveText('Your bag is empty.')
      result.checks.push('Unmatched blend, stale result cleared, add to bag, saved bag on reload, subtotal and removal')
    }
  }
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const query = '**/api/labels/*/compound?*'
  let release
  const waiting = new Promise(done => { release = done })
  await page.route(query, async route => {
    await waiting
    await route.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '60' },
      body: JSON.stringify({ error: 'PubChem is temporarily unavailable. Try again in 60 seconds.' }) })
  })
  await page.getByRole('button', { name: 'Look up ingredient' }).click()
  await expect(page.locator('#lookup-status')).toContainText('Looking up')
  release()
  await expect(page.locator('#lookup-status')).toContainText('60 seconds')
  await page.unroute(query)
  await page.getByRole('button', { name: 'Look up ingredient' }).click()
  await expect(page.locator('#compound a')).toBeVisible(expectLive)
  await page.route('**/api/labels/3337875597395', route => route.abort())
  await page.reload()
  await page.getByText('Show ingredients', { exact: true }).click()
  await expect(page.locator('#retry-label')).toBeVisible()
  await page.unroute('**/api/labels/3337875597395')
  await page.locator('#retry-label').click()
  await expect(page.locator('#label-text')).toBeVisible(expectLive)
  await page.goto(base + '/shop.html')
  await expect(page.locator('#catalogue-status')).toHaveText('4 products')
  const cardNames = await page.locator('.store-card h2').allTextContents()
  assert.deepEqual(cardNames, samples.map(sample => sample[2]))
  for (const name of cardNames) {
    const card = page.locator('.store-card').filter({ has: page.getByRole('heading', { name, exact: true }) })
    await expect(card.getByRole('link')).toHaveCount(1)
    await card.locator('img').scrollIntoViewIfNeeded()
    const photo = await card.locator('img').boundingBox()
    await page.mouse.click(photo.x + photo.width / 2, photo.y + photo.height / 2)
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
    assert.ok(new URL(page.url()).searchParams.has('barcode'))
    await page.goBack()
  }
  await page.locator('.store-card h2 a').first().focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#name')).toHaveText(cardNames[0])
  await page.goto(base)
  const serumTile = page.locator('.skincontainer').filter({ hasText: samples[0][2] }).locator('img')
  await serumTile.scrollIntoViewIfNeeded()
  const tileImage = await serumTile.boundingBox()
  await page.mouse.click(tileImage.x + tileImage.width / 2, tileImage.y + tileImage.height / 2)
  await expect(page.locator('#name')).toHaveText(samples[0][2])
  for (const [, category, name] of samples) {
    await page.goto(base + '/shop.html?category=' + category)
    await expect(page.getByRole('radio', { checked: true })).toHaveValue(category)
    await expect(page.locator('.store-card h2')).toHaveText(name)
  }
  result.checks.push('Exactly one verified product per category; all four filters, homepage and catalogue links, and keyboard navigation work')
  assert.deepEqual(errors, [])
  result.checks.push('Four live labels, four combined views, source links, keyboard disclosure, real photos',
    '375px product page has no horizontal overflow', 'Simulated slow/429 compound request and successful retry',
    'Simulated unavailable label endpoint and successful retry', 'No JavaScript page errors')
  await writeFile('evidence/browser-check.json', JSON.stringify(result, null, 2) + '\n')
  console.log('PASS', result.checks)
} finally { await browser.close() }
