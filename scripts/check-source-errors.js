// Test the server's response to provider failures without consuming either provider's quota.
import assert from 'node:assert/strict'
import express from 'express'
import { registerLabels } from '../labels.js'

const originalFetch = globalThis.fetch
const calls = []
globalThis.fetch = async url => {
  calls.push(url)
  if (url.includes('openbeautyfacts')) return new Response(null, { status: 429, headers: { 'Retry-After': '90' } })
  if (url.includes('/name/XYLITOL/')) return new Response(null, { status: 404 })
  return new Response(null, { status: 503, headers: { 'Retry-After': '45' } })
}
const app = express()
registerLabels(app)
const server = app.listen(0, '127.0.0.1')
try {
  await new Promise(resolve => server.once('listening', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/labels/'
  const label = await (await originalFetch(url + '4005808890576')).json()
  assert.equal(label.saved, true)
  assert.ok(label.ingredients.includes('Glycerin'))
  const missing = await originalFetch(url + '3401345935571/compound?name=XYLITOL')
  assert.equal(missing.status, 404)
  assert.match((await missing.json()).error, /No single PubChem record/)
  const first = await originalFetch(url + '4005808890576/compound?name=Glycerin')
  assert.equal(first.status, 503)
  assert.equal(first.headers.get('Retry-After'), '45')
  const second = await originalFetch(url + '3337875597395/compound?name=GLYCERIN')
  assert.equal(second.status, 429)
  assert.ok(Number(second.headers.get('Retry-After')) > 0)
  const invalid = await originalFetch(url + '4005808890576/compound?name=NotOnTheLabel')
  assert.equal(invalid.status, 400)
  assert.equal(calls.length, 3)
  console.log('PASS: verified label fallback, missing upstream record, shared cooldown, Retry-After, off-label input, three total upstream calls.')
} finally {
  globalThis.fetch = originalFetch
  server.close()
}
