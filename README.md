# Ah Ma Chi Mian 阿嬤吃麵 · ordering website

Two independent storefronts for the client presentation, served as one static site:

| Path   | Concept                    | Storage key               |
| ------ | -------------------------- | ------------------------- |
| `/`    | 302 redirect to `/v2/`     | none                      |
| `/v1/` | Interactive Noodle Wheel   | `ahmachimian:wheel:v1`    |
| `/v2/` | Modern Heritage            | `ahmachimian:heritage:v1` |

Everything runs in the browser. There is no backend, account, payment or real order
submission. The confirmation step tells the visitor that no order was placed and no
payment was taken. The site sends `noindex, nofollow`.

## Layout

```
public/                  deployed as-is (the only directory that is uploaded)
  _headers, _redirects   Cloudflare Pages: noindex, CSP, caching, root redirect
  404.html, robots.txt
  shared/js/order-core.js  pure ordering logic (integer cents, SGD, LocalStorage)
  shared/js/order-ui.js    customise / cart / checkout / tracking dialogs
  shared/js/icons.js       inline SVG icons
  shared/css/order.css     dialog, sheet, stepper and toast styles
  shared/img/              logo, transparent bowls, card photos, porcelain band
  v1/                      wheel storefront (index.html, scripts/, styles/, assets/)
  v2/                      heritage storefront (index.html, scripts/, styles/, assets/)
originals/SHA256SUMS     checksums of the two client source files (files kept out of git)
tools/extract_assets.py  rebuilds every image in public/ from the original files
tools/contact_sheets.py  builds docs/screenshots/ from the test screenshots
tests/server.mjs         local server that mimics Cloudflare Pages (_redirects, _headers, 404)
tests/unit/              node:test unit tests for order-core.js
tests/e2e.mjs            Playwright journeys at 11 viewports, both versions
docs/                    audit and delivery report, screenshot contact sheets
```

Each version's dishes, prices, outlets and copy live in its own `scripts/menu.js`.
Prices are integer cents. The two versions keep the prices of their source designs,
which differ; see `docs/REPORT.md`.

## Run locally

Requires Node 20 or later. There are no dependencies to install for this step.

```bash
npm run serve
```

Then open http://localhost:8788/v2/ (Modern Heritage) or http://localhost:8788/v1/
(Interactive Noodle Wheel). http://localhost:8788/ redirects to `/v2/`, as it will in production.

To preview with Cloudflare's own Pages runtime instead (downloads Wrangler once, no
Cloudflare account needed):

```bash
npm run preview
```

## Test

Playwright 1.63 with Chromium is used for browser tests.

```bash
npm run test:unit
```

```bash
npm run test:e2e
```

The e2e run writes screenshots and `report.json` to `tests/artifacts/` (git-ignored).
To rebuild the contact sheets in `docs/screenshots/`:

```bash
python3 tools/contact_sheets.py
```

To rebuild the images from the client files, put `AhMaChiMian_V1.html` and
`AhMaChiMian_V2.html` in `originals/`, check them with `sha256sum -c originals/SHA256SUMS`
from inside that folder, then run `python3 tools/extract_assets.py`
(needs Pillow, NumPy and OpenCV).

## Deploy (Cloudflare Pages, Direct Upload)

```bash
npx wrangler whoami
```

```bash
npx wrangler pages project list
```

Create the project only if the name is free and not used by another project:

```bash
npx wrangler pages project create ahmachimian --production-branch main
```

```bash
npx wrangler pages deploy public --project-name ahmachimian --branch main
```

Production: https://ahmachimian.pages.dev/v2/ and https://ahmachimian.pages.dev/v1/.

Then test the live site:

```bash
BASE_URL=https://ahmachimian.pages.dev node tests/e2e.mjs --live
```

The same command works against any running copy, for example
`BASE_URL=http://localhost:8788 node tests/e2e.mjs --live` while `npm run preview` is running.
