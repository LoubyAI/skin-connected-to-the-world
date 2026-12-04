async function showBag() {
  const status = document.querySelector('#bag-message')
  try {
    const response = await (window.skinStaticFetch || fetch)('/api/featured')
    if (!response.ok) throw new Error()
    const products = await response.json()
    function render() {
      const bag = JSON.parse(localStorage.getItem('skins-demo-bag') || '{}')
      const list = document.querySelector('#bag-items')
      list.replaceChildren()
      let total = 0
      for (const product of products) {
        const count = Number(bag[product.barcode])
        if (!Number.isInteger(count) || count < 1 || count > 99) continue
        const row = document.createElement('li')
        const a = document.createElement('a')
        a.href = './product.html?barcode=' + product.barcode
        a.textContent = product.name
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.textContent = 'Remove one'
        remove.setAttribute('aria-label', 'Remove one ' + product.name)
        remove.onclick = () => {
          try {
            bag[product.barcode] = count - 1
            localStorage.setItem('skins-demo-bag', JSON.stringify(bag))
            render()
            ;(list.querySelector('button') || document.querySelector('.product-link')).focus()
          } catch { status.textContent = 'Your browser could not update the bag.' }
        }
        total += count * product.pricePence
        row.append(a, ' × ' + count + ' ', remove)
        list.append(row)
      }
      status.textContent = list.children.length ? 'School shop · Demo prices' : 'Your bag is empty.'
      document.querySelector('#subtotal').textContent = 'Subtotal £' + (total / 100).toFixed(2)
    }
    render()
  } catch { status.textContent = 'Your bag could not load. Refresh to try again.' }
}
showBag()
