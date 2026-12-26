const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./helpers');

const NOW = Date.parse('2026-12-26T06:00:00Z');
const LIVE = [
  { date: '2026-12-25', base: 'USD', quote: 'EUR', rate: 0.5 },
  { date: '2026-12-25', base: 'USD', quote: 'GBP', rate: 0.25 },
  { date: '2026-12-25', base: 'USD', quote: 'INR', rate: 100 }
];
const memoryStorage = () => {
  const data = new Map();
  return { getItem: k => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
};
const respond = body => async () => ({ ok: true, json: async () => body });
const offline = async () => { throw new Error('offline'); };
const fresh = () => loadScripts('currency.js').MCCurrency;

test('converts between two non-USD currencies through live rates', async () => {
  const fx = fresh();
  await fx.loadRates({ fetchFn: respond(LIVE), storage: memoryStorage(), now: NOW });
  assert.equal(fx.convert(100, 'USD', 'INR'), 10000);
  assert.equal(fx.convert(100, 'EUR', 'GBP'), 50);
});

test('returns the amount unchanged for the same currency', () => {
  assert.equal(fresh().convert(1234.56, 'INR', 'INR'), 1234.56);
});

test('live rates report their source and date', async () => {
  const info = await fresh().loadRates({ fetchFn: respond(LIVE), storage: memoryStorage(), now: NOW });
  assert.equal(info.source, 'live');
  assert.equal(info.date, '2026-12-25');
});

test('uses built-in rates when offline with nothing saved', async () => {
  const fx = fresh();
  const info = await fx.loadRates({ fetchFn: offline, storage: memoryStorage(), now: NOW });
  assert.equal(info.source, 'built-in');
  assert.ok(fx.convert(1, 'USD', 'INR') > 1);
});

test('reuses saved rates for 12 hours without another request', async () => {
  const storage = memoryStorage();
  await fresh().loadRates({ fetchFn: respond(LIVE), storage, now: NOW });
  const fx = fresh();
  const info = await fx.loadRates({ fetchFn: offline, storage, now: NOW + 3600e3 });
  assert.equal(info.source, 'live');
  assert.equal(fx.convert(1, 'USD', 'INR'), 100);
});

test('falls back to old saved rates when a refresh fails', async () => {
  const storage = memoryStorage();
  await fresh().loadRates({ fetchFn: respond(LIVE), storage, now: NOW });
  const fx = fresh();
  const info = await fx.loadRates({ fetchFn: offline, storage, now: NOW + 48 * 3600e3 });
  assert.equal(info.source, 'saved');
  assert.equal(fx.convert(1, 'USD', 'INR'), 100);
});

test('rejects a response with a missing or invalid rate', async () => {
  const bad = LIVE.map(r => (r.quote === 'INR' ? { ...r, rate: 0 } : r));
  for (const body of [bad, LIVE.slice(0, 2), { error: 'nope' }]) {
    const info = await fresh().loadRates({ fetchFn: respond(body), storage: memoryStorage(), now: NOW });
    assert.equal(info.source, 'built-in');
  }
});

test('works when browser storage is blocked', async () => {
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const info = await fresh().loadRates({ fetchFn: respond(LIVE), storage: blocked, now: NOW });
  assert.equal(info.source, 'live');
});
