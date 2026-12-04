// GitHub Pages is a static host; these are clearly labelled saved API snapshots, NOT live API requests.
// When the Node.js application runs locally or on a server, use the real API unchanged.
(function () {
  if (!/\.github\.io$/i.test(location.hostname)) return;
  const nativeFetch = window.fetch.bind(window);
  const base = new URL('./static-data/', document.currentScript.src);
  const load = async name => {
    const response = await nativeFetch(new URL(name, base));
    if (!response.ok) throw Error('Saved product data could not be loaded.');
    return response.json();
  };
  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Data-Source': 'saved-evidence' }
  });
  window.skinStaticFetch = async (url, options = {}) => {
    const path = String(url).split('?')[0];
    if (!path.startsWith('/api/')) return nativeFetch(url, options);
    if ((options.method || 'GET').toUpperCase() !== 'GET')
      return json({error:'Editing products requires the local Node.js server.'}, 403);
    try {
      if (path === '/api/featured') return json(await load('featured.json'));
      if (path === '/api/products') return json(await load('products.json'));
      if (/^\/api\/products\/\d+$/.test(path))
        return json({error:'This database product is only available on the server.'}, 404);
      const parts = path.match(/^\/api\/labels\/([0-9]+)(\/compound)?$/);
      if (parts) {
        const barcode = parts[1];
        const products = await load('featured.json');
        if (!products.some(p => p.barcode === barcode)) return json({error:'Product not found.'},404);
        if (!parts[2]) return json(await load('label-' + barcode + '.json'));
        const term = new URL(String(url), location.href).searchParams.get('name') || '';
        const label = await load('label-' + barcode + '.json');
        if (!label.ingredients.includes(term)) return json({error:'Choose an ingredient on this label.'},400);
        const compounds = await load('compounds.json');
        // Restrict saved matches to a few independently recorded PubChem examples.
        const record = compounds[term.trim().toLowerCase()];
        return record ? json(record) : json({error:'There is no saved PubChem result for this ingredient. Live lookups require the server.'},404);
      }
      return json({error:'This feature requires the back-end server.'},404);
    } catch {
      return json({error:'Saved product information is unavailable. Please try again.'},503);
    }
  };
})();
