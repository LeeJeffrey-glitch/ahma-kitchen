// End-to-end + visual checks for both storefronts.
// Run:  node tests/e2e.mjs              (starts its own local server)
//       BASE_URL=https://<deployment> node tests/e2e.mjs --live   (against a deployment)
// Writes screenshots to tests/artifacts/screens/<version>/<WxH>/ and a JSON
// report to tests/artifacts/report.json.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'artifacts');
const LIVE = process.argv.includes('--live');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);

const VIEWPORTS = [
  [1920, 1080], [1536, 864], [1440, 900], [1366, 768], [1280, 720],
  [1024, 768], [768, 1024],
  [430, 932], [390, 844], [375, 812], [360, 800],
];
const isPhone = (w) => w <= 430;

const VERSIONS = {
  v1: {
    path: '/v1/', next: '.nav-arrow.next', swipe: '#stage', dish: 'specialty', price: 480, mode: 'pickup',
    slideText: () => document.querySelector('#label h2')?.textContent,
    cta: '#label [data-customise]',
  },
  v2: {
    path: '/v2/', next: '[data-hero="1"]', swipe: '#hero', dish: 'fishball', price: 450, mode: 'delivery',
    slideText: () => document.querySelector('.slide.is-active .title')?.textContent,
    cta: '.slide.is-active [data-quick]',
  },
};
const money = (c) => `S$${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`;

const results = [];
let failures = 0;
function record(version, viewport, name, ok, detail = '') {
  results.push({ version, viewport, name, ok, detail });
  if (!ok) { failures++; console.log(`  ✗ [${version} ${viewport}] ${name}${detail ? ` — ${detail}` : ''}`); }
}

// ---------- in-page layout audits ----------
function audit({ phone }) {
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const out = { overflow: document.documentElement.scrollWidth - vw, offscreen: [], clipped: [], small: [] };
  const dlg = document.querySelector('dialog[open]');
  const scope = dlg ? [dlg] : [document.body];
  const skip = '.cats, .tabs, .ring, .table, .art, .toast, .skip, .sr-only, .fly';
  const label = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
  for (const root of scope) {
    for (const el of root.querySelectorAll('h1,h2,h3,p,button,a,label,input,select,dt,dd,small,b')) {
      if (el.closest(skip) || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (dlg && !dlg.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right > vw + 1 || r.left < -1) out.offscreen.push(label(el));
      const cs = getComputedStyle(el);
      if (cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !['INPUT', 'SELECT'].includes(el.tagName)) out.clipped.push(label(el));
      if (phone && el.matches('button, a, input, select, label.chip') && !el.matches('.card-hit, .brand') && (r.height < 43.5 || r.width < 43.5)) {
        if (r.bottom > 0 && r.top < vh) out.small.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
  }
  return out;
}

const rectOf = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom, r: r.right }; });
const intersects = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;

async function checkLayout(page, version, vp, step, w) {
  await settle(page);
  const a = await page.evaluate(audit, { phone: isPhone(w) });
  record(version, vp, `${step}: no horizontal overflow`, a.overflow <= 0, `scrollWidth exceeds viewport by ${a.overflow}px`);
  record(version, vp, `${step}: no text outside viewport`, !a.offscreen.length, a.offscreen.slice(0, 4).join(' | '));
  record(version, vp, `${step}: no clipped text`, !a.clipped.length, a.clipped.slice(0, 4).join(' | '));
  if (isPhone(w)) record(version, vp, `${step}: touch targets ≥ 44px`, !a.small.length, a.small.slice(0, 5).join(' | '));
}

// wait until every finite animation / transition has finished
const settle = (page) => page.waitForFunction(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity).length === 0, null, { timeout: 4000 }).catch(() => {});

async function fullyVisible(page, sel) {
  await settle(page);
  const r = await rectOf(page, sel);
  const vh = await page.evaluate(() => innerHeight);
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  return { ok: r.y >= -0.5 && r.b <= vh + 0.5 && r.x >= -0.5 && r.r <= vw + 0.5, r };
}

async function touchSwipe(page, sel, dx) {
  const box = await page.locator(sel).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + Math.min(box.height * 0.45, 260);
  const x0 = box.x + box.width * 0.7;
  const pt = (x) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0) });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (dx * i) / 8) }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

// ---------- per-viewport journey with screenshots ----------
async function journey(browser, base, version, [w, h], extra = {}) {
  const V = VERSIONS[version];
  const vp = `${w}x${h}`;
  const dir = path.join(OUT, 'screens', version, vp);
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: isPhone(w) || w === 768, isMobile: isPhone(w), deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage();
  const problems = [];
  const origin = new URL(base).origin;
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) problems.push(`external request: ${r.url()}`); });
  const shot = async (n) => { await page.waitForTimeout(250); await settle(page); await page.screenshot({ path: path.join(dir, `${n}.png`) }); };
  const tag = extra.reducedMotion ? `${vp} reduced-motion` : vp;

  await page.goto(base + V.path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  if (!extra.reducedMotion) await shot('01-home');
  await checkLayout(page, version, tag, 'home', w);

  // hero / stage specifics
  if (version === 'v2') {
    const cta = await fullyVisible(page, V.cta);
    if (w > 900) record(version, tag, 'home: Add to cart fully visible above the fold', cta.ok, JSON.stringify(cta.r));
    const vm = await rectOf(page, '.slide.is-active .cta .link');
    const trim = await rectOf(page, '.trim');
    const arrows = await rectOf(page, '.hero-arrows');
    record(version, tag, 'home: CTA has bottom spacing above porcelain trim', cta.r.b <= trim.y - 8 && vm.b <= trim.y - 4, `cta bottom ${cta.r.b}, link bottom ${vm.b}, trim ${trim.y}`);
    record(version, tag, 'home: arrows do not overlap CTA', !intersects(cta.r, arrows) && !intersects(vm, arrows));
    const lines = await page.locator('.slide.is-active .title').evaluate((t) => [...t.children].map((s) => s.getBoundingClientRect().height / (parseFloat(getComputedStyle(t).fontSize) * 0.94)));
    record(version, tag, 'home: title is exactly two lines', lines.length === 2 && lines.every((l) => l < 1.45), lines.map((l) => l.toFixed(2)).join(','));
    const titleR = await rectOf(page, '.slide.is-active .title');
    record(version, tag, 'home: title does not overlap CTA', titleR.b <= cta.r.y);
  } else {
    const cta = await fullyVisible(page, V.cta);
    if (w > 900) record(version, tag, 'home: Customise fully visible above the fold', cta.ok, JSON.stringify(cta.r));
    const label = await rectOf(page, '#label');
    const prev = await rectOf(page, '.nav-arrow.prev');
    const next = await rectOf(page, '.nav-arrow.next');
    record(version, tag, 'home: arrows do not overlap label', !intersects(label, prev) && !intersects(label, next));
  }

  // alternative slide
  const before = await page.evaluate(V.slideText);
  if (isPhone(w)) await touchSwipe(page, V.swipe, -160);
  else await page.locator(V.next).click();
  await page.waitForTimeout(1100);
  const after = await page.evaluate(V.slideText);
  record(version, tag, `carousel: ${isPhone(w) ? 'touch swipe' : 'next arrow'} changes slide`, before !== after, `${before} → ${after}`);
  if (!extra.reducedMotion) await shot('02-carousel');
  await checkLayout(page, version, tag, 'carousel', w);

  // menu
  await page.locator('#menu').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#menu').scrollIntoView());
  await page.waitForTimeout(800);
  if (!extra.reducedMotion) await shot('03-menu');
  await checkLayout(page, version, tag, 'menu', w);
  const cards = await page.locator('.card').count();
  record(version, tag, 'menu: all dishes rendered', cards === (version === 'v1' ? 5 : 6), `${cards} cards`);

  // customise
  await page.locator(`.card-hit[data-dish="${V.dish}"]`).click();
  await page.waitForSelector('#dlg[open] .cz-add');
  await page.waitForTimeout(450);
  const chip = page.locator('#dlg label.chip', { hasText: 'Hot' });
  await chip.click();
  for (const [k, n] of [['fishball', 2], ['meatball', 1]]) for (let i = 0; i < n; i++) await page.locator(`#dlg [data-act=extra][data-k=${k}][data-d="1"]`).click();
  const expected = V.price + 300;
  const priceText = await page.locator('#dlg [data-price]').textContent();
  record(version, tag, 'customise: live price = base + 3 extras', priceText === money(expected), `${priceText} vs ${money(expected)}`);
  const balls = await page.locator('#dlg .ball').count();
  record(version, tag, 'customise: 3 toppings animated onto the bowl', balls === 3, `${balls}`);
  const addBtn = await fullyVisible(page, '#dlg .cz-add');
  record(version, tag, 'customise: Add to cart button fully visible', addBtn.ok, JSON.stringify(addBtn.r));
  if (!extra.reducedMotion) await shot('04-customise');
  await checkLayout(page, version, tag, 'customise', w);

  // add → cart
  await page.locator('#dlg .cz-add').click();
  await page.waitForTimeout(900);
  const count = await page.locator('[data-cart-count]').first().textContent();
  record(version, tag, 'cart: header count updates', count.trim() === '(1)', count);
  if (w <= 900) {
    const bar = await fullyVisible(page, '#cart-bar .btn');
    record(version, tag, 'cart: sticky cart bar visible', bar.ok, JSON.stringify(bar.r));
    const toast = await rectOf(page, '#toast');
    record(version, tag, 'cart: toast does not cover sticky bar', !intersects(toast, bar.r));
  }
  await page.locator(w <= 900 ? '#cart-bar .btn' : '#cart-btn').click();
  await page.waitForSelector('#dlg[open][data-view=cart]');
  const total = (await page.locator('#dlg .sum-total dd').textContent()).trim();
  const expTotal = expected + (V.mode === 'delivery' ? 250 : 0);
  record(version, tag, 'cart: total correct', total === money(expTotal), `${total} vs ${money(expTotal)}`);
  const co = await fullyVisible(page, '#dlg [data-act=checkout]');
  record(version, tag, 'cart: Checkout button fully visible', co.ok, JSON.stringify(co.r));
  if (!extra.reducedMotion) await shot('05-cart');
  await checkLayout(page, version, tag, 'cart', w);

  // checkout
  await page.locator('#dlg [data-act=checkout]').click();
  await page.waitForSelector('#dlg[data-view=checkout] [data-act=place]');
  const place = await fullyVisible(page, '#dlg [data-act=place]');
  record(version, tag, 'checkout: Place order button fully visible', place.ok, JSON.stringify(place.r));
  const notice = await page.locator('#dlg .notice').textContent();
  record(version, tag, 'checkout: no-real-order notice shown', /not.*submit a real order/.test(notice));
  if (!extra.reducedMotion) await shot('06-checkout');
  await checkLayout(page, version, tag, 'checkout', w);

  // confirmation
  await page.locator('#dlg [data-act=place]').click();
  await page.waitForSelector('#dlg[data-view=tracking]', { timeout: 5000 });
  await page.waitForTimeout(700);
  const conf = await page.locator('#dlg .notice-strong').textContent();
  record(version, tag, 'confirmation: states no order or payment was made', /No actual order has been placed and no payment has been taken/.test(conf));
  const after2 = await page.locator('[data-cart-count]').first().textContent();
  record(version, tag, 'confirmation: cart cleared after order', after2.trim() === '(0)');
  if (!extra.reducedMotion) await shot('07-confirmation');
  await checkLayout(page, version, tag, 'confirmation', w);

  record(version, tag, 'no console errors, failed or external requests', !problems.length, problems.slice(0, 5).join(' | '));
  await ctx.close();
}

// ---------- deeper functional scenario (one desktop + one phone) ----------
async function deep(browser, base, version, [w, h]) {
  const V = VERSIONS[version];
  const tag = `${w}x${h} deep`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: isPhone(w), isMobile: isPhone(w) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + V.path, { waitUntil: 'networkidle' });
  const openCart = async () => { await page.locator(w <= 900 ? '#cart-bar .btn' : '#cart-btn').click(); await page.waitForSelector('#dlg[open][data-view=cart]'); await page.waitForTimeout(350); };
  const closeDlg = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); };
  const lines = () => page.locator('#dlg .line').count();
  const addDefault = async () => {
    await page.locator(`.card-hit[data-dish="${V.dish}"]`).click();
    await page.waitForSelector('#dlg[open] .cz-add');
    await page.locator('#dlg .cz-add').click();
    await page.waitForTimeout(600);
  };

  await addDefault();
  await addDefault();
  await openCart();
  record(version, tag, 'same configuration merges into one line', (await lines()) === 1 && (await page.locator('#dlg .line output').first().textContent()) === '2');
  await closeDlg();
  record(version, tag, 'Esc closes the dialog', !(await page.locator('#dlg').evaluate((d) => d.open)));

  // different configuration → separate line
  await page.locator(`.card-hit[data-dish="${V.dish}"]`).click();
  await page.waitForSelector('#dlg[open] .cz-add');
  await page.locator('#dlg label.chip', { hasText: 'None' }).click();
  await page.locator('#dlg .cz-add').click();
  await page.waitForTimeout(600);
  await openCart();
  record(version, tag, 'different configuration is a separate line', (await lines()) === 2);

  // edit second line back to default chilli → merges (qty 3)
  await page.locator('#dlg .line').nth(1).locator('[data-act=edit]').click();
  await page.waitForSelector('#dlg[data-view=customise]');
  record(version, tag, 'edit opens customiser with saved options', await page.locator('#dlg input[name=chilli][value=None]').isChecked());
  await page.locator('#dlg label.chip', { hasText: 'Mild' }).click();
  await page.locator('#dlg .cz-add').click();
  await page.waitForSelector('#dlg[data-view=cart]');
  await page.waitForTimeout(350);
  record(version, tag, 'editing into an identical configuration merges lines', (await lines()) === 1 && (await page.locator('#dlg .line output').first().textContent()) === '3');

  // quantity, add-on, remove
  await page.locator('#dlg .line [data-act=qty][data-d="1"]').first().click();
  await page.waitForTimeout(300);
  record(version, tag, 'quantity + updates line total', (await page.locator('#dlg .line-side b').first().textContent()) === money(V.price * 4));
  await page.locator('#dlg [data-act=addon]').first().click();
  await page.waitForTimeout(350);
  record(version, tag, 'recommended add-on can be added', (await lines()) === 2);
  await page.locator('#dlg .line').nth(1).locator('[data-act=remove]').click();
  await page.waitForTimeout(350);
  record(version, tag, 'remove deletes the line', (await lines()) === 1);

  // outlet + mode from the cart
  await page.locator('#dlg [data-act=outlets]').click();
  await page.locator('#dlg [data-act=pick-outlet][data-i="2"]').click();
  await page.waitForSelector('#dlg[data-view=cart]');
  record(version, tag, 'outlet selection returns to cart', (await page.locator('#dlg .outlet-row b').textContent()) === 'Parkway Parade');
  const other = V.mode === 'delivery' ? 'pickup' : 'delivery';
  await page.locator(`#dlg [data-act=mode][data-mode=${other}]`).click();
  await page.waitForTimeout(300);
  const feeShown = await page.locator('#dlg .sum dt', { hasText: 'Delivery fee' }).count();
  record(version, tag, 'delivery fee shown only for delivery', other === 'delivery' ? feeShown === 1 : feeShown === 0);
  await closeDlg();

  // persistence + direct refresh
  await page.reload({ waitUntil: 'networkidle' });
  await openCart();
  record(version, tag, 'cart, outlet and mode persist across refresh', (await lines()) === 1 && (await page.locator('#dlg .outlet-row b').textContent()) === 'Parkway Parade' && (await page.locator(`#dlg [data-act=mode][data-mode=${other}]`).getAttribute('aria-pressed')) === 'true');
  await closeDlg();

  // storage isolation between storefronts
  const otherVersion = version === 'v1' ? 'v2' : 'v1';
  const p2 = await ctx.newPage();
  await p2.goto(base + VERSIONS[otherVersion].path, { waitUntil: 'networkidle' });
  record(version, tag, `cart is not shared with ${otherVersion} (separate storage keys)`, (await p2.locator('[data-cart-count]').first().textContent()).trim() === '(0)');
  await p2.close();

  // checkout → simulated tracking advances
  await openCart();
  await page.locator('#dlg [data-act=checkout]').click();
  await page.locator('#dlg [data-act=place]').dblclick(); // double submit must not break anything
  await page.waitForSelector('#dlg[data-view=tracking]');
  await page.waitForTimeout(6600);
  record(version, tag, 'simulated tracking advances to the next stage', (await page.locator('#dlg .steps li.now span').textContent()) === 'Preparing your bowl');
  await closeDlg();
  if (w > 900) record(version, tag, 'Track order link appears after ordering', await page.locator('.nav [data-nav=track]').isVisible());
  await page.locator('[data-nav=track]').first().evaluate((b) => b.click());
  await page.waitForSelector('#dlg[data-view=tracking]');
  record(version, tag, 'tracking can be reopened', true);
  await closeDlg();

  // search + categories + empty state
  await page.locator('#search').fill('zzzz');
  await page.waitForTimeout(200);
  record(version, tag, 'search empty state', await page.locator('.no-results').isVisible());
  await page.locator('.no-results [data-clear]').click();
  await page.locator('#search').fill('laksa');
  await page.waitForTimeout(200);
  record(version, tag, 'search finds a dish', (await page.locator('.card').count()) === 1);
  await page.locator('#search').fill('');
  await page.locator('[data-cat=drinks]').click();
  await page.waitForTimeout(200);
  record(version, tag, 'category filter', (await page.locator('.card').count()) === 1 && (await page.locator('.card h3').textContent()).includes('Lemon'));

  // start over
  await page.locator('[data-nav=reset]').click();
  await page.waitForTimeout(300);
  record(version, tag, 'start over clears the cart', (await page.locator('[data-cart-count]').first().textContent()).trim() === '(0)');
  record(version, tag, 'deep scenario: no runtime errors', !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function routing(base) {
  const get = (p) => fetch(base + p, { redirect: 'manual' });
  const root = await get('/');
  record('site', '-', 'root redirects to /v2/', [301, 302, 307, 308].includes(root.status) && /\/v2\/$/.test(root.headers.get('location') || ''), `${root.status} ${root.headers.get('location')}`);
  for (const p of ['/v1/', '/v2/']) {
    const r = await get(p);
    record('site', '-', `${p} returns 200`, r.status === 200, String(r.status));
    record('site', '-', `${p} sends noindex`, /noindex/.test(r.headers.get('x-robots-tag') || ''), r.headers.get('x-robots-tag') || 'missing');
  }
  const nf = await get('/does-not-exist');
  record('site', '-', 'unknown path returns 404 page', nf.status === 404, String(nf.status));
  for (const p of ['/originals/', '/tests/e2e.mjs', '/docs/', '/README.md', '/_headers']) {
    const r = await get(p);
    record('site', '-', `${p} not served`, r.status === 404, String(r.status));
  }
}

// ---------- main ----------
const server = LIVE ? null : await start(0);
const base = LIVE ? process.env.BASE_URL.replace(/\/$/, '') : `http://127.0.0.1:${server.address().port}`;
console.log(`Testing ${base}`);
fs.mkdirSync(OUT, { recursive: true });
// E2E_PROXY=http://host:port routes the browser through a proxy (optional; e.g. a locked-down network).
const browser = await chromium.launch(process.env.E2E_PROXY ? { proxy: { server: process.env.E2E_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
try {
  await routing(base);
  for (const version of Object.keys(VERSIONS)) {
    if (ONLY && ONLY !== version) continue;
    for (const vp of VIEWPORTS) {
      process.stdout.write(`${version} ${vp.join('x')}\n`);
      await journey(browser, base, version, vp);
    }
    await journey(browser, base, version, [1440, 900], { reducedMotion: 'reduce' });
    await journey(browser, base, version, [390, 844], { reducedMotion: 'reduce' });
    await deep(browser, base, version, [1440, 900]);
    await deep(browser, base, version, [390, 844]);
  }
} finally {
  await browser.close();
  server?.close();
}
const passed = results.filter((r) => r.ok).length;
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base, passed, failed: failures, results }, null, 2));
console.log(`\n${passed} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
