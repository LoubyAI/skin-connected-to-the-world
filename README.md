# Skins · Connected to the World

Skins combines a skincare package’s Open Beauty Facts label with PubChem information about a selected ingredient. Four featured products have school-demo prices. The interactive assignment report is at `/report.html`.

## Run locally

Use Node 24.12 or later in the 24.x line. From this folder run `npm ci` and `npm start`. Open [the homepage](http://127.0.0.1:3000/) or [the report](http://127.0.0.1:3000/report.html). Both providers accept these reads without API keys.

## Publish for marking

1. Sign in to Render with the account that can access this GitHub repository. Choose **New → Blueprint**, connect the repository, and grant access to this repository if prompted.
2. Select the branch containing `render.yaml` and apply the Blueprint. It creates one **Free Node web service**. The build runs `npm ci --omit=dev`; the start command is `npm start`. The server listens on Render’s port at `0.0.0.0`.
3. Wait until Render marks the service **Live**. Copy its actual HTTPS address from the dashboard. The homepage is at that address and the report is at the same address followed by `/report.html`. The first visit after an idle period may take about a minute.
4. Open the homepage and report in a signed-out browser. Follow the report link to NIVEA, expand **Show ingredients** and choose **Glycerin**. Confirm the label is marked as retrieved and PubChem shows CID 753. Add the product to the bag and check the £6.50 subtotal. Use the tests below to verify all four records before submitting both URLs.

The public shop is read-only. The four featured records, saved labels and photos ship with the project. The reviewed SQLite catalogue had zero additional shop records. Render can recreate this empty database at `/tmp/skins.sqlite` after restart. Bags stay in the visitor’s browser. If you later publish additional SQLite records, import them into a database on a persistent disk and set `DB_PATH` to its path. Keep local databases and credentials outside Git.

GitHub Pages serves static files. This project needs its Express routes to combine the APIs and access SQLite. [Render Express guide](https://render.com/docs/deploy-node-express-app) · [Free service behaviour](https://render.com/docs/free) · [Persistent disks](https://render.com/docs/disks)

## Repeat the checks

Run `npm test` for controlled provider failures. With the shop running, use PowerShell from this folder for the browser and independent upstream checks:

```powershell
$env:SHOP_URL = 'http://127.0.0.1:3000'
$env:EDGE_CHANNEL = 'msedge'
npm run test:browser
node scripts/review-assignment.js
node --use-env-proxy scripts/check-sources.js
```

For a hosted run, replace `SHOP_URL` with the actual service origin without a trailing slash. Start the live suite against a newly started server when checking freshness. The tests require live providers and a four-product catalogue. If using Playwright’s Chromium, install its browser with `npx playwright install chromium` and omit `EDGE_CHANNEL`. The scripts refresh evidence in the local checkout. After a successful hosted run, update the report’s publication status and commit and push the new evidence for the teacher.

## Evidence

- [Live browser results](evidence/browser-check.json) record each label, saved flag, selected term and compound.
- [Direct provider checks](evidence/source-check.json) compare upstream responses with that browser run and record external link statuses.
- [Responsive and report checks](evidence/review-check.json) record tested widths, axe findings and internal links. [Expanded product scan](evidence/accessibility-check.json) covers the ingredient view.
- [Figma frame metadata](evidence/figma-desktop.xml) came from Figma MCP’s `get_metadata` call on file `NMW41IDa9X5FAsLPRxMyoq`, node `1:5`. The return value informed the comparison of the existing homepage with the design.
- [Accessibility skill](evidence/accessibility-skill.md) is a copy of the file read from the earlier school project at `Accessability - Skin/.agents/skills/accessibility/SKILL.md`. Its SHA-256 is `5D97F6DE2301BBBA35CA56FBACC4473528868EB042E581AFB4B2773B2F238376`. The report describes the changes and checks it informed.
