// Independent upstream requests. Compare raw provider fields with the browser run.
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const evidence = new URL('../evidence/', import.meta.url)
const run = JSON.parse(await readFile(new URL('browser-check.json', evidence)))
const result = { checkedAt: new Date().toISOString(), browserRun: run.checkedAt, providers: [], externalLinks: [] }
const links = new Set()
const docs = ['index.html', 'report.html']
for (const name of docs) {
  const html = await readFile(new URL('../public/' + name, import.meta.url), 'utf8')
  for (const match of html.matchAll(/href="(https:\/\/[^"]+)"/g)) links.add(match[1])
}
links.add('https://creativecommons.org/licenses/by-sa/3.0/')
links.add('https://opendatacommons.org/licenses/odbl/1-0/')
const pubchem = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/'

async function fetchRecord(url, checks) {
  const entry = { url }
  result.providers.push(entry)
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'SkinSchool/1.0 (school label verification)' }, signal: AbortSignal.timeout(12000) })
    entry.status = response.status
    assert.equal(response.status, 200)
    checks(await response.json())
    entry.matchesBrowser = true
  } catch (error) {
    entry.error = error.message
  }
}

for (const { barcode, selected, label, compound } of run.products) {
  const product = 'https://world.openbeautyfacts.org'
  links.add(product + '/product/' + barcode)
  links.add(compound.url)
  await fetchRecord(product + '/api/v3/product/' + barcode + '.json?fields=code,ingredients_text', data => {
    assert.equal(data.product.code, barcode)
    assert.equal(data.product.ingredients_text, label.text)
    assert.equal(label.saved, false)
  })
  await fetchRecord(pubchem + 'name/' + encodeURIComponent(selected) + '/property/Title,IUPACName/JSON', data => {
    const record = data.PropertyTable.Properties[0]
    assert.equal(record.CID, compound.cid)
    assert.equal(record.Title, compound.title)
    assert.equal(record.IUPACName, compound.chemicalName)
  })
  await wait(400)
  await fetchRecord(pubchem + 'cid/' + compound.cid + '/synonyms/JSON', data => {
    const record = data.InformationList.Information[0]
    assert.equal(record.CID, compound.cid)
    assert.ok(compound.alternatives.every(name => record.Synonym.includes(name)))
  })
  await wait(4100)
}
for (const url of links) {
  const entry = { url }
  result.externalLinks.push(entry)
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) })
    entry.status = response.status
    entry.destination = response.url
    await response.body?.cancel()
  } catch (error) {
    entry.error = error.message
  }
}
await writeFile(new URL('source-check.json', evidence), JSON.stringify(result, null, 2) + '\n')
console.log('Provider comparisons', result.providers.map(r => [r.status, r.matchesBrowser, r.error]))
console.log('External links requiring review', result.externalLinks.filter(r => r.status !== 200))
if (result.providers.some(record => !record.matchesBrowser)) process.exitCode = 1
