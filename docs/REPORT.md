# Ah Ma Chi Mian · delivery report

Scope: two frontend-only storefronts built from the client's two single-file HTML designs.
No backend of any kind was built (see section 13).

## 1. Audit findings (source files)

The originals were kept unchanged. Their SHA-256 checksums are in `originals/SHA256SUMS`.

### V1 source (`AhMaChiMian_V1.html`, Interactive Noodle Wheel)

| Finding | Evidence | Resolution |
| --- | --- | --- |
| Images embedded as Base64 | Two inline WebP data URIs: a 1254×1254 RGBA 2×2 sprite (three bowls and the wooden table) and a 110×116 logo | Extracted losslessly into separate files (`shared/img/bowl-*.webp`, `v1/assets/table.webp`, `shared/img/logo.webp`), keeping transparency |
| Sprite cropping | Bowls drawn with `background-size: 200%` plus background-position, and a `clip-path: inset(10%)` trimming the bowl rims | Each bowl is its own transparent image, so no crop is needed and the rims are complete |
| Viewport-based sizing | Stage sized with `min(58vw, 91vh, 928px)` and a `158vh` table, so it broke on short or wide screens | Stage uses `aspect-ratio`, a width capped by viewport height, and container-query units |
| Emoji placeholders | 🍲 for Fishball Soup, 🍋 for Iced Lemon Tea | Fishball Soup uses the real photograph from the V2 design. Iced Lemon Tea uses a drawn illustration until a photo is supplied |
| Steam effect | Grey blurred rectangles | Soft radial wisps, opacity and transform only, switched off for reduced motion |
| Inline `onclick` handlers | Throughout the markup | Event delegation, so a strict Content-Security-Policy can be used |
| Fixed delivery text | "Deliver to · Orchard Road" hard-coded | Real order type, outlet and delivery-area selection |
| Partial persistence | Only the cart items were saved | Items, order type, outlet, area and last order are saved under a versioned key and checked when loaded |

### V2 source (`AhMaChiMian_V2.html`, Modern Heritage)

| Finding | Evidence | Resolution |
| --- | --- | --- |
| Whole page was a screenshot | A single 1536×1024 RGB WebP holds a full mock-up: header, title, buttons, arrows and cards are all part of the bitmap | Rebuilt as real HTML. Only the photography and illustration were cut out of the mock-up |
| Duplicated UI inside the image | The hero crop showed the mock-up's own arrows and text fragments next to the live ones | Arrow circles removed by inpainting. Text areas excluded with hard masks. Arrows exist only as real buttons |
| Cropping artifacts | Hero art cut with a `clip-path` polygon and a mask, which left rectangular patches and hard edges | Feathered alpha edges and a top fade. The shophouse drawing was separated from its background by colour keying |
| Upscaled slides | Slides 2 and 3 enlarged ~365×185 card crops by about 415%, so they were blurred | Slides 2 and 3 use the high-resolution transparent bowls from V1 with the shophouse drawing |
| Fragile sizing | `vw` font sizes, a fixed `37vw` hero, `white-space: nowrap`, and a `<br>` hidden on mobile | Grid layout, `clamp()`, `aspect-ratio`, and a two-line title sized with container units |
| Emoji placeholder | 🍋 for Iced Lemon Tea | Same illustration as V1 |
| Bitmap trim band | The porcelain border was a crop of the screenshot | Redrawn as a small repeating SVG |

### Product and content findings for the client

- **Prices differ between the two designs.** For example, the Specialty Noodle is S$4.80 in V1 and S$5.50 in V2. V1 also sells a Fishball Soup at S$3.00 and V2 a Fishball Noodle at S$4.50. Each version keeps its own design's prices. **The client must confirm one price list.**
- Outlets (Wisma Atria, Jurong Point, Parkway Parade), delivery areas, the S$2.50 delivery fee and the time slots are placeholders, consistent across both versions. They need confirming.

### Missing assets (need client photography)

1. A real Iced Lemon Tea photo. An SVG illustration stands in for it.
2. High-resolution photos for the V2 menu cards. The source crops are about 350×170 and were enlarged 2× with sharpening, which is acceptable at card size but soft when large.
3. Dedicated hero photos for the Laksa and Scallop Mee Sua slides in V2. These are composed from V1's transparent bowls.
4. V1 Fishball Soup reuses the V2 Fishball Noodle photo.

## 2. Files created

```
public/_headers, _redirects, 404.html, robots.txt
public/shared/{js/order-core.js, js/order-ui.js, js/icons.js, css/order.css, css/notfound.css}
public/shared/img/{logo, bowl-specialty, bowl-laksa, bowl-meesua, card-fishball}.webp
public/shared/img/{porcelain-band, iced-lemon-tea}.svg
public/v1/{index.html, scripts/app.js, scripts/menu.js, styles/main.css, assets/table.webp}
public/v2/{index.html, scripts/app.js, scripts/menu.js, styles/main.css}
public/v2/assets/{hero-yuanyang, shophouse, card-specialty, card-laksa, card-meesua, card-yuanyang}.webp
tools/extract_assets.py, tools/contact_sheets.py
tests/server.mjs, tests/unit/order-core.test.mjs, tests/e2e.mjs
README.md, docs/REPORT.md, docs/screenshots/*.jpg, package.json, .gitignore
originals/SHA256SUMS
```

No original file was modified. The original HTML files are kept outside git because the
repository is public. Their checksums are committed.

## 3. Visual issues fixed

- V2 hero title "Yuan Yang Noodles" is exactly two lines at every desktop and tablet width, with no three-line wrap or overlap.
- Add to cart and View menu are fully visible with bottom spacing, and the arrows never overlap them. This was checked automatically at 11 viewports.
- The porcelain band never covers a button. There are no rectangular patches, duplicate arrows or screenshot edges.
- No horizontal overflow anywhere, which was checked at every viewport and every screen.
- Images keep their natural proportions (`aspect-ratio` and `object-fit`), with no fixed-height distortion.
- The V1 wheel scales by aspect ratio and viewport height, so the whole table fits on short laptops (1280×720, 1366×768).
- The tablet (768) customiser was changed to a narrower photo column so the Add to cart button stays on one line.
- Layout shift on first paint was removed by reserving the hero and label space before scripts run (V2 desktop CLS went from 0.64 to 0.016).

## 4. Motion

Motion uses transform and opacity only, and `prefers-reduced-motion` turns it off (checked at 1440×900 and 390×844).

**V1:** the bowls move on an elliptical path, with depth scaling, depth-ordered stacking and dimming. Easing is natural. Drag and swipe carry momentum, and the wheel settles on the nearest bowl. A conic sheen turns with the table. Contact shadows sit under the bowls, and the steam is subtle. The label changes with a cross-fade. In the customiser, fishballs and meatballs drop into the bowl with a splash ring and pop out when removed. Added items fly in an arc to the cart, and the cart count bumps.

**V2:** hero slides change with staggered text entrance and direction-aware art movement. The photo drifts gently. Cards lift on hover. Category changes animate the grid. Menu sections reveal on scroll. The cart drawer and mobile bottom sheets slide in. Buttons have press feedback, and added items fly to the cart.

## 5–6. Screenshots

Contact sheets for all 11 viewports per screen are in `docs/screenshots/`:
`v1-0N-*.jpg` and `v2-0N-*.jpg`, for 01 home, 02 carousel (another slide), 03 menu, 04 customise, 05 cart,
06 checkout and 07 confirmation. Desktop viewports are in the top row and tablet and mobile in the bottom row.
Every sheet was opened and inspected.

## 7. Functional tests

- **Unit tests** (`npm run test:unit`): 12 of 12 pass. They cover the integer-cent maths, the unit price with extras, merging identical configurations, edit and replace, quantity limits, the delivery fee, sanitising stored data, placing an order, the tracking stages and reset.
- **Browser tests** (`npm run test:e2e`), local Pages emulation: **1146 passed, 0 failed.**
  - Viewports: 1920×1080, 1536×864, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024, 430×932, 390×844, 375×812 and 360×800, for both versions.
  - Full journey at each viewport: home, carousel, menu, customise (noodle, dry or soup, chilli, extra fishballs and meatballs, live price), add, cart, checkout, place order, confirmation and tracking.
  - Checked at each step: no console errors, failed requests or external requests; no horizontal overflow, clipped text or overlapping controls; primary buttons fully visible; correct totals in cents.
  - Deeper scenarios at 1440×900 and 390×844: category filter and search with an empty state; identical configurations merge and different ones get separate lines; editing a line, including an edit that merges into an existing line; quantity change and remove; add-ons; delivery fee shown only for delivery; outlet change returns to the cart; persistence across reload; separate storage per version; Track order link and reopening tracking; tracking advances a stage; Esc closes dialogs; Start Over.
  - Real touch swipe (CDP touch events) on the four phone viewports; arrow buttons on the other viewports; full journey repeated with reduced motion at 1440×900 and 390×844.
  - Not covered by automated tests: cross-tab sync (implemented with the `storage` event) and the keyboard arrow keys on the carousel.
  - Routing: `/` redirects (302) to `/v2/`; `/v1/` and `/v2/` return 200 and survive a refresh; unknown paths return the branded 404; both send `noindex, nofollow`; `/originals/`, `/docs/`, `/tests/` and `/README.md` are not served.

## 8. Performance

Measured locally in Chromium without throttling, so the absolute times are optimistic. Page weight and request counts are exact.

| Page | Requests | Transfer | FCP | LCP | CLS |
| --- | --- | --- | --- | --- | --- |
| V1, 1440×900 | 15 | 566 KB | 108 ms | 168 ms | 0 |
| V1, 390×844 | 15 | 566 KB | 108 ms | 108 ms | 0 |
| V2, 1440×900 | 20 | 972 KB | 56 ms | 56 ms | 0.016 |
| V2, 390×844 | 20 | 972 KB | 76 ms | 76 ms | 0 |

- The source pages were 0.9 MB of inline Base64 that had to load before anything was drawn. The images are now separate, cacheable files, and the hero is preloaded.
- No frameworks, no build step and no third-party scripts or fonts. JavaScript is about 60 KB uncompressed across both versions.
- Possible next step (P2): lazy-load the V2 slide 2 and 3 images and the menu cards below the fold, saving about 400 KB on first load.

## 9–11. Deployment

| Item | Value |
| --- | --- |
| Cloudflare Pages project | `ahmachimian` (new, standalone, production branch `main`) |
| Production V1 URL | https://ahmachimian.pages.dev/v1/ |
| Production V2 URL | https://ahmachimian.pages.dev/v2/ |
| Root | https://ahmachimian.pages.dev/ redirects (302) to `/v2/` |

The deploy was run by the client from their own PowerShell with Wrangler (Direct Upload of the `public/` folder only), after a browser login. The `ahmachimian` project was created because the name was free in their account's project list; no existing project, DNS record, domain, Worker or database was touched. I did not run the deploy myself. The checks below were run by me against the live URLs after the client confirmed both pages open.

### Live verification (run from this session)

- `/` returns 302 to `/v2/`; `/v1/` and `/v2/` return 200; an unknown path returns the branded 404.
- Headers on the live pages: `x-robots-tag: noindex, nofollow`, the strict Content-Security-Policy, `x-frame-options: DENY`, `cache-control: no-cache` on the HTML.
- Not served (404): `/_headers`, `/originals/…`, `/tests/…`, `/README.md`, `/docs/…`. `/robots.txt` returns 200.
- The full browser suite against the live URLs: **1146 passed, 0 failed.** That covers both ordering flows at all 11 viewports, no console errors, no failed or external requests (the site only loads its own files), pricing in cents, persistence across refresh, routing, direct URL refresh, and real touch swipe on the phone sizes.
- I opened the screenshots from that live run (contact sheets in `docs/screenshots/`, rebuilt from the live site).
- Not checked: a custom domain (none was requested), and Cloudflare's own dashboard settings.

### Also verified locally before the deploy

The same suite passed against Cloudflare's local Pages runtime (1145 of 1146; the one failure was that local runtime answering `/_headers` with 502 instead of 404, which does not happen on the real service).

## 12. Remaining limitations

- Photography gaps (section 1). The Iced Lemon Tea image is an illustration.
- Prices, outlets, delivery areas, fee and time slots need client confirmation.
- Tested in Chromium only, including emulated touch. Safari and Firefox were not tested in this session; recommended before the presentation, especially iOS Safari for the bottom sheets and safe areas.
- Tracking is simulated (6 seconds per stage) and order numbers are random.
- The ordering logic is client-side and must be rebuilt on a server when the backend phase starts. It is not a pricing authority.

## 13. Scope confirmation

Frontend only: static HTML, CSS and ES modules, with LocalStorage for state. Nothing below was built or connected:
backend API, Cloudflare Workers, D1, R2, KV, authentication, registration, membership, loyalty,
payment gateway, POS, admin dashboard, delivery integration or any paid third-party service.
The site makes no network requests beyond its own files (the browser tests enforce this). The visitor is told at checkout and on
the confirmation screen that no real order or payment is made. No personal details are collected:
checkout asks only for order type, area, time slot and payment preference.
