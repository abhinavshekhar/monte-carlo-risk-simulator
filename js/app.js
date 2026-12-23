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

    // Gridlines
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

    // X-axis labels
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

    // Fan bands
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

    // Sample paths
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

    // Median line
    ctx.beginPath();
    for (let y = 0; y <= visibleYear; y++) {
      if (y === 0) ctx.moveTo(xOf(y), yOf(sim.p50[y]));
      else ctx.lineTo(xOf(y), yOf(sim.p50[y]));
    }
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Target Goal Line (draggable handle)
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

    // Black Swan Shock Pin (draggable & clamped to plot width)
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

    // Axes border
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    // Hover crosshair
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

    // Median marker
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
```[cite: 6]

### 3. `js/app.js`

```js
// Main Application Controller
(() => {
  const el = id => document.getElementById(id);

  const state = {
    currency: 'USD',
    initialCapital: 100000,
    targetGoal: 750000,
    monthlyContrib: 1200,
    annualWithdrawal: 40000,
    accumYears: 15,
    withdrawYears: 15,
    expReturn: 0.085,
    volatility: 0.16,
    inflation: 0.03,
    numPaths: 2500,
    fatTail: false,
    realTerms: true,
    logScale: false,
    showSamplePaths: true,
    shockEnabled: true,
    shockYear: 16,
    shockMagnitude: -0.30,
    playYear: 30,
    selectedPathIdx: null,
    hoverYear: null
  };

  let currentSim = null;
  let baseline = null;
  let chartMeta = null;
  let dragMode = null;
  let playTimer = null;

  function readInputs() {
    state.currency = el('currencySelect').value;
    state.initialCapital = Number(el('initialCapital').value) || 0;
    state.targetGoal = Number(el('targetGoal').value) || 0;
    state.monthlyContrib = Number(el('monthlyContrib').value) || 0;
    state.annualWithdrawal = Number(el('annualWithdrawal').value) || 0;
    state.accumYears = Math.max(1, Number(el('accumYears').value) || 1);
    state.withdrawYears = Math.max(0, Number(el('withdrawYears').value) || 0);
    state.expReturn = Number(el('expReturn').value) / 100;
    state.volatility = Number(el('volatility').value) / 100;
    state.inflation = Number(el('inflation').value) / 100;
    state.numPaths = Number(el('numPaths').value);
    state.fatTail = el('fatTailToggle').checked;
    state.realTerms = el('realTermsToggle').checked;
    state.logScale = el('logScaleToggle').checked;
    state.showSamplePaths = el('showSamplePaths').checked;

    el('expReturnVal').textContent = `${(state.expReturn * 100).toFixed(1)}%`;
    el('volatilityVal').textContent = `${(state.volatility * 100).toFixed(1)}%`;
    el('inflationVal').textContent = `${(state.inflation * 100).toFixed(1)}%`;
    el('numPathsVal').textContent = state.numPaths.toLocaleString();
  }

  function updateKPIs() {
    if (!currentSim) return;
    const fmt = v => window.MCCharts.formatMoney(v, state.currency);
    el('kpiSurvival').textContent = `${currentSim.survivalRate.toFixed(1)}%`;
    el('kpiGoal').textContent = `${currentSim.goalProbability.toFixed(1)}%`;
    el('kpiMedian').textContent = fmt(currentSim.medianWealth);
    el('kpiTail').textContent = `${fmt(currentSim.p10Terminal)} / ${fmt(currentSim.cvar5)}`;
    el('kpiDrawdown').textContent = `${currentSim.medianDrawdown.toFixed(1)}%`;
    el('kpiVolDrag').textContent = `Vol Drag: -${currentSim.volDrag.toFixed(2)}%/yr`;

    if (baseline) {
      const ds = currentSim.survivalRate - baseline.survivalRate;
      const dg = currentSim.goalProbability - baseline.goalProbability;
      const dm = currentSim.medianWealth - baseline.medianWealth;
      const dc = currentSim.cvar5 - baseline.cvar5;
      el('deltaSurvival').innerHTML = `<span class="${ds >= 0 ? 'delta-pos' : 'delta-neg'}">${ds >= 0 ? '+' : ''}${ds.toFixed(1)}% vs A</span>`;
      el('deltaGoal').innerHTML = `<span class="${dg >= 0 ? 'delta-pos' : 'delta-neg'}">${dg >= 0 ? '+' : ''}${dg.toFixed(1)}% vs A</span>`;
      el('deltaMedian').innerHTML = `<span class="${dm >= 0 ? 'delta-pos' : 'delta-neg'}">${dm >= 0 ? '+' : ''}${fmt(dm)} vs A</span>`;
      el('deltaTail').innerHTML = `<span class="${dc >= 0 ? 'delta-pos' : 'delta-neg'}">${dc >= 0 ? '+' : ''}${fmt(dc)} CVaR</span>`;
    }
  }

  function updateTable() {
    if (!currentSim) return;
    const fmt = v => window.MCCharts.formatMoney(v, state.currency);
    const tbody = el('milestoneTable').querySelector('tbody');
    tbody.innerHTML = '';
    const maxY = currentSim.totalYears;
    const step = Math.max(1, Math.floor(maxY / 6));
    for (let y = 0; y <= maxY; y += step) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>Year ${y}</td>
        <td>${fmt(currentSim.p10[y])}</td>
        <td>${fmt(currentSim.p25[y])}</td>
        <td><strong>${fmt(currentSim.p50[y])}</strong></td>
        <td>${fmt(currentSim.p75[y])}</td>
        <td>${fmt(currentSim.p90[y])}</td>
        <td>${currentSim.depletionCurve[y].toFixed(1)}%</td>
      `;
      tbody.appendChild(tr);
    }
  }

  function renderAllCharts() {
    if (!currentSim) return;
    chartMeta = window.MCCharts.drawFanChart(el('fanCanvas'), currentSim, state);
    window.MCCharts.drawHistogram(el('histCanvas'), currentSim, state.currency);
    window.MCCharts.drawDepletion(el('depletionCanvas'), currentSim);
    window.SequenceLab.render(
      el('seqBarCanvas'),
      el('seqLineCanvas'),
      el('seqMetrics'),
      state.initialCapital,
      state.annualWithdrawal,
      state.currency
    );
  }

  function runAndRender(resetPlay = true) {
    readInputs();
    const totalY = state.accumYears + state.withdrawYears;
    if (state.shockYear > totalY) state.shockYear = totalY;
    if (resetPlay) state.playYear = totalY;
    if (state.selectedPathIdx !== null && state.selectedPathIdx >= Math.min(40, state.numPaths)) {
      state.selectedPathIdx = null;
    }
    currentSim = window.MCEngine.runSimulation(state);
    updateKPIs();
    updateTable();
    renderAllCharts();
  }

  // Font switcher
  document.querySelectorAll('[data-font-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-font-btn]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.documentElement.setAttribute('data-font', btn.dataset.fontBtn);
      renderAllCharts();
    });
  });

  // Theme toggle
  el('themeToggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', cur === 'paper' ? 'terminal' : 'paper');
    renderAllCharts();
  });

  // Pin Baseline
  el('snapshotBtn').addEventListener('click', () => {
    if (!currentSim) return;
    baseline = {
      survivalRate: currentSim.survivalRate,
      goalProbability: currentSim.goalProbability,
      medianWealth: currentSim.medianWealth,
      cvar5: currentSim.cvar5
    };
    el('snapshotBtn').textContent = '✓ Baseline (A) Pinned';
    updateKPIs();
  });

  // Export CSV
  el('exportCsvBtn').addEventListener('click', () => {
    if (!currentSim) return;
    let csv = 'Year,P10,P25,P50,P75,P90,DepletionPct\n';
    for (let y = 0; y <= currentSim.totalYears; y++) {
      csv += `${y},${currentSim.p10[y].toFixed(2)},${currentSim.p25[y].toFixed(2)},${currentSim.p50[y].toFixed(2)},${currentSim.p75[y].toFixed(2)},${currentSim.p90[y].toFixed(2)},${currentSim.depletionCurve[y].toFixed(2)}\n`;
    }
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'monte_carlo_simulation.csv';
    a.click();
  });

  // Playback controls
  el('playBtn').addEventListener('click', () => {
    if (!currentSim) return;
    if (playTimer) { clearInterval(playTimer); playTimer = null; el('playBtn').textContent = '▶ Race'; return; }
    state.playYear = 0;
    el('playBtn').textContent = '❚❚ Pause';
    playTimer = setInterval(() => {
      state.playYear++;
      if (state.playYear >= currentSim.totalYears) {
        state.playYear = currentSim.totalYears;
        clearInterval(playTimer);
        playTimer = null;
        el('playBtn').textContent = '▶ Race';
      }
      chartMeta = window.MCCharts.drawFanChart(el('fanCanvas'), currentSim, state);
    }, 110);
  });

  el('stepBtn').addEventListener('click', () => {
    if (!currentSim) return;
    state.playYear = Math.min(currentSim.totalYears, state.playYear + 1);
    chartMeta = window.MCCharts.drawFanChart(el('fanCanvas'), currentSim, state);
  });

  el('resetPlayBtn').addEventListener('click', () => {
    if (!currentSim) return;
    state.playYear = currentSim.totalYears;
    chartMeta = window.MCCharts.drawFanChart(el('fanCanvas'), currentSim, state);
  });

  el('toggleShockBtn').addEventListener('click', () => {
    state.shockEnabled = !state.shockEnabled;
    el('toggleShockBtn').textContent = `Shock: ${state.shockEnabled ? 'ON' : 'OFF'}`;
    runAndRender(false);
  });

  // Asset Mix Builder
  function applyMix() {
    const eq = Number(el('eqWeight').value);
    const bd = Number(el('bdWeight').value);
    const cs = Number(el('csWeight').value);
    el('eqWeightVal').textContent = `${eq}%`;
    el('bdWeightVal').textContent = `${bd}%`;
    el('csWeightVal').textContent = `${cs}%`;
    const sum = Math.max(1, eq + bd + cs);
    const r = (eq * 10.2 + bd * 4.5 + cs * 3.0) / sum;
    const v = (eq * 19 + bd * 6 + cs * 1) / sum;
    el('expReturn').value = r.toFixed(1);
    el('volatility').value = v.toFixed(1);
    runAndRender(false);
  }
  ['eqWeight', 'bdWeight', 'csWeight'].forEach(id => el(id).addEventListener('input', applyMix));

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'aggressive') { el('eqWeight').value = 85; el('bdWeight').value = 15; el('csWeight').value = 0; applyMix(); }
      if (p === 'balanced') { el('eqWeight').value = 60; el('bdWeight').value = 30; el('csWeight').value = 10; applyMix(); }
      if (p === 'conservative') { el('eqWeight').value = 30; el('bdWeight').value = 55; el('csWeight').value = 15; applyMix(); }
      if (p === 'crisis') { el('expReturn').value = 4.2; el('volatility').value = 28.0; el('fatTailToggle').checked = true; runAndRender(false); }
    });
  });

  // Direct Canvas Manipulation on Fan Chart
  const fanCanvas = el('fanCanvas');

  function yToValue(y, meta) {
    const t = Math.max(0, Math.min(1, (meta.pad.top + meta.plotH - y) / meta.plotH));
    if (state.logScale) {
      const minL = Math.log10(1000);
      const maxL = Math.log10(Math.max(10000, meta.maxVal));
      return Math.pow(10, minL + t * (maxL - minL));
    }
    return t * meta.maxVal;
  }

  fanCanvas.addEventListener('mousedown', e => {
    if (!chartMeta || !currentSim) return;
    e.preventDefault();
    const rect = fanCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 1. Red Black Swan Shock Pin
    if (state.shockEnabled && y >= 2 && y <= 28 && Math.abs(x - chartMeta.xOf(state.shockYear)) <= 38) {
      dragMode = 'shock';
      return;
    }

    // 2. Blue Goal Handle (right axis)
    const goalY = chartMeta.yOf(state.targetGoal);
    if (x >= rect.width - chartMeta.pad.right - 10 && Math.abs(y - goalY) <= 16) {
      dragMode = 'goal';
      return;
    }

    // 3. Sample path spotlight (clamped to visible Race year)
    if (state.showSamplePaths && x >= chartMeta.pad.left && x <= rect.width - chartMeta.pad.right) {
      const visibleMax = Math.min(chartMeta.maxYear, state.playYear);
      const rawYear = ((x - chartMeta.pad.left) / chartMeta.plotW) * chartMeta.maxYear;
      const year = Math.round(Math.max(0, Math.min(visibleMax, rawYear)));

      let bestIdx = null;
      let bestDist = 18;
      currentSim.samplePaths.forEach((p, i) => {
        const d = Math.abs(chartMeta.yOf(p[year]) - y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });

      state.selectedPathIdx = bestIdx;
      const fmt = v => window.MCCharts.formatMoney(v, state.currency);
      if (bestIdx !== null) {
        const path = currentSim.samplePaths[bestIdx];
        el('spotlightBar').textContent =
          `Spotlight Path #${bestIdx + 1} · Start: ${fmt(path[0])} → Year ${year}: ${fmt(path[year])} → Terminal: ${fmt(path[path.length - 1])}`;
      } else {
        el('spotlightBar').textContent =
          'No sample path within 18px of click — click closer to a sample trajectory to spotlight.';
      }
      chartMeta = window.MCCharts.drawFanChart(fanCanvas, currentSim, state);
    }
  });

  fanCanvas.addEventListener('mousemove', e => {
    if (!chartMeta || !currentSim) return;
    const rect = fanCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (dragMode === 'shock') {
      const yr = Math.round(
        Math.max(0, Math.min(chartMeta.maxYear, ((x - chartMeta.pad.left) / chartMeta.plotW) * chartMeta.maxYear))
      );
      if (yr !== state.shockYear) {
        state.shockYear = yr;
        runAndRender(false);
      }
      return;
    }

    if (dragMode === 'goal') {
      const rawGoal = yToValue(y, chartMeta);
      const step = state.currency === 'INR' ? 100000 : 10000;
      state.targetGoal = Math.max(0, Math.round(rawGoal / step) * step);
      el('targetGoal').value = state.targetGoal;
      updateKPIs();
      chartMeta = window.MCCharts.drawFanChart(fan
