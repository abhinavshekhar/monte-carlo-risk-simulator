const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./helpers');

// Mimics the one canvas behaviour that matters here: assigning `height`
// also rewrites the `height` attribute.
function fakeCanvas(width, height) {
  const attrs = { width: String(width), height: String(height) };
  return {
    dataset: {}, style: {},
    get width() { return Number(attrs.width); }, set width(v) { attrs.width = String(Math.trunc(v)); },
    get height() { return Number(attrs.height); }, set height(v) { attrs.height = String(Math.trunc(v)); },
    getAttribute: name => attrs[name],
    getBoundingClientRect: () => ({ width }),
    getContext: () => ({ setTransform() {} })
  };
}

test('repeated redraws keep the same canvas height on a 2x screen', () => {
  const window = loadScripts('charts.js');
  window.devicePixelRatio = 2;
  const canvas = fakeCanvas(900, 400);
  for (let i = 0; i < 3; i++) assert.equal(window.MCCharts.setupCanvas(canvas).h, 400);
  assert.equal(canvas.height, 800);
  assert.equal(canvas.style.height, '400px');
});

test('formatMoney puts the minus sign before the symbol', () => {
  const { formatMoney } = loadScripts('charts.js').MCCharts;
  assert.equal(formatMoney(-5000, 'USD'), '-$5K');
  assert.equal(formatMoney(-500000, 'INR'), '-₹5.0L');
  assert.equal(formatMoney(-0.2, 'USD'), '$0');
  assert.equal(formatMoney(1250000, 'USD'), '$1.25M');
});
