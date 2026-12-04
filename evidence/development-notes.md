# Skin development log · 4 December 2026

**Historical notes from the earlier three-product version.** The review found four featured products and no report in the supplied folder. The current report, local test coverage and publication instructions are in [the assignment report](../public/report.html) and [the README](../README.md). The browser evidence files have since been refreshed. The original notes below describe the earlier stage.

## Starting point

Guide 3 was empty. I copied the existing Express, SQLite, HTML, CSS, JavaScript and product imagery from the Guide 9 Skins shop into this assignment. The initial implementation included four Skins demo records alongside the three barcode-linked products. At the student?s request, the shop now lists the three real products. The catalogue upgrade retires the four original rows when they still match the original demo data. The local editor remains available. The homepage product photos and featured NIVEA link open the verified barcode pages directly.

I used Figma MCP to retrieve the design context and screenshot for the original **Desktop - 1** frame, file `NMW41IDa9X5FAsLPRxMyoq`, node `1:5`. I checked the hero, four category tiles, rose banner, lavender surfaces and dark footer against the existing project. I reused the homepage assets and styles, and corrected the shop, bag, category and featured shopping links. Product pages use actual package photos, the existing shop palette and the shop's sans-serif type. [Figma reference](https://www.figma.com/design/NMW41IDa9X5FAsLPRxMyoq/Projects?node-id=1-5)

## Product records checked

| Exact Open Beauty Facts product | Barcode | Label entries | Browser lookup |
| --- | --- | ---: | --- |
| NIVEA Soft Moisturising Cream | 4005808890576 | 37 | Glycerin → Glycerol, CID 753 |
| Bioderma Sensibio H2O Micellar Water | 3401345935571 | 10 | XYLITOL → Xylitol, CID 6912 |
| CeraVe Hydraterende Melk | 3337875597395 | 25 | GLYCERIN → Glycerol, CID 753 |

Each barcode-named JSON file here contains the original successful API response, including the full label and the package photo URL. The record endpoint was `https://world.openbeautyfacts.org/api/v3/product/{barcode}.json` with fields `code,brands,product_name,ingredients_text,image_front_small_url,image_front_url`. Verification means the API returned a non-empty ingredient list for the exact barcode. This was a database check. Product formulas can vary between packages.

The two `*-properties.json` files are original HTTP 200 responses from PubChem's PUG REST name lookup for glycerin and xylitol, requesting Title and IUPACName. The two `*-synonyms.json` files are the original HTTP 200 synonym responses by compound ID. The website shows up to five shorter alternative names and links to the full source record. It preserves the original label text separately from the ingredient selector. The selector removes the manufacturer's trailing formula code from the last Bioderma lookup term.

Label data comes from Open Beauty Facts contributors under the Open Database Licence. The three unmodified product photos are credited to Open Beauty Facts contributors on the respective product page with a link to CC BY-SA 3.0. Product links identify the barcode used. PubChem results link to the compound record. The shop prices are illustrative amounts assigned for the school demo. The bag stores quantities in the visitor's browser. [Open Beauty Facts platform terms](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) · [PubChem usage policy](https://pubchem.ncbi.nlm.nih.gov/docs/programmatic-access)

## Request handling

- Opening **Show ingredients** requests the live label through the shop server. If that source is unavailable or its ingredient list is empty, the page identifies and dates its saved verified label.
- Selecting a term requests a PubChem name match and then its synonyms by compound ID. The server restricts lookups to the selected product's label. A missing match or a recognized blend such as Parfum gets an explanation. Choosing a new term clears the previous result immediately.
- One server process shares the provider budgets across visitors. It spaces Open Beauty Facts calls by 4.1 seconds and PubChem calls by 350 milliseconds, combines duplicate in-flight requests and caches successful responses for a day. Missing records are cached for five minutes. Provider rate limits and temporary unavailability trigger a shared pause. Each upstream request has a ten-second timeout.

## Accessibility and test observations

I read Skin's existing Accessibility skill and specification. I used a keyboard-operable native disclosure, a labelled selector, native buttons, visible focus, meaningful photo descriptions and announced loading/error status. The result opens inline, keeping the shopper on the product page.

- **Live browser run.** Headless Microsoft Edge opened each branded product directly from the homepage, decoded its photo, expanded the label using Enter, selected an ingredient and checked the displayed name, synonyms and original record URL. The test required a live-source label for each barcode. Evidence includes the combined responses in [browser-check.json](browser-check.json) and the [NIVEA screenshot](product-and-ingredient.png).
- **Shopping.** The browser confirmed exactly three verified catalogue items, added the NIVEA cream to the bag, verified its £6.50 subtotal, reloaded and removed it. A 375-pixel-wide product view had no horizontal overflow. The run recorded no JavaScript page errors.
- **Failure tests.** The browser exercised a real label term, Parfum, that the site treats as a blend. It also simulated a slow/rate-limited ingredient endpoint and an unavailable label endpoint, then verified recovery. A separate server test supplied controlled upstream 429, 503 and 404 responses. It passed checks for the saved label, missing record, retry header, shared cooldown and rejection of an off-label query.
- **Accessibility scan.** The initial axe-core run flagged insufficient contrast on the small shipping-banner text. I switched it to the shop's existing dark ink. The repeat WCAG A/AA scan on the expanded NIVEA product page returned 25 passing rules and zero reported violations. Coverage is limited to this page and state. [Scan output](accessibility-check.json)

## Running the assignment

Use Node 24.12 or later in the Node 24 line. In a fresh checkout run `npm ci`. The three verified products are available automatically. The root catalogue.json preserves the retired demo records for the database upgrade. Run `npm start` and open the printed local address. The default homepage is `http://127.0.0.1:3000/`.

Run `npm test` for controlled server failure checks. For the browser checks, keep the shop running and run `npm run test:browser` from a second terminal. That script uses Playwright Chromium, or installed Edge when PowerShell's `$env:EDGE_CHANNEL='msedge'` is set. Use `$env:SHOP_URL` to point the checks at another local port. Live provider availability and the three-product assignment catalogue are needed for the live test. A successful run refreshes the browser evidence.
