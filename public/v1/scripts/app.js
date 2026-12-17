import { createOrderStore, formatMoney as money } from '../../shared/js/order-core.js';
import { createOrderUI, esc, reduceMotion } from '../../shared/js/order-ui.js';
import { icons } from '../../shared/js/icons.js';
import { menu, categories, wheel, outlets, areas } from './menu.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const store = createOrderStore({ storageKey: 'ahmachimian:wheel:v1', menu, outlets, defaultMode: 'pickup' });

$$('[data-icon]').forEach((el) => { el.outerHTML = icons[el.dataset.icon] ?? ''; });
$$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

const image = (m) => (m.bowl
  ? `<img class="is-bowl" src="${m.bowl}" alt="" width="627" height="627" loading="lazy" decoding="async">`
  : `<img src="${m.photo}" alt="" width="${m.w}" height="${m.h}" loading="lazy" decoding="async">`);

const ui = createOrderUI({
  store,
  dialog: $('#dlg'),
  toastEl: $('#toast'),
  areas,
  image,
  plate: (m) => (m.bowl
    ? `<img class="plate-bowl" src="${m.bowl}" alt="${esc(m.name)}" width="627" height="627">`
    : `<img class="plate-photo" src="${m.photo}" alt="${esc(m.name)}" width="${m.w}" height="${m.h}">`),
  toppingBox: (m) => (m.bowl ? { cx: 50, cy: 37, sx: 21, sy: 12, ball: 11 } : { cx: 50, cy: 52, sx: 20, sy: 26, ball: 8.5 }),
  cartTargets: () => [$('#cart-bar:not([hidden]) .btn'), $('#cart-btn')],
  storyHTML: '<p lang="zh-Hant" class="cn story-cn">阿嬤吃麵，不只是要您吃飽，還要讓您有微笑。</p><p>Inspired by our founder’s grandmother, we serve Teochew noodles with a simple wish: that you leave with a smile.</p>',
  onMenu: () => $('#menu').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' }),
});

// ======================= the noodle wheel =======================
// Three bowls sit 120° apart on a lazy-susan seen in perspective. `p` is a
// continuous position (bowl index at the front); each bowl's angle is
// (i - p) * 120°. Moving along the ellipse gives curved travel, depth scale,
// z-order and shading from a single number.
const stage = $('#stage');
const ring = $('#ring');
const N = wheel.length;
const STEP = (2 * Math.PI) / N;
const RX = 94.7; // % of bowl width: side bowls sit at ±82% (sin 120° × 94.7)
const RY = 24;   // % of bowl height: side bowls rise 18%
const BACK_SCALE = 0.61;

ring.innerHTML = wheel.map((id, i) => {
  const m = store.byId.get(id);
  return `<button type="button" class="bowl" data-i="${i}" aria-label="${esc(m.name)}">
    <span class="contact" aria-hidden="true"></span>
    <img src="${m.bowl}" alt="" width="627" height="627" draggable="false" ${i ? '' : 'fetchpriority="high"'}>
    <span class="steam" aria-hidden="true"><i></i><i></i><i></i></span>
  </button>`;
}).join('');
const bowls = $$('.bowl', ring);

let p = 0;          // continuous position
let shown = -1;     // index currently described by the label
let raf = 0;

const mod = (n, m) => ((n % m) + m) % m;
const front = () => mod(Math.round(p), N);

function layout() {
  stage.style.setProperty('--spin', `${(-p * 120).toFixed(1)}deg`);
  bowls.forEach((el, i) => {
    let a = (i - p) * STEP;
    a = Math.atan2(Math.sin(a), Math.cos(a)); // wrap to (-π, π]
    const c = Math.cos(a);
    const back = (1 - c) / 2; // 0 front … 1 back
    const x = Math.sin(a) * RX;
    const y = -back * RY;
    const s = 1 - (1 - BACK_SCALE) * (back / 0.75);
    el.style.transform = `translate(${x.toFixed(2)}%, ${y.toFixed(2)}%) scale(${s.toFixed(4)})`;
    el.style.zIndex = String(Math.round((1 - back) * 100));
    el.style.setProperty('--depth', (1 - back).toFixed(3));
    const isFront = back < 0.02;
    el.classList.toggle('is-front', isFront);
    el.setAttribute('aria-label', `${store.byId.get(wheel[i]).name}${isFront ? ', customise' : ', bring to front'}`);
  });
  if (front() !== shown) renderLabel();
}

function renderLabel() {
  shown = front();
  const m = store.byId.get(wheel[shown]);
  const label = $('#label');
  label.innerHTML = `<div class="label-inner">
    <small><span aria-hidden="true">✦</span> 0${shown + 1} / 0${N} <span aria-hidden="true">✦</span></small>
    <h2>${esc(m.name)}</h2>
    <button type="button" class="btn btn-primary" data-customise="${m.id}"><span>Customise</span><span class="dot" aria-hidden="true">·</span><span>${money(m.price)}</span></button>
    <a class="link" href="#menu">View full menu</a>
  </div>`;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;

function animateTo(target, { duration = 720, ease = easeInOut } = {}) {
  cancelAnimationFrame(raf);
  const from = p;
  if (reduceMotion() || duration <= 0 || from === target) { p = target; return layout(); }
  const t0 = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / duration);
    p = from + (target - from) * ease(t);
    layout();
    if (t < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

const spin = (n) => animateTo(Math.round(p) + n, { duration: 560 + 160 * Math.abs(n) });

// drag / swipe with momentum
let drag = null;
let suppressClick = false;
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.label, .nav-arrow')) return;
  cancelAnimationFrame(raf);
  drag = { x: e.clientX, y: e.clientY, p0: p, moved: false, id: e.pointerId, samples: [{ t: performance.now(), x: e.clientX }] };
});
stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  if (!drag.moved) {
    if (Math.abs(dx) < 8) return;
    if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; } // vertical scroll wins
    drag.moved = true;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging');
  }
  p = drag.p0 - dx / (stage.clientWidth * 0.34);
  drag.samples.push({ t: performance.now(), x: e.clientX });
  if (drag.samples.length > 6) drag.samples.shift();
  layout();
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  stage.classList.remove('is-dragging');
  if (!d.moved) return;
  const a = d.samples[0];
  const b = d.samples[d.samples.length - 1];
  const v = (b.x - a.x) / Math.max(16, b.t - a.t); // px per ms
  const fling = -v * 160 / (stage.clientWidth * 0.34);
  const target = Math.round(p + Math.max(-1.4, Math.min(1.4, fling)));
  animateTo(target, { duration: 420 + 220 * Math.min(1, Math.abs(target - p)), ease: easeOut });
  // ignore the click that a browser may fire at the end of a drag
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 60);
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

stage.addEventListener('click', (e) => {
  if (suppressClick) return;
  const arrow = e.target.closest('[data-spin]');
  if (arrow) return spin(Number(arrow.dataset.spin));
  const c = e.target.closest('[data-customise]');
  if (c) return ui.customise(c.dataset.customise);
  const bowl = e.target.closest('.bowl');
  if (bowl) {
    const i = Number(bowl.dataset.i);
    if (i === front() && Math.abs(p - Math.round(p)) < 0.05) return ui.customise(wheel[i]);
    const delta = mod(i - front() + 1, N) - 1; // shortest way round
    return spin(delta);
  }
});
document.addEventListener('keydown', (e) => {
  if ($('#dlg').open || e.target.closest('input, select, textarea')) return;
  if (e.key === 'ArrowLeft') spin(-1);
  if (e.key === 'ArrowRight') spin(1);
});

// ======================= menu =======================
let cat = 'all';
const search = $('#search');
const grid = $('#grid');

function renderCats() {
  $('#cats').innerHTML = categories.map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${c.id === cat}">${c.label}</button>`).join('');
}
function renderGrid() {
  const q = search.value.trim().toLowerCase();
  const list = menu.filter((m) => (cat === 'all' || m.cats.includes(cat)) && (!q || `${m.name} ${m.desc}`.toLowerCase().includes(q)));
  grid.innerHTML = list.length
    ? list.map((m, i) => `<article class="card" style="--i:${i}">
        <div class="card-img${m.bowl ? ' is-bowl' : ''}">${m.bowl
          ? `<img src="${m.bowl}" alt="${esc(m.name)}" width="627" height="627" loading="lazy" decoding="async">`
          : `<img src="${m.photo}" alt="${esc(m.name)}" width="${m.w}" height="${m.h}" loading="lazy" decoding="async">`}</div>
        <h3><button type="button" class="card-hit" data-dish="${m.id}" aria-label="${esc(m.name)}, ${money(m.price)}${m.customisable === false ? ', add to cart' : ', customise'}">${esc(m.name)}</button></h3>
        <p class="card-row"><span>${money(m.price)}</span><span class="plus" aria-hidden="true">${icons.plus}</span></p>
      </article>`).join('')
    : `<div class="no-results"><p>No dishes found. Try another search or category.</p><button type="button" class="btn btn-ghost" data-clear>Show all dishes</button></div>`;
}
$('#cats').addEventListener('click', (e) => {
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
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  if (entries.some((en) => en.isIntersecting)) { grid.classList.add('is-revealed'); io.disconnect(); }
}, { rootMargin: '0px 0px -10% 0px' }) : null;
io ? io.observe(grid) : grid.classList.add('is-revealed');

// side cart panel (desktop)
const side = $('#side');
ui.bind(side);
function renderSide() {
  const t = store.totals();
  side.innerHTML = `<h2>Your cart</h2>${t.count
    ? `<p class="muted">${store.state.mode === 'delivery' ? 'Delivery from' : 'Pick-up at'} ${esc(outlets[store.state.outlet].name)}</p>
       <div class="side-lines">${ui.linesHTML()}</div>${ui.summaryHTML()}
       <button type="button" class="btn btn-primary wide" data-act="checkout"><span>Checkout</span><span>${money(t.total)}</span></button>`
    : '<p class="muted">Your cart is empty. Spin the table or pick from the menu to start your order.</p>'}`;
}

// ======================= header / nav =======================
document.addEventListener('click', (e) => {
  const n = e.target.closest('[data-nav]');
  if (!n) return;
  const act = n.dataset.nav;
  if (act === 'cart') ui.openCart();
  else if (act === 'story') ui.openStory();
  else if (act === 'outlets') ui.openOutlets();
  else if (act === 'track') ui.openTracking();
  else if (act === 'reset') { store.reset(); search.value = ''; cat = 'all'; renderCats(); renderGrid(); animateTo(0, { duration: 0 }); scrollTo(0, 0); ui.toast('Your cart has been cleared'); }
  else if (act === 'nav') {
    ui.openPanel('Menu', `<nav class="sheet-nav" aria-label="Mobile">
      <button type="button" data-act="menu">Our Menu</button>
      <button type="button" data-sheet="story">Our story</button>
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

function sync() {
  const s = store.state;
  const t = store.totals();
  $$('[data-cart-count]').forEach((el) => { el.textContent = `(${t.count})`; });
  $('#cart-btn').setAttribute('aria-label', `Cart, ${t.count} item${t.count === 1 ? '' : 's'}`);
  $('#store').innerHTML = `${icons.pin}<span>${s.mode === 'delivery' ? 'Delivery from' : 'Pick-up at'} ${esc(outlets[s.outlet].name)}</span>${icons.chevron}`;
  const bar = $('#cart-bar');
  bar.hidden = !t.count;
  document.body.classList.toggle('has-bar', !!t.count);
  $('[data-bar-count]').textContent = `View cart · ${t.count} item${t.count === 1 ? '' : 's'}`;
  $('[data-bar-total]').textContent = money(t.total);
  $$('[data-nav="track"]').forEach((el) => { el.hidden = !s.order; });
  renderSide();
}
store.subscribe(sync);

layout();
renderCats();
renderGrid();
sync();
