const byId = id => document.getElementById(id)
const barcode = new URLSearchParams(location.search).get('barcode')
const catalogueId = new URLSearchParams(location.search).get('id')
const api = '/api/labels/' + encodeURIComponent(barcode)
const source = 'https://world.openbeautyfacts.org/product/' + encodeURIComponent(barcode)
let labelState = 'idle'
let activeRequest = 0
let product

function link(text, url) {
  const a = document.createElement('a')
  a.href = url
  a.textContent = text
  return a
}

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not load this information. Please try again.')
  return data
}

async function loadProduct() {
  try {
    if (barcode) {
      const products = await read('/api/featured')
      product = products.find(p => p.barcode === barcode)
    } else if (catalogueId) {
      product = await read('/api/products/' + encodeURIComponent(catalogueId))
    }
    if (!product) throw new Error('This product could not be found. Return to the shop to choose another.')
    document.title = product.name + ' | Skins'
    byId('name').textContent = product.name
    byId('category').textContent = product.category
    byId('product-photo').src = product.imagePath
    byId('product-photo').alt = product.imageAlt
    const price = '£' + (product.pricePence / 100).toFixed(2)
    if (barcode) {
      byId('credit').append('Photo: ', link('Open Beauty Facts contributors', source), ' · ',
        link('CC BY-SA', 'https://creativecommons.org/licenses/by-sa/3.0/'))
      byId('price').textContent = price + ' · Demo price'
      byId('label-source').append('Label from ', link('Open Beauty Facts', source), ' · Barcode ' + barcode + ' · ',
        link('Open Database Licence', 'https://opendatacommons.org/licenses/odbl/1-0/'))
    } else {
      byId('description').textContent = product.description
      byId('description').hidden = false
      byId('price').textContent = price + (product.stock > 0 ? ' · In stock' : ' · Out of stock')
      byId('credit').hidden = true
      byId('add').hidden = true
      byId('label-status').textContent = 'A verified ingredient list is unavailable for this product.'
    }
    document.querySelector('article').hidden = false
    byId('page-status').textContent = ''
  } catch (error) { byId('page-status').textContent = error.message + ' You can reload this page to retry.' }
}

async function loadLabel() {
  if (!barcode || labelState !== 'idle') return
  labelState = 'loading'
  byId('label-status').textContent = 'Loading the product label…'
  byId('retry-label').hidden = true
  try {
    const { text, ingredients, saved } = await read(api)
    for (const term of ingredients) byId('ingredient').add(new Option(term, term))
    byId('label-text').textContent = text
    byId('full-label').hidden = false
    byId('lookup').hidden = false
    byId('label-status').textContent = saved ? 'The live label is unavailable. Showing the saved Open Beauty Facts label from this project.' : 'Open Beauty Facts label · Retrieved by the shop within the last 24 hours.'
    labelState = 'ready'
  } catch {
    labelState = 'idle'
    byId('label-status').textContent = 'The ingredient list could not load. Please try again.'
    byId('retry-label').hidden = false
  }
}

async function lookup() {
  const term = byId('ingredient').value
  const request = ++activeRequest
  byId('compound').replaceChildren()
  byId('lookup-status').textContent = term ? 'Looking up ' + term + ' in PubChem…' : ''
  if (!term) return
  try {
    const data = await read(api + '/compound?name=' + encodeURIComponent(term))
    if (request !== activeRequest) return
    const heading = document.createElement('h2')
    heading.textContent = data.title
    const chemical = document.createElement('p')
    chemical.textContent = 'Chemical name: ' + (data.chemicalName || 'None supplied.')
    const names = document.createElement('p')
    names.textContent = 'Alternative names: ' + (data.alternatives.join(', ') || 'None supplied.')
    byId('compound').append(heading, chemical, names, link('Original PubChem record · CID ' + data.cid, data.url))
    byId('lookup-status').textContent = 'PubChem details for ' + term
  } catch (error) {
    if (request === activeRequest) byId('lookup-status').textContent = error.message
  }
}

byId('ingredients').addEventListener('toggle', () => { if (byId('ingredients').open) loadLabel() })
byId('retry-label').addEventListener('click', loadLabel)
byId('ingredient').addEventListener('change', lookup)
byId('lookup').addEventListener('submit', event => { event.preventDefault(); lookup() })
byId('add').addEventListener('click', () => {
  try {
    const bag = JSON.parse(localStorage.getItem('skins-demo-bag') || '{}')
    bag[barcode] = Math.min(99, (Number(bag[barcode]) || 0) + 1)
    localStorage.setItem('skins-demo-bag', JSON.stringify(bag))
    byId('bag-status').replaceChildren(product.name + ' in bag: ' + bag[barcode] + '. ', link('View bag', './bag.html'))
  } catch { byId('bag-status').textContent = 'Your browser could not save the bag.' }
})
loadProduct()
