// Exchange rates: live daily reference rates from Frankfurter, with offline fallbacks
window.MCCurrency = (() => {
  const RATES_URL = 'https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR,EUR,GBP';
  const STORAGE_KEY = 'mc-fx-rates';
  const MAX_AGE_MS = 12 * 60 * 60 * 1000;
  const TIMEOUT_MS = 8000;
  const QUOTES = ['INR', 'EUR', 'GBP'];

  // Units of each currency per 1 USD, used only when no live or saved rates are available.
  const BUILT_IN = { date: '2026-12-26', rates: { USD: 1, INR: 92.79, EUR: 0.93537, GBP: 0.7822 } };

  let current = { ...BUILT_IN, source: 'built-in' };

  const isValid = rates => Boolean(rates) && QUOTES.every(q => Number.isFinite(rates[q]) && rates[q] > 0);

  function parseResponse(body) {
    if (!Array.isArray(body)) throw new Error('Unexpected exchange-rate response');
    const rates = { USD: 1 };
    body.forEach(row => { if (QUOTES.includes(row.quote)) rates[row.quote] = row.rate; });
    if (!isValid(rates)) throw new Error('Incomplete exchange-rate response');
    return { date: String(body[0].date), rates };
  }

  function readSaved(storage) {
    try {
      const saved = JSON.parse(storage.getItem(STORAGE_KEY));
      return saved && isValid(saved.rates) ? saved : null;
    } catch {
      return null; // storage blocked or corrupted
    }
  }

  function save(storage, entry) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(entry));
    } catch {
      // Storage is optional: rates are simply fetched again next time.
    }
  }

  async function fetchRates(fetchFn) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller && setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetchFn(RATES_URL, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) throw new Error(`Exchange-rate request failed (${res.status})`);
      return parseResponse(await res.json());
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function loadRates({ fetchFn, storage, now = Date.now() }) {
    const saved = readSaved(storage);
    if (saved && now - saved.fetchedAt >= 0 && now - saved.fetchedAt < MAX_AGE_MS) {
      current = { date: saved.date, rates: saved.rates, source: 'live' };
      return info();
    }
    try {
      const live = await fetchRates(fetchFn);
      current = { ...live, source: 'live' };
      save(storage, { ...live, fetchedAt: now });
    } catch {
      current = saved
        ? { date: saved.date, rates: saved.rates, source: 'saved' }
        : { ...BUILT_IN, source: 'built-in' };
    }
    return info();
  }

  function info() {
    return { date: current.date, source: current.source };
  }

  function convert(amount, from, to) {
    if (from === to) return amount;
    return (amount / current.rates[from]) * current.rates[to];
  }

  return { loadRates, convert, info };
})();
