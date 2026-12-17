// Shared ordering UI: customiser, cart drawer, checkout, confirmation + tracking,
// outlet picker, toast and add-to-cart flight. Rendered into a single native
// <dialog> (focus trap, Esc, inert background for free). Version-specific look
// comes from each storefront's CSS variables.
import { formatMoney as money, CHILLI, EXTRA_PRICE, MAX_EXTRA, MAX_QTY, STAGE_MS } from './order-core.js';
import { icons } from './icons.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const SHELL = { customise: 'sheet', cart: 'drawer', checkout: 'drawer', tracking: 'drawer', outlets: 'modal', story: 'modal', nav: 'modal' };
// normalised topping slots inside the plate's food area
const SLOTS = {
  fishball: [[-0.5, -0.05], [-0.1, -0.5], [-0.3, 0.45]],
  meatball: [[0.38, 0.05], [0.62, -0.38], [0.12, 0.5]],
};

export function createOrderUI({ store, dialog, toastEl, image, plate, toppingBox, cartTargets, areas, storyHTML, onMenu }) {
  let view = null;
  let returnTo = null;
  let cz = null; // customiser draft
  let ck = { slot: 0, payment: 0 }; // checkout choices
  let trackTimer = 0;
  let opener = null;
  let lastStage = -1;

  const item = (id) => store.byId.get(id);
  const outletName = () => store.outlets[store.state.outlet].name;

  // ---------- dialog shell ----------
  function open(kind, html, { keepShell = false } = {}) {
    const shell = keepShell && dialog.open ? dialog.dataset.shell : SHELL[kind];
    const wasOpen = dialog.open;
    view = kind;
    clearInterval(trackTimer);
    dialog.dataset.shell = shell;
    dialog.dataset.view = kind;
    dialog.setAttribute('aria-labelledby', 'dlg-title');
    dialog.innerHTML = `<div class="dlg-inner${wasOpen ? ' swap-in' : ''}"><button type="button" class="dlg-close" data-act="close" aria-label="Close">${icons.close}</button>${html}</div>`;
    if (!wasOpen) {
      opener = document.activeElement;
      clearTimeout(toastTimer);
      hideToast();
      dialog.classList.remove('is-closing');
      dialog.showModal();
    }
    const title = dialog.querySelector('#dlg-title');
    if (wasOpen && title) title.focus({ preventScroll: true });
    dialog.querySelectorAll('.dlg-scroll').forEach((el) => (el.scrollTop = 0));
  }

  function close() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    clearInterval(trackTimer);
    if (reduceMotion()) return dialog.close();
    dialog.classList.add('is-closing');
    const done = () => { dialog.classList.remove('is-closing'); if (dialog.open) dialog.close(); };
    dialog.addEventListener('animationend', done, { once: true });
    setTimeout(done, 450); // safety net if animationend does not fire
  }

  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    clearInterval(trackTimer);
    view = null;
    cz = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  // ---------- shared fragments ----------
  const stepper = (value, act, attrs, label, min = 1, max = MAX_QTY) => `
    <div class="stepper" role="group" aria-label="${esc(label)}">
      <button type="button" data-act="${act}" ${attrs} data-d="-1" aria-label="Decrease ${esc(label)}" ${value <= min ? 'disabled' : ''}>${icons.minus}</button>
      <output aria-live="polite">${value}</output>
      <button type="button" data-act="${act}" ${attrs} data-d="1" aria-label="Increase ${esc(label)}" ${value >= max ? 'disabled' : ''}>${icons.plus}</button>
    </div>`;

  const modeToggle = (act) => `
    <div class="seg" role="group" aria-label="Order type">
      <button type="button" data-act="${act}" data-mode="delivery" aria-pressed="${store.state.mode === 'delivery'}">${icons.scooter}<span>Delivery</span></button>
      <button type="button" data-act="${act}" data-mode="pickup" aria-pressed="${store.state.mode === 'pickup'}">${icons.shop}<span>Pick-up</span></button>
    </div>`;

  const outletRow = (from) => `
    <button type="button" class="outlet-row" data-act="outlets" data-from="${from}">
      ${icons.pin}<span><small>${store.state.mode === 'delivery' ? 'Delivering from' : 'Pick up at'}</small><b>${esc(outletName())}</b></span><em>Change</em>
    </button>`;

  // ---------- customiser ----------
  function customise(id, { lineUid = null } = {}) {
    const m = item(id);
    if (!m) return;
    if (m.customisable === false && !lineUid) {
      store.add(store.defaultConfig(id), 1);
      afterAdd(m, null);
      return;
    }
    const line = lineUid ? store.state.items.find((i) => i.uid === lineUid) : null;
    cz = { m, config: line ? { ...line.config } : store.defaultConfig(id), q: line ? line.q : 1, uid: line?.uid ?? null };
    const group = (key, title, options) => {
      if (!options?.length) return '';
      if (options.length === 1) return `<p class="opt-fixed"><span>${title}</span>${esc(options[0])}</p>`;
      return `<fieldset class="opt"><legend>${title}</legend><div class="chips">${options
        .map((o) => `<label class="chip"><input type="radio" name="${key}" value="${esc(o)}" ${cz.config[key] === o ? 'checked' : ''}><span>${esc(o)}</span></label>`)
        .join('')}</div></fieldset>`;
    };
    const extras = m.extras
      ? `<fieldset class="opt"><legend>Extra toppings</legend>${['fishball', 'meatball']
          .map((k) => `<div class="extra"><div><b>Extra ${k}s</b><small>+${money(EXTRA_PRICE)} each · up to ${MAX_EXTRA}</small></div>${stepper(cz.config[k], 'extra', `data-k="${k}"`, `extra ${k}s`, 0, MAX_EXTRA)}</div>`)
          .join('')}</fieldset>`
      : '';
    open('customise', `
      <div class="cz">
        <div class="cz-visual"><div class="cz-plate" style="${toppingVars(m)}">${plate(m)}<span class="steam" aria-hidden="true"><i></i><i></i><i></i></span><div class="cz-toppings" aria-hidden="true"></div></div></div>
        <form class="cz-form" novalidate>
          <div class="dlg-scroll cz-scroll">
            <p class="eyebrow">${cz.uid ? 'Edit your bowl' : 'Make it yours'}</p>
            <h2 id="dlg-title" tabindex="-1">${esc(m.name)}</h2>
            ${m.cn ? `<p class="cn" lang="zh-Hant">${esc(m.cn)}</p>` : ''}
            ${m.desc ? `<p class="desc">${esc(m.desc)}</p>` : ''}
            <p class="base-price">From ${money(m.price)}</p>
            ${group('noodle', 'Noodles', m.noodles)}
            ${group('style', 'Dry or soup', m.styles)}
            ${m.chilli === false ? '' : group('chilli', 'Chilli level', CHILLI)}
            ${extras}
          </div>
          <div class="cz-bar">
            ${stepper(cz.q, 'cz-qty', '', 'quantity')}
            <button type="submit" class="btn btn-primary cz-add"><span>${cz.uid ? 'Update item' : 'Add to cart'}</span><span class="price" data-price></span></button>
          </div>
        </form>
      </div>`);
    renderToppings(false);
    updateCz();
  }

  function toppingVars(m) {
    const b = { ...toppingBox(m) };
    return `--tx:${b.cx}%;--ty:${b.cy}%;--sx:${b.sx}%;--sy:${b.sy}%;--ball:${b.ball}%`;
  }

  function renderToppings(animate) {
    const host = dialog.querySelector('.cz-toppings');
    if (!host || !cz) return;
    const box = toppingBox(cz.m);
    for (const k of ['fishball', 'meatball']) {
      const have = [...host.querySelectorAll(`.ball[data-k="${k}"]:not(.out)`)];
      const want = cz.config[k];
      for (let i = have.length; i < want; i++) {
        const [nx, ny] = SLOTS[k][i];
        const b = document.createElement('i');
        b.className = `ball ball-${k}${animate && !reduceMotion() ? ' drop' : ''}`;
        b.dataset.k = k;
        b.style.left = `${box.cx + nx * box.sx}%`;
        b.style.top = `${box.cy + ny * box.sy}%`;
        b.style.setProperty('--r', `${(i * 47 + (k === 'meatball' ? 120 : 0)) % 360}deg`);
        host.append(b);
      }
      have.slice(want).forEach((b) => {
        if (reduceMotion()) return b.remove();
        b.classList.add('out');
        b.addEventListener('animationend', () => b.remove(), { once: true });
      });
    }
  }

  function updateCz() {
    if (!cz) return;
    const price = dialog.querySelector('[data-price]');
    const total = store.unitPrice(cz.config) * cz.q;
    if (price) {
      price.textContent = money(total);
      price.classList.remove('bump');
      void price.offsetWidth; // restart animation
      price.classList.add('bump');
    }
    const q = dialog.querySelector('.cz-bar .stepper');
    if (q) q.outerHTML = stepper(cz.q, 'cz-qty', '', 'quantity');
    dialog.querySelectorAll('.extra .stepper').forEach((el) => {
      const k = el.querySelector('[data-k]').dataset.k;
      el.outerHTML = stepper(cz.config[k], 'extra', `data-k="${k}"`, `extra ${k}s`, 0, MAX_EXTRA);
    });
  }

  function czSubmit() {
    if (!cz) return;
    const visual = dialog.querySelector('.cz-plate img');
    const rect = visual?.getBoundingClientRect();
    const src = visual?.currentSrc || visual?.src;
    if (cz.uid) {
      store.replace(cz.uid, cz.config, cz.q);
      cz = null;
      openCart();
      toast('Item updated');
      return;
    }
    const m = cz.m;
    store.add(cz.config, cz.q);
    cz = null;
    close();
    afterAdd(m, rect && src ? { rect, src } : null);
  }

  function afterAdd(m, from) {
    if (from) flyToCart(from.src, from.rect);
    else bumpCart();
    toast(`${m.name} added to your order`, { label: 'View cart', run: openCart });
  }

  // ---------- add-to-cart flight ----------
  function flyToCart(src, rect) {
    const target = cartTargets().find((el) => el && el.offsetParent !== null && el.getBoundingClientRect().width);
    if (!target || !src || !rect || reduceMotion()) return bumpCart();
    const t = target.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height, 220);
    const img = new Image();
    img.src = src;
    img.alt = '';
    img.className = 'fly';
    const x0 = rect.left + rect.width / 2 - size / 2;
    const y0 = rect.top + rect.height / 2 - size / 2;
    Object.assign(img.style, { left: `${x0}px`, top: `${y0}px`, width: `${size}px`, height: `${size}px` });
    document.body.append(img);
    const dx = t.left + t.width / 2 - (x0 + size / 2);
    const dy = t.top + t.height / 2 - (y0 + size / 2);
    const lift = Math.min(160, Math.abs(dy) * 0.5 + 60);
    const anim = img.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(.55)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.6 },
      ],
      { duration: 720, easing: 'cubic-bezier(.45,.05,.35,1)' },
    );
    anim.onfinish = () => { img.remove(); bumpCart(); };
  }

  function bumpCart() {
    cartTargets().forEach((el) => {
      if (!el) return;
      el.classList.remove('cart-bump');
      void el.offsetWidth;
      el.classList.add('cart-bump');
    });
  }

  // ---------- cart ----------
  function linesHTML({ compact = false } = {}) {
    return store.state.items
      .map((l) => {
        const m = item(l.config.id);
        const total = store.unitPrice(l.config) * l.q;
        return `<article class="line">
          <div class="line-thumb">${image(m, 'thumb')}</div>
          <div class="line-main">
            <h3>${esc(m.name)}</h3>
            ${m.customisable === false ? '' : `<p class="line-detail">${esc(store.describe(l.config))}</p>`}
            <div class="line-actions">
              ${m.customisable === false || compact ? '' : `<button type="button" class="link" data-act="edit" data-uid="${esc(l.uid)}">Edit</button>`}
              <button type="button" class="link" data-act="remove" data-uid="${esc(l.uid)}" aria-label="Remove ${esc(m.name)}">Remove</button>
            </div>
          </div>
          <div class="line-side"><b>${money(total)}</b>${stepper(l.q, 'qty', `data-uid="${esc(l.uid)}"`, `quantity of ${m.name}`, 0)}</div>
        </article>`;
      })
      .join('');
  }

  function summaryHTML() {
    const t = store.totals();
    return `<dl class="sum">
      <div><dt>Subtotal</dt><dd>${money(t.subtotal)}</dd></div>
      ${store.state.mode === 'delivery' ? `<div><dt>Delivery fee</dt><dd>${money(t.fee)}</dd></div>` : ''}
      <div class="sum-total"><dt>Total</dt><dd>${money(t.total)}</dd></div>
    </dl>`;
  }

  function addonsHTML() {
    const inCart = new Set(store.state.items.map((i) => i.config.id));
    const recs = store.menu.filter((m) => m.recommend && !inCart.has(m.id)).slice(0, 2);
    if (!recs.length) return '';
    return `<section class="addons"><h3>Goes well with</h3>${recs
      .map((m) => `<div class="addon"><div class="line-thumb">${image(m, 'thumb')}</div><div><b>${esc(m.name)}</b><small>${money(m.price)}</small></div><button type="button" class="btn btn-ghost btn-sm" data-act="addon" data-id="${esc(m.id)}" aria-label="Add ${esc(m.name)}">${icons.plus}<span>Add</span></button></div>`)
      .join('')}</section>`;
  }

  function openCart({ keepShell = false } = {}) {
    const t = store.totals();
    const body = t.count
      ? `${linesHTML()}${addonsHTML()}`
      : `<div class="empty"><div class="empty-ico">${icons.bag}</div><h3>Your cart is empty</h3><p>Ah Ma’s noodles are only a tap away.</p><button type="button" class="btn btn-primary" data-act="menu">Browse the menu</button></div>`;
    open('cart', `
      <div class="drawer">
        <header class="dr-head"><h2 id="dlg-title" tabindex="-1">Your order</h2><p class="muted">${t.count} item${t.count === 1 ? '' : 's'}</p></header>
        <div class="dlg-scroll dr-body">
          ${modeToggle('mode')}
          ${outletRow('cart')}
          ${body}
        </div>
        ${t.count ? `<footer class="dr-foot">${summaryHTML()}<button type="button" class="btn btn-primary wide" data-act="checkout"><span>Checkout</span><span>${money(t.total)}</span></button><button type="button" class="link center" data-act="menu">Continue ordering</button></footer>` : ''}
      </div>`, { keepShell });
  }

  // ---------- checkout ----------
  function slots() {
    const now = new Date();
    const base = new Date(Math.ceil((now.getTime() + 45 * 60000) / (15 * 60000)) * 15 * 60000);
    const fmt = (d) => d.toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit' });
    const asap = store.state.mode === 'delivery' ? 'As soon as possible · 35–45 min' : 'As soon as possible · 15 min';
    return [asap, ...[0, 15, 30].map((m) => `Today, ${fmt(new Date(base.getTime() + m * 60000))}`)];
  }
  const payments = () => (store.state.mode === 'delivery' ? ['PayNow', 'Credit / debit card'] : ['PayNow', 'Credit / debit card', 'Pay at counter']);

  function openCheckout() {
    const t = store.totals();
    if (!t.count) return openCart();
    if (ck.payment >= payments().length) ck.payment = 0;
    const radios = (name, list, sel) => `<div class="chips chips-col">${list
      .map((o, i) => `<label class="chip"><input type="radio" name="${name}" value="${i}" ${i === sel ? 'checked' : ''}><span>${esc(o)}</span></label>`)
      .join('')}</div>`;
    open('checkout', `
      <div class="drawer">
        <header class="dr-head"><button type="button" class="back" data-act="cart">${icons.left}<span>Cart</span></button><h2 id="dlg-title" tabindex="-1">Checkout</h2></header>
        <div class="dlg-scroll dr-body">
          <section class="ck"><h3><span>1</span> Order type</h3>${modeToggle('ck-mode')}${outletRow('checkout')}
            ${store.state.mode === 'delivery' ? `<label class="field"><span>Delivery area</span><select data-field="area">${areas.map((a, i) => `<option value="${i}" ${i === store.state.area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}
          </section>
          <section class="ck"><h3><span>2</span> ${store.state.mode === 'delivery' ? 'Delivery time' : 'Pick-up time'}</h3>${radios('slot', slots(), ck.slot)}</section>
          <section class="ck"><h3><span>3</span> Payment method</h3>${radios('payment', payments(), ck.payment)}</section>
          <section class="ck"><h3>Order summary</h3>
            <ul class="mini">${store.state.items.map((l) => `<li><span>${l.q} × ${esc(item(l.config.id).name)}${item(l.config.id).customisable === false ? '' : `<small>${esc(store.describe(l.config))}</small>`}</span><b>${money(store.unitPrice(l.config) * l.q)}</b></li>`).join('')}</ul>
            ${summaryHTML()}
          </section>
          <p class="notice">${icons.info}<span>This website presents the ordering experience only. Placing an order here will <b>not</b> submit a real order or take any payment.</span></p>
        </div>
        <footer class="dr-foot"><button type="button" class="btn btn-primary wide" data-act="place"><span>Place order</span><span>${money(t.total)}</span></button></footer>
      </div>`);
  }

  function place(btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.classList.add('is-busy');
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Placing order…</span>';
    setTimeout(() => {
      const order = store.placeOrder({ slot: slots()[ck.slot], payment: payments()[ck.payment], areaName: areas[store.state.area] });
      if (!order) return openCart();
      ck = { slot: 0, payment: 0 };
      openTracking({ fresh: true });
    }, reduceMotion() ? 50 : 900);
  }

  // ---------- confirmation + simulated tracking ----------
  const STAGES = {
    delivery: ['Order received', 'Preparing your bowl', 'Out for delivery', 'Delivered'],
    pickup: ['Order received', 'Preparing your bowl', 'Ready for pick-up', 'Collected'],
  };

  function openTracking({ fresh = false } = {}) {
    const o = store.state.order;
    if (!o) return openCart();
    const stage = store.trackingStage(o);
    lastStage = stage;
    const names = STAGES[o.mode] ?? STAGES.pickup;
    const outlet = store.outlets[o.outlet]?.name ?? '';
    open('tracking', `
      <div class="drawer">
        <header class="dr-head track-head${fresh ? ' fresh' : ''}">
          <div class="tick" aria-hidden="true">${icons.check}</div>
          <p class="eyebrow">Order ${esc(o.no)}</p>
          <h2 id="dlg-title" tabindex="-1">${fresh ? 'Thank you! Your order is in.' : 'Order status'}</h2>
        </header>
        <div class="dlg-scroll dr-body">
          <p class="notice notice-strong">${icons.info}<span><b>No actual order has been placed and no payment has been taken.</b> This website showcases the ordering experience; the steps below are simulated.</span></p>
          <div class="track-meta"><p>${o.mode === 'delivery' ? icons.scooter : icons.shop}<span>${o.mode === 'delivery' ? `Delivery to ${esc(o.areaName)} from ${esc(outlet)}` : `Pick-up at ${esc(outlet)}`}</span></p><p>${icons.clock}<span>${esc(o.slot)}</span></p></div>
          <ol class="steps" data-stage="${stage}" style="--stage:${stage}">
            ${names.map((n, i) => `<li class="${i < stage ? 'done' : i === stage ? 'now' : ''}"><i>${icons.check}</i><span>${n}</span></li>`).join('')}
          </ol>
          <p class="sr-only" aria-live="polite" data-live>${names[stage]}</p>
          <section class="ck"><h3>Your order</h3>
            <ul class="mini">${o.lines.map((l) => `<li><span>${l.q} × ${esc(l.name)}${l.detail ? `<small>${esc(l.detail)}</small>` : ''}</span><b>${money(l.total)}</b></li>`).join('')}</ul>
            <dl class="sum"><div><dt>Subtotal</dt><dd>${money(o.subtotal)}</dd></div>${o.mode === 'delivery' ? `<div><dt>Delivery fee</dt><dd>${money(o.fee)}</dd></div>` : ''}<div class="sum-total"><dt>Total</dt><dd>${money(o.total)}</dd></div></dl>
            <p class="muted small">Payment method: ${esc(o.payment)}</p>
          </section>
        </div>
        <footer class="dr-foot"><button type="button" class="btn btn-primary wide" data-act="menu">Back to menu</button></footer>
      </div>`);
    trackTimer = setInterval(() => {
      const s = store.trackingStage(o);
      if (s === lastStage) return;
      lastStage = s;
      const ol = dialog.querySelector('.steps');
      if (!ol) return;
      ol.dataset.stage = s;
      ol.style.setProperty('--stage', s);
      [...ol.children].forEach((li, i) => (li.className = i < s ? 'done' : i === s ? 'now' : ''));
      const live = dialog.querySelector('[data-live]');
      if (live) live.textContent = names[s];
      if (s >= 3) clearInterval(trackTimer);
    }, 500);
  }

  // ---------- outlets / story / generic panel ----------
  function openOutlets(from = null) {
    returnTo = from;
    const keep = !!from && dialog.open;
    open('outlets', `
      <div class="${keep ? 'drawer' : 'panel'}">
        <header class="dr-head">${from ? `<button type="button" class="back" data-act="${from}">${icons.left}<span>Back</span></button>` : ''}<h2 id="dlg-title" tabindex="-1">Choose an outlet</h2><p class="muted">Prices and menu are the same at every outlet.</p></header>
        <div class="dlg-scroll dr-body outlets">
          ${store.outlets.map((o, i) => `<button type="button" class="outlet ${i === store.state.outlet ? 'is-on' : ''}" data-act="pick-outlet" data-i="${i}" aria-pressed="${i === store.state.outlet}">${icons.pin}<span><b>${esc(o.name)}</b><small>${esc(o.area)}</small></span>${i === store.state.outlet ? icons.check : ''}</button>`).join('')}
        </div>
      </div>`, { keepShell: keep });
  }

  function openStory() {
    open('story', `<div class="panel story"><h2 id="dlg-title" tabindex="-1">Our story</h2>${storyHTML}<button type="button" class="btn btn-primary" data-act="menu">Explore the menu</button></div>`);
  }

  function openPanel(title, html) {
    open('nav', `<div class="panel"><h2 id="dlg-title" tabindex="-1">${esc(title)}</h2>${html}</div>`);
  }

  // ---------- toast ----------
  let toastTimer = 0;
  function toast(msg, action) {
    clearTimeout(toastTimer);
    toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="link">${esc(action.label)}</button>` : ''}`;
    if (action) toastEl.querySelector('button').onclick = () => { hideToast(); action.run(); };
    toastEl.classList.add('is-on');
    toastTimer = setTimeout(hideToast, 3600);
  }
  const hideToast = () => toastEl.classList.remove('is-on');

  // ---------- actions ----------
  function handle(el) {
    const a = el.dataset.act;
    const uid = el.dataset.uid;
    const d = Number(el.dataset.d);
    switch (a) {
      case 'close': return close();
      case 'menu': close(); return onMenu();
      case 'cart': return openCart({ keepShell: true });
      case 'checkout': return openCheckout();
      case 'outlets': return openOutlets(el.dataset.from || null);
      case 'pick-outlet':
        store.setOutlet(Number(el.dataset.i));
        if (returnTo === 'checkout') return openCheckout();
        if (returnTo === 'cart') return openCart({ keepShell: true });
        close();
        return toast(`${store.outlets[store.state.outlet].name} selected`);
      case 'mode': store.setMode(el.dataset.mode); return view === 'cart' ? openCart() : undefined;
      case 'ck-mode': store.setMode(el.dataset.mode); ck.slot = 0; return openCheckout();
      case 'qty': {
        const l = store.state.items.find((i) => i.uid === uid);
        if (l) store.setQty(uid, l.q + d);
        return view === 'cart' ? openCart() : undefined;
      }
      case 'remove': store.remove(uid); return view === 'cart' ? openCart() : undefined;
      case 'edit': { const l = store.state.items.find((i) => i.uid === uid); return l && customise(l.config.id, { lineUid: uid }); }
      case 'addon': store.add(store.defaultConfig(el.dataset.id), 1); bumpCart(); return openCart();
      case 'extra':
        if (!cz) return;
        cz.config[el.dataset.k] = Math.max(0, Math.min(MAX_EXTRA, cz.config[el.dataset.k] + d));
        renderToppings(true);
        updateCz();
        return dialog.querySelector(`.extra [data-k="${el.dataset.k}"][data-d="${d}"]:not([disabled])`)?.focus();
      case 'cz-qty':
        if (!cz) return;
        cz.q = Math.max(1, Math.min(MAX_QTY, cz.q + d));
        updateCz();
        return dialog.querySelector(`.cz-bar [data-d="${d}"]:not([disabled])`)?.focus();
      case 'place': return place(el);
      default: return undefined;
    }
  }

  function bind(root) {
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (el && root.contains(el) && !el.disabled) handle(el);
    });
  }
  bind(dialog);

  dialog.addEventListener('change', (e) => {
    const t = e.target;
    if (view === 'customise' && cz && t.name) {
      cz.config[t.name] = t.value;
      updateCz();
    } else if (view === 'checkout') {
      if (t.name === 'slot') ck.slot = Number(t.value);
      if (t.name === 'payment') ck.payment = Number(t.value);
      if (t.dataset.field === 'area') store.setArea(Number(t.value));
    }
  });
  dialog.addEventListener('submit', (e) => { e.preventDefault(); czSubmit(); });

  return { customise, openCart, openCheckout, openTracking, openOutlets, openStory, openPanel, close, toast, flyToCart, bumpCart, linesHTML, summaryHTML, bind, get view() { return view; } };
}
