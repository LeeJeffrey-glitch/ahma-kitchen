import { createOrderStore, formatMoney as money } from '../../shared/js/order-core.js';
import { createOrderUI, esc, reduceMotion } from '../../shared/js/order-ui.js';
import { icons } from '../../shared/js/icons.js';
import { menu, categories, slides, outlets, areas } from './menu.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SHARED = '../shared/img/';

const store = createOrderStore({ storageKey: 'ahmachimian:heritage:v1', menu, outlets, defaultMode: 'delivery' });

// static icons in markup
$$('[data-icon]').forEach((el) => { el.outerHTML = icons[el.dataset.icon] ?? ''; });
$$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

const image = (m, variant) => `<img src="${esc(m.photo)}" alt="" width="${m.w}" height="${m.h}" loading="lazy" decoding="async"${variant === 'thumb' ? ' class="thumb"' : ''}>`;

const ui = createOrderUI({
  store,
  dialog: $('#dlg'),
  toastEl: $('#toast'),
  areas,
  image,
  plate: (m) => `<img class="plate-photo" src="${esc(m.photo)}" alt="${esc(m.name)}" width="${m.w}" height="${m.h}">`,
  toppingBox: () => ({ cx: 50, cy: 52, sx: 20, sy: 26, ball: 8.5 }),
  cartTargets: () => [$('#cart-bar:not([hidden]) .btn'), $('#cart-btn')],
  storyHTML: '<p lang="zh-Hant" class="cn story-cn">阿嬤吃麵，不只是要您吃飽，還要讓您有微笑。</p><p>Inspired by our founder’s grandmother, we serve Teochew noodles with a simple wish: that you leave with a smile.</p><p>Every bowl starts the way Ah Ma made hers: springy noodles, handmade fishballs and a chilli recipe we have never written down.</p>',
  onMenu: () => scrollToMenu(),
});

function scrollToMenu() {
  $('#menu').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
}

// ---------------- hero slider ----------------
const hero = $('#hero');
const slidesEl = $('#hero-slides');
let current = 0;

slidesEl.innerHTML = slides
  .map((s, i) => {
    const m = store.byId.get(s.id);
    const art = s.art === 'photo'
      ? `<div class="art art-photo"><img src="${s.img}" alt="${esc(s.alt)}" width="1246" height="561" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></div>`
      : `<div class="art art-bowl"><img class="shop" src="assets/shophouse.webp" alt="" width="532" height="247" loading="lazy"><span class="contact" aria-hidden="true"></span><img class="bowl" src="${m.bowl}" alt="${esc(s.alt)}" width="627" height="627" loading="lazy"></div>`;
    return `<article class="slide${i === 0 ? ' is-active' : ''}" data-i="${i}" aria-roledescription="slide" aria-label="${i + 1} of ${slides.length}" ${i === 0 ? '' : 'aria-hidden="true" inert'}>
      ${art}
      <div class="copy">
        <p class="kicker"><span>0${i + 1} / 0${slides.length}</span><span>AH MA’S SIGNATURES</span></p>
        <h2 class="title"><span>${esc(s.title[0])}</span><span>${esc(s.title[1])}${i === 0 ? '<span class="seal" lang="zh-Hant" aria-hidden="true">阿嬤<br>吃麵</span>' : ''}</span></h2>
        <p class="title-cn" lang="zh-Hant">${esc(m.cn)}</p>
        <p class="desc">${esc(m.desc)}</p>
        <div class="cta"><button type="button" class="btn btn-primary" data-quick="${m.id}"><span>Add to cart</span><span>${money(m.price)}</span></button><a class="link" href="#menu">View menu</a></div>
      </div>
    </article>`;
  })
  .join('');

function go(next, dir = next > current ? 1 : -1) {
  next = (next + slides.length) % slides.length;
  if (next === current) return;
  hero.dataset.dir = dir > 0 ? 'next' : 'prev';
  const all = $$('.slide', slidesEl);
  all.forEach((el, i) => {
    const on = i === next;
    el.classList.toggle('is-active', on);
    el.classList.toggle('was-active', i === current);
    el.toggleAttribute('inert', !on);
    on ? el.removeAttribute('aria-hidden') : el.setAttribute('aria-hidden', 'true');
  });
  current = next;
}

hero.addEventListener('click', (e) => {
  const arrow = e.target.closest('[data-hero]');
  if (arrow) return go(current + Number(arrow.dataset.hero), Number(arrow.dataset.hero));
  const quick = e.target.closest('[data-quick]');
  if (quick) {
    const m = store.byId.get(quick.dataset.quick);
    store.add(store.defaultConfig(m.id), 1);
    const img = $('.slide.is-active .art-photo img, .slide.is-active .bowl', hero);
    const r = img.getBoundingClientRect();
    // fly from the dish itself (right two thirds of the photo)
    const rect = img.classList.contains('bowl') ? r : new DOMRect(r.left + r.width * 0.45, r.top, r.width * 0.5, r.height);
    ui.flyToCart($(`.grid [data-photo="${m.id}"]`)?.currentSrc || m.photo, rect);
    ui.toast(`${m.name} added to your order`, { label: 'View cart', run: ui.openCart });
  }
});

// swipe / drag
let sx = 0, sy = 0, tracking = false;
hero.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button, a')) return;
  tracking = true; sx = e.clientX; sy = e.clientY;
});
hero.addEventListener('pointerup', (e) => {
  if (!tracking) return;
  tracking = false;
  const dx = e.clientX - sx, dy = e.clientY - sy;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) go(current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
});
hero.addEventListener('pointercancel', () => { tracking = false; });
document.addEventListener('keydown', (e) => {
  if ($('#dlg').open || e.target.closest('input, select, textarea')) return;
  if (e.key === 'ArrowLeft') go(current - 1, -1);
  if (e.key === 'ArrowRight') go(current + 1, 1);
});

// ---------------- menu grid ----------------
let cat = 'all';
const cats = $('#cats');
const search = $('#search');
const grid = $('#grid');

function renderCats() {
  cats.innerHTML = categories.map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${c.id === cat}">${c.label}</button>`).join('');
}

function renderGrid() {
  const q = search.value.trim().toLowerCase();
  const list = menu.filter((m) => (cat === 'all' || m.cats.includes(cat)) && (!q || `${m.name} ${m.cn} ${m.desc}`.toLowerCase().includes(q)));
  grid.innerHTML = list.length
    ? list.map((m, i) => `<article class="card" style="--i:${i}">
        <div class="card-photo${m.illustration ? ' is-illustration' : ''}"><img data-photo="${m.id}" src="${esc(m.photo)}" alt="${esc(m.name)}" width="${m.w}" height="${m.h}" loading="lazy" decoding="async"></div>
        <div class="card-body">
          <h3><button type="button" class="card-hit" data-dish="${m.id}" aria-label="${esc(m.name)}, ${money(m.price)}${m.customisable === false ? ', add to cart' : ', customise'}">${esc(m.name)}</button></h3>
          <p class="cn" lang="zh-Hant">${esc(m.cn)}</p>
          <p class="card-row"><span class="price">${money(m.price)}</span><span class="plus" aria-hidden="true">${icons.plus}</span></p>
        </div>
      </article>`).join('')
    : `<div class="no-results"><p>No dishes match “${esc(search.value.trim())}”.</p><button type="button" class="btn btn-ghost" data-clear>Show all dishes</button></div>`;
}

cats.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b || b.dataset.cat === cat) return;
  cat = b.dataset.cat;
  renderCats();
  renderGrid();
});
search.addEventListener('input', renderGrid);
grid.addEventListener('click', (e) => {
  if (e.target.closest('[data-clear]')) { search.value = ''; cat = 'all'; renderCats(); renderGrid(); return; }
  const card = e.target.closest('.card');
  if (!card) return;
  const id = card.querySelector('[data-dish]').dataset.dish;
  const m = store.byId.get(id);
  if (m.customisable === false) {
    store.add(store.defaultConfig(id), 1);
    const img = card.querySelector('img');
    ui.flyToCart(img.currentSrc || img.src, img.getBoundingClientRect());
    ui.toast(`${m.name} added to your order`, { label: 'View cart', run: ui.openCart });
  } else ui.customise(id);
});

// reveal grid on first view
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  if (entries.some((en) => en.isIntersecting)) { grid.classList.add('is-revealed'); io.disconnect(); }
}, { rootMargin: '0px 0px -10% 0px' }) : null;
io ? io.observe(grid) : grid.classList.add('is-revealed');

// ---------------- header / nav ----------------
document.addEventListener('click', (e) => {
  const n = e.target.closest('[data-nav]');
  if (!n) return;
  const act = n.dataset.nav;
  if (act === 'cart') ui.openCart();
  else if (act === 'story') ui.openStory();
  else if (act === 'outlets') ui.openOutlets();
  else if (act === 'track') ui.openTracking();
  else if (act === 'reset') { store.reset(); ui.toast('Your cart has been cleared'); }
  else if (act === 'nav') {
    ui.openPanel('Menu', `<nav class="sheet-nav" aria-label="Mobile">
      <button type="button" data-act="menu">Our Menu</button>
      <button type="button" data-sheet="story">Our Story</button>
      <button type="button" data-sheet="outlets">Outlets</button>
      ${store.state.order ? '<button type="button" data-sheet="track">Track order</button>' : ''}
      <button type="button" data-act="cart">Cart</button></nav>`);
  }
});
$('#dlg').addEventListener('click', (e) => {
  const s = e.target.closest('[data-sheet]');
  if (!s) return;
  ({ story: ui.openStory, outlets: () => ui.openOutlets(), track: ui.openTracking })[s.dataset.sheet]();
});

const header = $('.site-header');
const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------------- state -> page ----------------
function sync() {
  const s = store.state;
  const t = store.totals();
  $$('[data-outlet-name]').forEach((el) => { el.textContent = outlets[s.outlet].name; });
  $$('[data-cart-count]').forEach((el) => { el.textContent = `(${t.count})`; });
  $('#cart-btn').setAttribute('aria-label', `Cart, ${t.count} item${t.count === 1 ? '' : 's'}`);
  $('#mode').innerHTML = `
    <button type="button" data-mode="delivery" aria-pressed="${s.mode === 'delivery'}">${icons.scooter}<span>Delivery</span></button>
    <button type="button" data-mode="pickup" aria-pressed="${s.mode === 'pickup'}">${icons.shop}<span>Pick-up</span></button>`;
  const bar = $('#cart-bar');
  bar.hidden = !t.count;
  document.body.classList.toggle('has-bar', !!t.count);
  $('[data-bar-count]').textContent = `View cart · ${t.count} item${t.count === 1 ? '' : 's'}`;
  $('[data-bar-total]').textContent = money(t.total);
  $$('[data-nav="track"]').forEach((el) => { el.hidden = !s.order; });
}
$('#mode').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) store.setMode(b.dataset.mode);
});
store.subscribe(sync);

renderCats();
renderGrid();
sync();
