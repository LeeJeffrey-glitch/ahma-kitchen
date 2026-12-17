// Ordering core shared by both storefronts.
// Pure state + pricing logic. No DOM access, so it can be unit-tested in Node.
// All money is integer cents (SGD). Never use floats for arithmetic.

export const EXTRA_PRICE = 100; // S$1.00 per extra fishball / meatball
export const MAX_EXTRA = 3;
export const MAX_QTY = 20;
export const CHILLI = ['None', 'Mild', 'Hot'];
export const STAGE_MS = 6000; // simulated tracking: time per stage
const SCHEMA = 1;

export function formatMoney(cents) {
  if (!Number.isInteger(cents)) throw new TypeError('money must be integer cents');
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}S$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

const clampInt = (n, lo, hi) => (Number.isInteger(n) ? Math.min(hi, Math.max(lo, n)) : lo);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function createOrderStore({ storageKey, menu, outlets, defaultMode = 'pickup', deliveryFee = 250, storage = globalThis.localStorage }) {
  const byId = new Map(menu.map((m) => [m.id, m]));
  const listeners = new Set();
  let state = load();

  function blank() {
    return { v: SCHEMA, items: [], mode: defaultMode, outlet: 0, area: 0, order: null };
  }

  // ---- configuration (one customised bowl) ----
  function defaultConfig(id) {
    const m = byId.get(id);
    if (!m) throw new Error(`unknown dish ${id}`);
    return {
      id,
      noodle: m.noodles?.[0] ?? null,
      style: m.styles?.[0] ?? null,
      chilli: m.chilli === false ? null : 'Mild',
      fishball: 0,
      meatball: 0,
    };
  }

  /** Validate anything (e.g. from storage) into a safe config, or null. */
  function normaliseConfig(c) {
    if (!c || typeof c !== 'object') return null;
    const m = byId.get(c.id);
    if (!m) return null;
    const d = defaultConfig(c.id);
    if (m.noodles?.includes(c.noodle)) d.noodle = c.noodle;
    if (m.styles?.includes(c.style)) d.style = c.style;
    if (m.chilli !== false && CHILLI.includes(c.chilli)) d.chilli = c.chilli;
    if (m.extras) {
      d.fishball = clampInt(c.fishball, 0, MAX_EXTRA);
      d.meatball = clampInt(c.meatball, 0, MAX_EXTRA);
    }
    return d;
  }

  const configKey = (c) => [c.id, c.noodle, c.style, c.chilli, c.fishball, c.meatball].join('|');
  const unitPrice = (c) => byId.get(c.id).price + EXTRA_PRICE * (c.fishball + c.meatball);

  function describe(c) {
    const m = byId.get(c.id);
    const parts = [];
    if (m.noodles?.length) parts.push(c.noodle);
    if (m.styles?.length) parts.push(c.style);
    if (c.chilli) parts.push(c.chilli === 'None' ? 'No chilli' : `${c.chilli} chilli`);
    if (c.fishball) parts.push(`+${c.fishball} fishball${c.fishball > 1 ? 's' : ''}`);
    if (c.meatball) parts.push(`+${c.meatball} meatball${c.meatball > 1 ? 's' : ''}`);
    return parts.join(' · ');
  }

  // ---- persistence ----
  function load() {
    try {
      const raw = JSON.parse(storage?.getItem(storageKey) || 'null');
      if (!raw || raw.v !== SCHEMA) return blank();
      const s = blank();
      s.mode = raw.mode === 'delivery' ? 'delivery' : 'pickup';
      s.outlet = clampInt(raw.outlet, 0, outlets.length - 1);
      s.area = clampInt(raw.area, 0, 99);
      for (const it of Array.isArray(raw.items) ? raw.items : []) {
        const config = normaliseConfig(it?.config);
        const q = clampInt(it?.q, 1, MAX_QTY);
        if (config) s.items.push({ uid: typeof it.uid === 'string' ? it.uid.slice(0, 32) : uid(), config, q });
      }
      if (raw.order && typeof raw.order.no === 'string' && Number.isFinite(raw.order.placedAt)) s.order = raw.order;
      return s;
    } catch {
      return blank();
    }
  }

  function save() {
    try { storage?.setItem(storageKey, JSON.stringify(state)); } catch { /* private mode / quota: keep in memory */ }
    listeners.forEach((fn) => fn(state));
  }

  // keep several tabs of the same storefront in step
  globalThis.addEventListener?.('storage', (e) => {
    if (e.key === storageKey) { state = load(); listeners.forEach((fn) => fn(state)); }
  });

  // ---- cart operations ----
  function add(config, q = 1) {
    const c = normaliseConfig(config);
    if (!c) return null;
    q = clampInt(q, 1, MAX_QTY);
    const key = configKey(c);
    const same = state.items.find((i) => configKey(i.config) === key);
    if (same) same.q = Math.min(MAX_QTY, same.q + q);
    else state.items.push({ uid: uid(), config: c, q });
    save();
    return same ?? state.items[state.items.length - 1];
  }

  /** Replace an existing line (edit). Merges into an identical line if one exists. */
  function replace(lineUid, config, q) {
    const idx = state.items.findIndex((i) => i.uid === lineUid);
    if (idx < 0) return add(config, q);
    const c = normaliseConfig(config);
    if (!c) return null;
    q = clampInt(q, 1, MAX_QTY);
    const key = configKey(c);
    const other = state.items.find((i, j) => j !== idx && configKey(i.config) === key);
    if (other) {
      other.q = Math.min(MAX_QTY, other.q + q);
      state.items.splice(idx, 1);
      save();
      return other;
    }
    state.items[idx] = { uid: lineUid, config: c, q };
    save();
    return state.items[idx];
  }

  function setQty(lineUid, q) {
    const idx = state.items.findIndex((i) => i.uid === lineUid);
    if (idx < 0) return;
    if (!Number.isInteger(q) || q <= 0) state.items.splice(idx, 1);
    else state.items[idx].q = Math.min(MAX_QTY, q);
    save();
  }

  const remove = (lineUid) => setQty(lineUid, 0);
  const setMode = (mode) => { state.mode = mode === 'delivery' ? 'delivery' : 'pickup'; save(); };
  const setOutlet = (i) => { state.outlet = clampInt(i, 0, outlets.length - 1); save(); };
  const setArea = (i) => { state.area = clampInt(i, 0, 99); save(); };

  function totals() {
    const count = state.items.reduce((n, i) => n + i.q, 0);
    const subtotal = state.items.reduce((t, i) => t + unitPrice(i.config) * i.q, 0);
    const fee = state.mode === 'delivery' && count ? deliveryFee : 0;
    return { count, subtotal, fee, total: subtotal + fee };
  }

  /**
   * Simulated order placement. Nothing leaves the browser.
   * Idempotent per cart: an empty cart cannot be placed twice.
   */
  function placeOrder({ slot, payment, areaName } = {}) {
    if (!state.items.length) return null;
    const t = totals();
    const order = {
      no: `AM${String(Math.floor(1000 + Math.random() * 9000))}`,
      placedAt: Date.now(),
      mode: state.mode,
      outlet: state.outlet,
      areaName: state.mode === 'delivery' ? String(areaName || '') : '',
      slot: String(slot || 'As soon as possible'),
      payment: String(payment || ''),
      lines: state.items.map((i) => ({ id: i.config.id, name: byId.get(i.config.id).name, q: i.q, detail: describe(i.config), total: unitPrice(i.config) * i.q })),
      ...t,
    };
    state.items = [];
    state.order = order;
    save();
    return order;
  }

  function trackingStage(order = state.order, now = Date.now()) {
    if (!order) return -1;
    return Math.min(3, Math.max(0, Math.floor((now - order.placedAt) / STAGE_MS)));
  }

  function reset() { state = blank(); save(); }

  return {
    get state() { return state; },
    menu, byId, outlets,
    defaultConfig, normaliseConfig, unitPrice, describe, configKey,
    add, replace, setQty, remove, setMode, setOutlet, setArea, totals, placeOrder, trackingStage, reset,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
