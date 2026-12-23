// High-DPI Interactive Canvas Charts
window.MCCharts = (() => {
  const CURRENCY_SYMBOLS = { USD: '$', INR: '₹', EUR: '€', GBP: '£' };

  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(160, Math.floor(canvas.getAttribute('height')));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function getColors() {
    const s = getComputedStyle(document.documentElement);
    return {
      ink: s.getPropertyValue('--ink').trim(),
      muted: s.getPropertyValue('--muted').trim(),
      bg: s.getPropertyValue('--bg').trim(),
      paper: s.getPropertyValue('--paper').trim(),
      accent: s.getPropertyValue('--accent').trim(),
      blue: s.getPropertyValue('--blue').trim(),
      green: s.getPropertyValue('--green').trim(),
      grid: s.getPropertyValue('--grid').trim()
    };
  }

  function formatMoney(v, currency) {
    const sym = CURRENCY_SYMBOLS[currency] || '$';
    const abs = Math.abs(v);
    if (currency === 'INR') {
      if (abs >= 1e7) return `${sym}${(v / 1e7).toFixed(2)}Cr`;
      if (abs >= 1e5) return `${sym}${(v / 1e5).toFixed(1)}L`;
    } else {
      if (abs >= 1e6) return `${sym}${(v / 1e6).toFixed(2)}M`;
      if (abs >= 1e3) return `${sym}${(v / 1e3).toFixed(0)}K`;
    }
    return `${sym}${Math.round(v).toLocaleString()}`;
  }

  function drawFanChart(canvas, sim, state) {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getColors();
    const pad = { top: 28, right: 64, bottom: 32, left: 68 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const maxYear = sim.totalYears;
    const visibleYear = Math.min(maxYear, state.playYear);
    let maxVal = Math.max(sim.p90[maxYear], state.targetGoal * 1.15, state.initialCapital * 1.5);
    if (state.showSamplePaths) {
      sim.samplePaths.forEach(path => {
        path.forEach(val => { if (val > maxVal) maxVal = val; });
      });
    }
    maxVal = Math.max(10000, maxVal * 1.05);

    const xOf = y => pad.left + (y / maxYear) * plotW;
    const yOf = val => {
      if (state.logScale) {
        const minL = Math.log10(1000);
        const maxL = Math.log10(Math.max(10000, maxVal));
        const lv = Math.log10(Math.max(1000, val));
        return pad.top + plotH - ((lv - minL) / (maxL - minL)) * plotH;
      }
      return pad.top + plotH - (Math.max(0, val) / maxVal) * plotH;
    };

    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = c.muted;
    for (let i = 0; i <= 5; i++) {
      const val = state.logScale
        ? Math.pow(10, 3 + ((Math.log10(maxVal) - 3) * i) / 5)
        : (maxVal * i) / 5;
      const py = yOf(val);
      ctx.beginPath();
      ctx.moveTo(pad.left, py);
      ctx.lineTo(w - pad.right, py);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(formatMoney(val, state.currency), pad.left - 8, py + 3);
    }

    const step = Math.max(1, Math.round(maxYear / 6));
    ctx.textAlign = 'center';
    for (let y = 0; y <= maxYear; y += step) {
      const px = xOf(y);
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, h - pad.bottom);
      ctx.stroke();
      ctx.fillText(`Y${y}`, px, h - pad.bottom + 16);
    }

    function fillBand(upper, lower, fillStyle) {
      ctx.beginPath();
      for (let y = 0; y <= visibleYear; y++) {
        if (y === 0) ctx.moveTo(xOf(y), yOf(upper[y]));
        else ctx.lineTo(xOf(y), yOf(upper[y]));
      }
      for (let y = visibleYear; y >= 0; y--) {
        ctx.lineTo(xOf(y), yOf(lower[y]));
      }
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }

    fillBand(sim.p90, sim.p10, 'rgba(29, 78, 216, 0.12)');
    fillBand(sim.p75, sim.p25, 'rgba(29, 78, 216, 0.20)');

    if (state.showSamplePaths) {
      sim.samplePaths.forEach((path, idx) => {
        const isSelected = state.selectedPathIdx === idx;
        ctx.beginPath();
        for (let y = 0; y <= visibleYear; y++) {
          if (y === 0) ctx.moveTo(xOf(y), yOf(path[y]));
          else ctx.lineTo(xOf(y), yOf(path[y]));
        }
        ctx.strokeStyle = isSelected ? c.accent : 'rgba(120,120,120,0.22)';
        ctx.lineWidth = isSelected ? 2.5 : 1;
        ctx.stroke();
      });
    }

    ctx.beginPath();
    for (let y = 0; y <= visibleYear; y++) {
      if (y === 0) ctx.moveTo(xOf(y), yOf(sim.p50[y]));
      else ctx.lineTo(xOf(y), yOf(sim.p50[y]));
    }
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const gy = Math.max(pad.top, Math.min(h - pad.bottom, yOf(state.targetGoal)));
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = c.blue;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, gy);
    ctx.lineTo(w - pad.right, gy);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = c.blue;
    ctx.fillRect(w - pad.right, gy - 9, 60, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL ↕', w - pad.right + 30, gy + 3);

    if (state.shockEnabled) {
      const clampedShockYear = Math.max(0, Math.min(maxYear, state.shockYear));
      const sx = xOf(clampedShockYear);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, pad.top);
      ctx.lineTo(sx, h - pad.bottom);
      ctx.stroke();
      ctx.restore();

      const badgeW = 68;
      const badgeX = Math.max(pad.left, Math.min(w - pad.right - badgeW, sx - badgeW / 2));
      ctx.fillStyle = c.accent;
      ctx.fillRect(badgeX, 4, badgeW, 19);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(`⚡ Y${clampedShockYear} ⇄`, badgeX + badgeW / 2, 17);
    }

    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    if (state.hoverYear !== null && state.hoverYear <= visibleYear) {
      const hx = xOf(state.hoverYear);
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, h - pad.bottom);
      ctx.stroke();
    }

    return { pad, plotW, plotH, maxYear, maxVal, xOf, yOf };
  }

  function drawHistogram(canvas, sim, currency) {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getColors();
    const pad = { top: 20, right: 16, bottom: 32, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    ctx.clearRect(0, 0, w, h);

    const data = sim.terminal;
    const maxV = Math.max(sim.p90[sim.totalYears], 1000) * 1.25;
    const bins = 28;
    const counts = new Array(bins).fill(0);
    let depleted = 0;

    data.forEach(v => {
      if (v <= 0) { depleted++; return; }
      const idx = Math.min(bins - 1, Math.floor((v / maxV) * bins));
      counts[idx]++;
    });

    const maxCount = Math.max(depleted, ...counts, 1);
    const barW = plotW / bins;

    counts.forEach((cnt, i) => {
      const bh = (cnt / maxCount) * plotH;
      ctx.fillStyle = i === 0 && depleted > 0 ? c.accent : c.blue;
      ctx.fillRect(pad.left + i * barW + 1, pad.top + plotH - bh, barW - 2, bh);
    });

    if (depleted > 0) {
      const bh = (depleted / maxCount) * plotH;
      ctx.fillStyle = c.accent;
      ctx.fillRect(pad.left, pad.top + plotH - bh, Math.max(6, barW - 2), bh);
    }

    const mx = pad.left + Math.min(1, sim.medianWealth / maxV) * plotW;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, pad.top);
    ctx.lineTo(mx, h - pad.bottom);
    ctx.stroke();

    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    const sym = CURRENCY_SYMBOLS[currency] || '$';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = c.muted;
    ctx.textAlign = 'center';
    ctx.fillText(`${sym}0`, pad.left, h - 12);
    ctx.fillText(formatMoney(maxV * 0.5, currency), pad.left + plotW * 0.5, h - 12);
    ctx.fillText(formatMoney(maxV, currency), pad.left + plotW, h - 12);
    ctx.textAlign = 'right';
    ctx.fillText(String(maxCount), pad.left - 6, pad.top + 8);
  }

  function drawDepletion(canvas, sim) {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getColors();
    const pad = { top: 20, right: 16, bottom: 32, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    ctx.clearRect(0, 0, w, h);

    const curve = sim.depletionCurve;
    const maxY = Math.max(10, ...curve) * 1.15;
    const xOf = i => pad.left + (i / Math.max(1, curve.length - 1)) * plotW;
    const yOf = v => pad.top + plotH - (v / maxY) * plotH;

    ctx.beginPath();
    ctx.moveTo(xOf(0), pad.top + plotH);
    curve.forEach((v, i) => ctx.lineTo(xOf(i), yOf(v)));
    ctx.lineTo(xOf(curve.length - 1), pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(185, 43, 39, 0.18)';
    ctx.fill();

    ctx.beginPath();
    curve.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = c.muted;
    ctx.textAlign = 'right';
    ctx.fillText(`${maxY.toFixed(0)}%`, pad.left - 6, pad.top + 8);
    ctx.fillText('0%', pad.left - 6, pad.top + plotH);
    ctx.textAlign = 'center';
    ctx.fillText('Y0', pad.left, h - 12);
    ctx.fillText(`Y${curve.length - 1}`, w - pad.right, h - 12);
  }

  return { formatMoney, drawFanChart, drawHistogram, drawDepletion };
})();
