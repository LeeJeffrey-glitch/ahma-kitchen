// Unit tests for the shared ordering core (pricing, cart rules, persistence).
// Run: node --test tests/unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderStore, formatMoney, EXTRA_PRICE, MAX_EXTRA, MAX_QTY, STAGE_MS } from '../../public/shared/js/order-core.js';

const menu = [
  { id: 'a', name: 'Noodle A', price: 480, noodles: ['Mee Pok', 'Mee Kia'], styles: ['Dry', 'Soup'], extras: true },
  { id: 'b', name: 'Fixed B', price: 620, noodles: ['Mee Sua'], styles: ['Dry'], extras: true },
  { id: 't', name: 'Tea', price: 200, customisable: false, chilli: false },
];
const outlets = [{ name: 'One' }, { name: 'Two' }];

function memStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), dump: () => Object.fromEntries(m) };
}
const make = (storage = memStorage(), opts = {}) => createOrderStore({ storageKey: 'k', menu, outlets, storage, ...opts });

test('formatMoney uses integer cents and rejects floats', () => {
  assert.equal(formatMoney(0), 'S$0.00');
  assert.equal(formatMoney(480), 'S$4.80');
  assert.equal(formatMoney(1005), 'S$10.05');
  assert.equal(formatMoney(-250), '-S$2.50');
  assert.throws(() => formatMoney(4.8));
});

test('unit price adds S$1 per extra fishball / meatball', () => {
  const s = make();
  const c = { ...s.defaultConfig('a'), fishball: 2, meatball: 1 };
  assert.equal(s.unitPrice(c), 480 + 3 * EXTRA_PRICE);
});

test('identical configurations merge, different configurations stay separate', () => {
  const s = make();
  s.add({ ...s.defaultConfig('a'), chilli: 'Hot' }, 1);
  s.add({ ...s.defaultConfig('a'), chilli: 'Hot' }, 2);
  s.add({ ...s.defaultConfig('a'), chilli: 'None' }, 1);
  assert.equal(s.state.items.length, 2);
  assert.equal(s.state.items[0].q, 3);
  assert.equal(s.totals().subtotal, 480 * 4);
});

test('editing a line into an existing configuration merges the two lines', () => {
  const s = make();
  const hot = s.add({ ...s.defaultConfig('a'), chilli: 'Hot' }, 1);
  const mild = s.add({ ...s.defaultConfig('a'), chilli: 'Mild' }, 2);
  s.replace(mild.uid, { ...mild.config, chilli: 'Hot' }, 2);
  assert.equal(s.state.items.length, 1);
  assert.equal(s.state.items[0].uid, hot.uid);
  assert.equal(s.state.items[0].q, 3);
});

test('editing keeps the line identity when no merge is needed', () => {
  const s = make();
  const l = s.add(s.defaultConfig('a'), 1);
  s.replace(l.uid, { ...l.config, noodle: 'Mee Kia', fishball: 1 }, 2);
  assert.equal(s.state.items.length, 1);
  assert.equal(s.state.items[0].uid, l.uid);
  assert.equal(s.totals().subtotal, (480 + 100) * 2);
});

test('invalid options and quantities are clamped or rejected', () => {
  const s = make();
  s.add({ id: 'b', noodle: 'Kway Teow', style: 'Soup', chilli: 'Volcano', fishball: 9, meatball: -3 }, 999);
  const [l] = s.state.items;
  assert.equal(l.config.noodle, 'Mee Sua');   // fixed noodle cannot be changed
  assert.equal(l.config.style, 'Dry');
  assert.equal(l.config.chilli, 'Mild');
  assert.equal(l.config.fishball, MAX_EXTRA);
  assert.equal(l.config.meatball, 0);
  assert.equal(l.q, MAX_QTY);
  assert.equal(s.add({ id: 'nope' }), null);
  assert.equal(s.add({ id: 'a', fishball: 1.5 }).config.fishball, 0); // non-integer → 0
});

test('quantity 0 removes the line; remove works', () => {
  const s = make();
  const a = s.add(s.defaultConfig('a'), 2);
  const t = s.add(s.defaultConfig('t'), 1);
  s.setQty(a.uid, 0);
  assert.deepEqual(s.state.items.map((i) => i.config.id), ['t']);
  s.remove(t.uid);
  assert.equal(s.state.items.length, 0);
});

test('delivery fee applies only to delivery with items', () => {
  const s = make(memStorage(), { deliveryFee: 250 });
  assert.equal(s.totals().fee, 0);
  s.add(s.defaultConfig('t'), 1);
  s.setMode('pickup');
  assert.deepEqual(s.totals(), { count: 1, subtotal: 200, fee: 0, total: 200 });
  s.setMode('delivery');
  assert.deepEqual(s.totals(), { count: 1, subtotal: 200, fee: 250, total: 450 });
});

test('state persists and corrupted storage is sanitised', () => {
  const st = memStorage();
  const s1 = make(st);
  s1.setMode('delivery');
  s1.setOutlet(1);
  s1.add({ ...s1.defaultConfig('a'), meatball: 2 }, 2);
  const s2 = make(st);
  assert.equal(s2.state.mode, 'delivery');
  assert.equal(s2.state.outlet, 1);
  assert.equal(s2.totals().subtotal, (480 + 200) * 2);

  const bad = memStorage({ k: JSON.stringify({ v: 1, mode: 'x', outlet: 99, items: [{ config: { id: 'zzz' }, q: 1 }, { config: { id: 't' }, q: 'lots' }, null] }) });
  const s3 = make(bad);
  assert.equal(s3.state.mode, 'pickup');
  assert.equal(s3.state.outlet, 1);
  assert.equal(s3.state.items.length, 1);
  assert.equal(s3.state.items[0].q, 1);
  assert.equal(make(memStorage({ k: '{not json' })).state.items.length, 0);
});

test('separate storage keys keep storefronts independent', () => {
  const st = memStorage();
  const one = createOrderStore({ storageKey: 'one', menu, outlets, storage: st });
  const two = createOrderStore({ storageKey: 'two', menu, outlets, storage: st });
  one.add(one.defaultConfig('t'), 3);
  assert.equal(createOrderStore({ storageKey: 'two', menu, outlets, storage: st }).totals().count, 0);
  assert.equal(two.totals().count, 0);
});

test('placing an order snapshots totals, clears the cart and cannot be repeated', () => {
  const s = make(memStorage(), { deliveryFee: 250 });
  s.setMode('delivery');
  s.add({ ...s.defaultConfig('a'), fishball: 1 }, 2);
  const o = s.placeOrder({ slot: 'ASAP', payment: 'PayNow', areaName: 'Orchard' });
  assert.match(o.no, /^AM\d{4}$/);
  assert.equal(o.subtotal, 1160);
  assert.equal(o.fee, 250);
  assert.equal(o.total, 1410);
  assert.equal(o.lines[0].total, 1160);
  assert.equal(s.state.items.length, 0);
  assert.equal(s.placeOrder(), null); // double submit does nothing
});

test('simulated tracking advances by stage and stops at the last stage', () => {
  const s = make();
  const o = { placedAt: 1000 };
  assert.equal(s.trackingStage(o, 1000), 0);
  assert.equal(s.trackingStage(o, 1000 + STAGE_MS), 1);
  assert.equal(s.trackingStage(o, 1000 + STAGE_MS * 10), 3);
  assert.equal(s.trackingStage(null), -1);
});
