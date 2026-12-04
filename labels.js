import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const selection = [
  ['00432401', 'Serum', 950],
  ['3401345935571', 'Cleanser', 1250],
  ['4005808890576', 'Cream', 650],
  ['3337875597395', 'Lotion', 1500],
]

export const featured = selection.map(([barcode, category, pricePence]) => {
  const snapshot = JSON.parse(readFileSync(new URL('./evidence/' + barcode + '.json', import.meta.url)))
  const { brands, product_name, ingredients_text } = snapshot.product
  return { barcode, category, pricePence, name: brands + ' ' + product_name,
    imagePath: '/img/' + barcode + '.jpg', imageAlt: brands + ' ' + product_name + ' packaging',
    label: ingredients_text }
})

class SourceError extends Error {
  constructor(message, status = 503, retry = 0) {
    super(message)
    this.status = status
    this.retry = retry
  }
}

// All visitors share the same provider budget. Cache results and join identical in-flight reads.
function provider(interval) {
  const cache = new Map()
  const pending = new Map()
  let nextStart = 0
  let blockedUntil = 0
  async function read(url) {
    const now = Date.now()
    if (blockedUntil > now || nextStart - now > 9000) {
      throw new SourceError('The source is busy. Please try again shortly.', 429,
        Math.max(1, Math.ceil((Math.max(blockedUntil, nextStart) - now) / 1000)))
    }
    const start = Math.max(now, nextStart)
    nextStart = start + interval
    await wait(start - now)
    if (blockedUntil > Date.now()) throw new SourceError('The source requested a pause.', 429, Math.ceil((blockedUntil - Date.now()) / 1000))
    const response = await fetch(url, { signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'SkinSchool/1.0 (educational skincare label explorer)', Accept: 'application/json' } })
    if ([429, 503].includes(response.status)) {
      const header = response.headers.get('retry-after')
      const seconds = header && /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000)
      const retry = Number.isFinite(seconds) && seconds > 0 ? seconds : 60
      blockedUntil = Date.now() + retry * 1000
      throw new SourceError('The source is busy. Please try again later.', response.status, retry)
    }
    if (response.status === 404) return null
    if (!response.ok) throw new SourceError('The source could not complete this lookup.')
    return response.json()
  }
  return async url => {
    const saved = cache.get(url)
    if (saved && saved.expires > Date.now()) return saved.value
    if (pending.has(url)) return pending.get(url)
    const request = read(url).then(value => {
      if (cache.size >= 512) cache.delete(cache.keys().next().value)
      cache.set(url, { value, expires: Date.now() + (value ? 86400000 : 300000) })
      return value
    }).finally(() => pending.delete(url))
    pending.set(url, request)
    return request
  }
}

const readLabel = provider(4100)
const readCompound = provider(350)
const pubchem = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/'
function splitLabel(label) {
  // Preserve commas inside parentheses and numeric locants such as 1,2-hexanediol.
  return label.replace(/\s*\[BI \d+\]\s*$/, '').replace(/\.$/, '')
    .split(/,(?!\d)(?![^()]*\))/).map(s => s.trim()).filter(Boolean)
}

async function getLabel(product) {
  const url = 'https://world.openbeautyfacts.org/api/v3/product/' + product.barcode + '.json?fields=code,brands,product_name,ingredients_text'
  try {
    const data = await readLabel(url)
    if (data?.product?.code === product.barcode && data.product.ingredients_text?.trim()) {
      return { text: data.product.ingredients_text, ingredients: splitLabel(data.product.ingredients_text), saved: false }
    }
  } catch { /* Each selected barcode has a previously verified label. */ }
  return { text: product.label, ingredients: splitLabel(product.label), saved: true }
}

async function compoundFor(label) {
  // These label terms describe blends or do not specify a single compound.
  if (/\b(parfum|perfume|extract|oil|triglyceride|glycerides|cetearyl alcohol)\b/i.test(label)) return null
  const name = /^(aqua|aqua\/water(?:\/eau)?)$/i.test(label) ? 'water' : label
  const data = await readCompound(pubchem + 'name/' + encodeURIComponent(name) + '/property/Title,IUPACName/JSON')
  const matches = data?.PropertyTable?.Properties
  if (!matches || matches.length !== 1) return null
  const { CID, Title, IUPACName } = matches[0]
  if (!Number.isSafeInteger(CID) || !Title) throw new SourceError('PubChem returned an incomplete record.')
  const names = await readCompound(pubchem + 'cid/' + CID + '/synonyms/JSON')
  const synonyms = names?.InformationList?.Information?.[0]?.Synonym ?? []
  const readable = synonyms.filter(n => n.length <= 75 && /[a-zA-Z]/.test(n) && !/^(?:UNII-|CHEBI:|CHEMBL|DTXSID|NSC |CID )/i.test(n))
  const alternatives = [...new Set(readable.filter(n => n.toLowerCase() !== Title.toLowerCase()))].slice(0, 5)
  return { cid: CID, title: Title, chemicalName: IUPACName || null, alternatives,
    url: 'https://pubchem.ncbi.nlm.nih.gov/compound/' + CID }
}

export function registerLabels(app) {
  app.get('/api/featured', (req, res) => res.json(featured.map(({ label, ...item }) => item)))
  app.get('/api/labels/:barcode', async (req, res) => {
    const product = featured.find(p => p.barcode === req.params.barcode)
    if (!product) return res.status(404).json({ error: 'Product not found.' })
    const label = await getLabel(product)
    res.json(label)
  })
  app.get('/api/labels/:barcode/compound', async (req, res) => {
    const product = featured.find(p => p.barcode === req.params.barcode)
    if (!product) return res.status(404).json({ error: 'Product not found.' })
    const { ingredients } = await getLabel(product)
    const name = req.query.name
    if (!ingredients.includes(name)) return res.status(400).json({ error: 'Choose an ingredient on this product label.' })
    try {
      const compound = await compoundFor(name)
      if (!compound) return res.status(404).json({ error: 'No single PubChem record was identified for this label term. Some ingredients are blends.' })
      res.json(compound)
    } catch (error) {
      if (error.retry) res.set('Retry-After', String(error.retry))
      res.status(error.status || 503).json({ error: 'PubChem is temporarily unavailable. ' +
        (error.retry ? 'Try again in ' + error.retry + ' seconds.' : 'Please try again.') })
    }
  })
}
