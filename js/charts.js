// High-DPI Interactive Canvas Charts
window.MCCharts = (() => {
  const CURRENCY_SYMBOLS = { USD: '$', INR: '₹', EUR: '€', GBP: '£' };

  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    // Assigning canvas.height rewrites the height attribute, so keep the original value separately.
    if (!canvas.dataset.baseHeight) canvas.dataset.baseHeight = canvas.getAttribute('height');
    const w = Math.max(200, Math.floor(canvas.getBoundingClientRect().width));
    const h = Number(canvas.dataset.baseHeight);
    const pixelW = Math.round(w * dpr);
    const pixelH = Math.round(h * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }
    canvas.style.height = `${h}px`;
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
    const abs = Math.abs(v);
    const prefix = `${v < 0 && Math.round(abs) > 0 ? '-' : ''}${CURRENCY_SYMBOLS[currency] || '$'}`;
    if (currency === 'INR') {
      if (abs >= 1e7) return `${prefix}${(abs / 1e7).toFixed(2)}Cr`;
      if (abs >= 1e5) return `${prefix}${(abs / 1e5).toFixed(1)}L`;
    } else {
      if (abs >= 1e6) return `${prefix}${(abs / 1e6).toFixed(2)}M`;
      if (abs >= 1e3) return `${prefix}${(abs / 1e3).toFixed(0)}K`;
    }
    return `${prefix}${Math.round(abs).toLocaleString()}`;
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
    const minVal = state.currency === 'INR' ? 100000 : 1000; // bottom of the log scale
    maxVal = Math.max(minVal * 10, maxVal * 1.05);
    if (state.lockedMaxVal) maxVal = state.lockedMaxVal; // hold the axis still during a goal drag

    const xOf = y => pad.left + (y / maxYear) * plotW;
    const yOf = val => {
      if (state.logScale) {
        const minL = Math.log10(minVal);
        const maxL = Math.log10(maxVal);
        const lv = Math.log10(Math.max(minVal, val));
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
        ? minVal * Math.pow(maxVal / minVal, i / 5)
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

    function fillBand(upper, lower, alpha) {
      ctx.beginPath();
      for (let y = 0; y <= visibleYear; y++) {
        if (y === 0) ctx.moveTo(xOf(y), yOf(upper[y]));
        else ctx.lineTo(xOf(y), yOf(upper[y]));
      }
      for (let y = visibleYear; y >= 0; y--) {
        ctx.lineTo(xOf(y), yOf(lower[y]));
      }
      ctx.closePath();
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.blue;
      ctx.fill();
      ctx.restore();
    }

    fillBand(sim.p90, sim.p10, 0.12);
    fillBand(sim.p75, sim.p25, 0.20);

    if (state.showSamplePaths) {
      sim.samplePaths.forEach((path, idx) => {
        const isSelected = state.selectedPathIdx === idx;
        ctx.beginPath();
        for (let y = 0; y <= visibleYear; y++) {
          if (y === 0) ctx.moveTo(xOf(y), yOf(path[y]));
          else ctx.lineTo(xOf(y), yOf(path[y]));
        }
        ctx.globalAlpha = isSelected ? 1 : 0.25;
        ctx.strokeStyle = isSelected ? c.accent : c.muted;
        ctx.lineWidth = isSelected ? 2.5 : 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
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
    ctx.fillStyle = c.paper;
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
      ctx.fillStyle = c.paper;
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

    return { pad, plotW, plotH, maxYear, minVal, maxVal, xOf, yOf };
  }

  function drawHistogram(canvas, sim, currency) {
    const { ctx, w, h } = setupCanvas(canvas);
    const c = getColors();
    const pad = { top: 26, right: 24, bottom: 32, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const bottom = pad.top + plotH;
    ctx.clearRect(0, 0, w, h);
    ctx.font = '10px "JetBrains Mono", monospace';

    // Depleted paths get their own bar, separated from the positive balances.
    const depletedW = 34;
    const binsX = pad.left + depletedW + 10;
    const binsW = plotW - depletedW - 10;

    const maxV = Math.max(sim.p90Terminal, 1000) * 1.25;
    const bins = 28;
    const counts = new Array(bins).fill(0);
    let depleted = 0;
    sim.terminal.forEach(v => {
      if (v <= 0) { depleted++; return; }
      counts[Math.min(bins - 1, Math.floor((v / maxV) * bins))]++;
    });

    // Scale to the positive balances; a much taller depleted bar is cut off and labelled instead.
    const tallestBin = Math.max(...counts);
    const maxCount = Math.max(1, tallestBin > 0 ? Math.min(Math.max(depleted, tallestBin), tallestBin * 1.5) : depleted);
    const barW = binsW / bins;

    ctx.fillStyle = c.blue;
    counts.forEach((cnt, i) => {
      const bh = (cnt / maxCount) * plotH;
      ctx.fillRect(binsX + i * barW + 1, bottom - bh, Math.max(1, barW - 2), bh);
    });

    if (depleted > 0) {
      const bh = Math.min(1, depleted / maxCount) * plotH;
      ctx.fillStyle = c.accent;
      ctx.fillRect(pad.left, bottom - bh, depletedW, bh);
      if (depleted > maxCount) {
        // Break mark: this bar is taller than the axis.
        ctx.strokeStyle = c.bg;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pad.left - 2, pad.top + 34);
        ctx.lineTo(pad.left + depletedW + 2, pad.top + 26);
        ctx.stroke();
      }
      const label = `${((depleted / sim.terminal.length) * 100).toFixed(0)}%`;
      const inside = bh > 18;
      ctx.textAlign = 'center';
      ctx.fillStyle = inside ? c.paper : c.accent;
      ctx.fillText(label, pad.left + depletedW / 2, inside ? bottom - bh + 14 : bottom - bh - 4);
    }

    // P10 / P50 / P90 markers. Labels that would collide are joined, e.g. "P10/P50".
    const markers = [['P10', sim.p10Terminal], ['P50', sim.medianWealth], ['P90', sim.p90Terminal]].map(
      ([name, v]) => ({ name, x: v <= 0 ? pad.left + depletedW / 2 : binsX + Math.min(1, v / maxV) * binsW })
    );
    const groups = [];
    markers.forEach(m => {
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = m.name === 'P50' ? 2 : 1;
      ctx.setLineDash(m.name === 'P50' ? [] : [4, 3]);
      ctx.beginPath();
      ctx.moveTo(m.x, pad.top - 6);
      ctx.lineTo(m.x, m.x < binsX ? pad.top : bottom);
      ctx.stroke();
      const last = groups[groups.length - 1];
      if (last && m.x - last[last.length - 1].x < 34) last.push(m);
      else groups.push([m]);
    });
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = c.ink;
    groups.forEach(g => {
      ctx.fillText(g.map(m => m.name).join('/'), (g[0].x + g[g.length - 1].x) / 2, pad.top - 10);
    });

    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    ctx.fillStyle = c.muted;
    ctx.fillText('Depl.', pad.left + depletedW / 2 - 4, h - 12);
    ctx.fillText(formatMoney(0, currency), binsX + 4, h - 12);
    ctx.fillText(formatMoney(maxV * 0.5, currency), binsX + binsW * 0.5, h - 12);
    ctx.fillText(`${formatMoney(maxV, currency)}+`, binsX + binsW - 8, h - 12); // last bar holds everything above
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(maxCount)), pad.left - 6, pad.top + 8);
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
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = c.accent;
    ctx.fill();
    ctx.restore();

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

  return { setupCanvas, getColors, formatMoney, drawFanChart, drawHistogram, drawDepletion };
})();
