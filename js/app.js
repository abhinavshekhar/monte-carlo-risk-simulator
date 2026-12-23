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

  document.querySelectorAll('[data-font-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-font-btn]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.documentElement.setAttribute('data-font', btn.dataset.fontBtn);
      renderAllCharts();
    });
  });

  el('themeToggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', cur === 'paper' ? 'terminal' : 'paper');
    renderAllCharts();
  });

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

    if (state.shockEnabled && y >= 2 && y <= 28 && Math.abs(x - chartMeta.xOf(state.shockYear)) <= 38) {
      dragMode = 'shock';
      return;
    }

    const goalY = chartMeta.yOf(state.targetGoal);
    if (x >= rect.width - chartMeta.pad.right - 10 && Math.abs(y - goalY) <= 16) {
      dragMode = 'goal';
      return;
    }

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
      chartMeta = window.MCCharts.drawFanChart(fanCanvas, currentSim, state);
      return;
    }

    const overShock = state.shockEnabled && y >= 2 && y <= 28 && Math.abs(x - chartMeta.xOf(state.shockYear)) <= 38;
    const overGoal = x >= rect.width - chartMeta.pad.right - 10 && Math.abs(y - chartMeta.yOf(state.targetGoal)) <= 16;
    fanCanvas.style.cursor = overShock ? 'ew-resize' : overGoal ? 'ns-resize' : 'crosshair';

    if (x >= chartMeta.pad.left && x <= rect.width - chartMeta.pad.right) {
      const visibleMax = Math.min(chartMeta.maxYear, state.playYear);
      const yr = Math.round(
        Math.max(0, Math.min(visibleMax, ((x - chartMeta.pad.left) / chartMeta.plotW) * chartMeta.maxYear))
      );
      state.hoverYear = yr;
      const fmt = v => window.MCCharts.formatMoney(v, state.currency);
      const tt = el('fanTooltip');
      tt.textContent =
        `Year ${yr}\nP90: ${fmt(currentSim.p90[yr])}\nP50: ${fmt(currentSim.p50[yr])}\nP10: ${fmt(currentSim.p10[yr])}\nDepleted: ${currentSim.depletionCurve[yr].toFixed(1)}%`;
      tt.style.left = `${Math.min(rect.width - 140, x + 14)}px`;
      tt.style.top = `${Math.max(8, y - 30)}px`;
      tt.classList.remove('hidden');
      chartMeta = window.MCCharts.drawFanChart(fanCanvas, currentSim, state);
    } else {
      el('fanTooltip').classList.add('hidden');
    }
  });

  window.addEventListener('mouseup', () => { dragMode = null; });
  fanCanvas.addEventListener('mouseleave', () => {
    dragMode = null;
    state.hoverYear = null;
    el('fanTooltip').classList.add('hidden');
  });

  window.SequenceLab.bindDrag(el('seqBarCanvas'), renderAllCharts);
  el('seqShuffleBtn').addEventListener('click', () => { window.SequenceLab.randomize(); renderAllCharts(); });
  el('seqCrashEarlyBtn').addEventListener('click', () => { window.SequenceLab.crashEarly(); renderAllCharts(); });
  el('seqCrashLateBtn').addEventListener('click', () => { window.SequenceLab.crashLate(); renderAllCharts(); });

  ['currencySelect', 'initialCapital', 'targetGoal', 'monthlyContrib', 'annualWithdrawal',
   'accumYears', 'withdrawYears', 'expReturn', 'volatility', 'inflation', 'numPaths',
   'fatTailToggle', 'realTermsToggle', 'logScaleToggle', 'showSamplePaths'
  ].forEach(id => el(id).addEventListener('change', () => runAndRender(true)));

  el('runSimBtn').addEventListener('click', () => runAndRender(true));
  window.addEventListener('resize', renderAllCharts);

  try {
    runAndRender(true);
  } catch (err) {
    console.error('Simulator startup error:', err);
    el('spotlightBar').textContent = `Startup error: ${err.message} (check DevTools Console).`;
  }
})();
