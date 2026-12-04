import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const base = process.env.SHOP_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({ channel: process.env.EDGE_CHANNEL || undefined })
const page = await browser.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const result = { checkedAt: new Date().toISOString(), base, browser: browser.version(), views: [], links: [], checks: [] }
const links = new Set()
const product = '/product.html?barcode=4005808890576'
const record = JSON.parse(await readFile(new URL('../evidence/4005808890576.json', import.meta.url)))
const expectedPrices = [950, 1250, 650, 1500]
try {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
    for (const path of ['/', '/shop.html', product, '/bag.html', '/report.html']) {
      await page.goto(base + path)
      if (path === '/shop.html') await expect(page.locator('#catalogue-status')).toHaveText('4 products')
      if (path === product) await expect(page.locator('#name')).toBeVisible()
      if (path === '/bag.html') await expect(page.locator('#bag-message')).toHaveText('Your bag is empty.')
      if (path === '/report.html') {
        const links = page.locator('.topic-menu a')
        const visibleTopic = page.locator('.report-content > section:visible')
        await expect(links).toHaveCount(9)
        await expect(visibleTopic).toHaveCount(1)
        await expect(visibleTopic.getByRole('heading', { level: 2 })).toHaveText('The Two APIs')
        for (const link of await links.all()) {
          if (width === 1280) {
            await link.click()
          } else {
            await link.focus()
            await page.keyboard.press('Enter')
          }
          await expect(link).toHaveAttribute('aria-current', 'location')
          await expect(visibleTopic).toHaveCount(1)
          await expect(visibleTopic.getByRole('heading', { level: 2 })).toHaveText(await link.innerText())
          for (const summary of await visibleTopic.locator('details summary').all()) {
            await summary.focus()
            await page.keyboard.press('Enter')
            await expect(summary.locator('..')).toHaveAttribute('open', '')
          }
        }
        await links.first().click()
      } else {
        await expect(page.locator('a[href$="report.html"]').first()).toBeVisible()
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' overflow at ' + width)
      for (const url of await page.locator('a[href]').evaluateAll(items => items.map(a => a.href))) links.add(url)
      await page.evaluate(axe)
      const audit = await page.evaluate(() => window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }))
      result.views.push({ path, width, horizontalOverflow: false, axePassRules: audit.passes.length,
        violations: audit.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
        manualReview: audit.incomplete.map(v => v.id) })
    }
  }
  const reviewFile = '/report-evidence/review-check.json'
  for (const href of links) {
    const url = new URL(href)
    if (url.origin !== new URL(base).origin || url.pathname === reviewFile) continue
    const response = await page.request.get(href)
    assert.equal(response.status(), 200, href)
    if (url.hash) {
      const valid = await page.evaluate(({ html, id }) =>
        Boolean(new DOMParser().parseFromString(html, 'text/html').getElementById(id)),
      { html: await response.text(), id: decodeURIComponent(url.hash.slice(1)) })
      assert.ok(valid, href)
    }
    result.links.push({ path: url.pathname + url.search + url.hash, status: response.status() })
  }
  await page.goto(base)
  await page.getByRole('searchbox').fill('Bioderma')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.locator('.store-card h2')).toHaveText('Bioderma Sensibio H2O Micellar Water')
  await page.getByRole('link', { name: 'Clear search' }).click()
  await expect(page.locator('.store-card')).toHaveCount(4)
  const cards = page.locator('.store-card')
  for (let i = 0; i < expectedPrices.length; i++) {
    const price = '£' + (expectedPrices[i] / 100).toFixed(2)
    await expect(cards.nth(i).locator('.store-price')).toHaveText(price)
    await cards.nth(i).getByRole('link').click()
    await expect(page.locator('#price')).toHaveText(price + ' · Demo price')
    await page.goBack()
  }
  result.checks.push('Homepage search, clear search and all four shop/detail demo prices')

  // Control only the label endpoint to inspect the actual fallback presentation.
  await page.route('**/api/labels/4005808890576', route => route.fulfill({ json: {
    saved: true, text: record.product.ingredients_text, ingredients: ['Glycerin'],
  } }))
  await page.goto(base + product)
  await page.locator('#ingredients summary').click()
  await expect(page.locator('#label-text')).toHaveText(record.product.ingredients_text)
  await expect(page.locator('#label-status')).toContainText('saved Open Beauty Facts label')
  await page.route('**/compound?*', route => route.fulfill({ json: {
    cid: 753, title: 'Glycerol', chemicalName: null, alternatives: [], url: 'https://pubchem.ncbi.nlm.nih.gov/compound/753',
  } }))
  await page.getByLabel('Select an ingredient').selectOption('Glycerin')
  await expect(page.locator('#compound')).toContainText('Chemical name: None supplied.')
  await expect(page.locator('#compound')).toContainText('Alternative names: None supplied.')
  result.checks.push('Simulated saved label and missing optional PubChem fields displayed explicitly')
  assert.deepEqual(errors, [])
  result.checks.push('No JavaScript page errors')
  const file = new URL('../evidence/review-check.json', import.meta.url)
  await writeFile(file, JSON.stringify(result, null, 2) + '\n')
  assert.equal((await page.request.get(base + reviewFile)).status(), 200)
  const problems = result.views.filter(view => view.violations.length)
  assert.deepEqual(problems, [], 'See evidence/review-check.json for axe findings')
  console.log('PASS', result.views.length, 'viewport/page combinations;', result.links.length + 1, 'local link targets;', result.checks)
} finally {
  await browser.close()
}
