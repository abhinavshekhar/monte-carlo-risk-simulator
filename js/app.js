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
    expReturn: 0.083,
    volatility: 0.146,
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
    selectedYear: null,
    hoverYear: null,
    lockedMaxVal: null,
    seed: window.MCEngine.randomSeed()
  };

  const MONEY_FIELDS = ['initialCapital', 'targetGoal', 'monthlyContrib', 'annualWithdrawal'];
  const YEAR_FIELDS = ['accumYears', 'withdrawYears'];

  // Each amount as last entered, with the currency it was entered in. Conversions always start
  // from here, so switching back and forth never accumulates rounding errors.
  const entries = {};
  const baseSteps = {};

  let currentSim = null;
  let baseline = null;
  let chartMeta = null;
  let dragMode = null;
  let playTimer = null;
  let ratesLoading = true;
  let fatTailBeforeCrisis = null; // set while the crisis preset is active

  const fmt = v => window.MCCharts.formatMoney(v, state.currency);

  function redrawFan() {
    chartMeta = window.MCCharts.drawFanChart(el('fanCanvas'), currentSim, state);
  }

  function updateSliderLabels() {
    ['expReturn', 'volatility', 'inflation'].forEach(id => {
      el(`${id}Val`).textContent = `${Number(el(id).value).toFixed(1)}%`;
    });
    el('numPathsVal').textContent = Number(el('numPaths').value).toLocaleString();
  }

  function readInputs() {
    state.currency = el('currencySelect').value;
    const raw = {};
    [...MONEY_FIELDS, ...YEAR_FIELDS].forEach(id => { raw[id] = el(id).value; });
    Object.assign(state, window.MCEngine.sanitizeInputs(raw));
    // Show the corrected value if the typed one was out of range.
    Object.keys(raw).forEach(id => { if (raw[id] !== String(state[id])) el(id).value = state[id]; });
    state.expReturn = Number(el('expReturn').value) / 100;
    state.volatility = Number(el('volatility').value) / 100;
    state.inflation = Number(el('inflation').value) / 100;
    state.numPaths = Number(el('numPaths').value);
    state.fatTail = el('fatTailToggle').checked;
    state.realTerms = el('realTermsToggle').checked;
    state.logScale = el('logScaleToggle').checked;
    state.showSamplePaths = el('showSamplePaths').checked;

    updateSliderLabels();
  }

  function recordEntry(id) {
    entries[id] = { amount: state[id], currency: state.currency };
  }

  function convertFields() {
    const to = el('currencySelect').value;
    MONEY_FIELDS.forEach(id => {
      const { amount, currency } = entries[id];
      const converted = window.MCCurrency.convert(amount, currency, to);
      el(id).value = currency === to ? amount : Math.round(converted);
      el(id).step = baseSteps[id] * (to === 'INR' ? 100 : 1);
    });
  }

  function updateFxNote() {
    const { date, source } = window.MCCurrency.info();
    const cur = state.currency;
    const rate = window.MCCurrency.convert(1, 'USD', cur).toFixed(cur === 'INR' ? 2 : 4);
    const origin = {
      live: `Frankfurter rates, ${date}`,
      saved: `offline, using saved rates from ${date}`,
      'built-in': `${ratesLoading ? 'loading live rates' : 'live rates unavailable'}, using built-in rates from ${date}`
    }[source];
    el('fxNote').textContent = cur === 'USD'
      ? `Changing currency converts all amounts (${origin}).`
      : `1 USD = ${rate} ${cur} (${origin}).`;
  }

  function updateSpotlight() {
    const idx = state.selectedPathIdx;
    if (idx === null || !currentSim) return;
    const path = currentSim.samplePaths[idx];
    const year = Math.min(state.selectedYear, currentSim.totalYears);
    el('spotlightBar').textContent =
      `Spotlight Path #${idx + 1} · Start: ${fmt(path[0])} → Year ${year}: ${fmt(path[year])} → Terminal: ${fmt(path[path.length - 1])}`;
  }

  function updateKPIs() {
    if (!currentSim) return;
    el('kpiSurvival').textContent = `${currentSim.survivalRate.toFixed(1)}%`;
    el('kpiGoal').textContent = `${currentSim.goalProbability.toFixed(1)}%`;
    el('kpiMedian').textContent = fmt(currentSim.medianWealth);
    el('kpiTail').textContent = `${fmt(currentSim.p10Terminal)} / ${fmt(currentSim.cvar5)}`;
    el('kpiDrawdown').textContent = `${currentSim.medianDrawdown.toFixed(1)}%`;
    el('kpiVolDrag').textContent = `Vol Drag: -${currentSim.volDrag.toFixed(2)}%/yr`;

    if (baseline) {
      const ds = currentSim.survivalRate - baseline.survivalRate;
      const dg = currentSim.goalProbability - baseline.goalProbability;
      const inCurrent = v => window.MCCurrency.convert(v, baseline.currency, state.currency);
      const dm = currentSim.medianWealth - inCurrent(baseline.medianWealth);
      const dc = currentSim.cvar5 - inCurrent(baseline.cvar5);
      el('deltaSurvival').innerHTML = `<span class="${ds >= 0 ? 'delta-pos' : 'delta-neg'}">${ds >= 0 ? '+' : ''}${ds.toFixed(1)}% vs A</span>`;
      el('deltaGoal').innerHTML = `<span class="${dg >= 0 ? 'delta-pos' : 'delta-neg'}">${dg >= 0 ? '+' : ''}${dg.toFixed(1)}% vs A</span>`;
      el('deltaMedian').innerHTML = `<span class="${dm >= 0 ? 'delta-pos' : 'delta-neg'}">${dm >= 0 ? '+' : ''}${fmt(dm)} vs A</span>`;
      el('deltaTail').innerHTML = `<span class="${dc >= 0 ? 'delta-pos' : 'delta-neg'}">${dc >= 0 ? '+' : ''}${fmt(dc)} CVaR</span>`;
    }
  }

  function updateTable() {
    if (!currentSim) return;
    const tbody = el('milestoneTable').querySelector('tbody');
    tbody.innerHTML = '';
    for (const y of window.MCEngine.milestoneYears(currentSim.totalYears)) {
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

  function renderSequenceLab() {
    if (!currentSim) return;
    // In nominal mode the simulator inflates withdrawals, so start from the first retirement year's amount.
    const inflated = state.realTerms ? 1 : Math.pow(1 + state.inflation, state.accumYears);
    window.SequenceLab.render(el('seqBarCanvas'), el('seqLineCanvas'), el('seqMetrics'), {
      startCapital: currentSim.p50[state.accumYears],
      startLabel: `median at year ${state.accumYears}`,
      annualWithdrawal: state.annualWithdrawal * inflated,
      currency: state.currency
    });
  }

  function renderAllCharts() {
    if (!currentSim) return;
    redrawFan();
    window.MCCharts.drawHistogram(el('histCanvas'), currentSim, state.currency);
    window.MCCharts.drawDepletion(el('depletionCanvas'), currentSim);
    renderSequenceLab();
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
    updateSpotlight();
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
      currency: state.currency,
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
    a.download = `monte_carlo_simulation_${state.currency}.csv`;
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
      redrawFan();
    }, 110);
  });

  el('stepBtn').addEventListener('click', () => {
    if (!currentSim) return;
    state.playYear = Math.min(currentSim.totalYears, state.playYear + 1);
    redrawFan();
  });

  el('resetPlayBtn').addEventListener('click', () => {
    if (!currentSim) return;
    state.playYear = currentSim.totalYears;
    redrawFan();
  });

  el('toggleShockBtn').addEventListener('click', () => {
    state.shockEnabled = !state.shockEnabled;
    el('toggleShockBtn').textContent = `Shock: ${state.shockEnabled ? 'ON' : 'OFF'}`;
    runAndRender(false);
  });

  function leaveCrisis() {
    if (fatTailBeforeCrisis === null) return;
    el('fatTailToggle').checked = fatTailBeforeCrisis;
    fatTailBeforeCrisis = null;
  }

  // Sets the return and volatility sliders from the asset weights.
  function syncMix() {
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
  }

  function applyMix() {
    leaveCrisis();
    syncMix();
    runAndRender(false);
  }
  ['eqWeight', 'bdWeight', 'csWeight'].forEach(id => el(id).addEventListener('input', applyMix));

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'aggressive') { el('eqWeight').value = 85; el('bdWeight').value = 15; el('csWeight').value = 0; applyMix(); }
      if (p === 'balanced') { el('eqWeight').value = 60; el('bdWeight').value = 30; el('csWeight').value = 10; applyMix(); }
      if (p === 'conservative') { el('eqWeight').value = 30; el('bdWeight').value = 55; el('csWeight').value = 15; applyMix(); }
      if (p === 'crisis') {
        if (fatTailBeforeCrisis === null) fatTailBeforeCrisis = el('fatTailToggle').checked;
        el('expReturn').value = 4.2;
        el('volatility').value = 28.0;
        el('fatTailToggle').checked = true;
        runAndRender(false);
      }
    });
  });

  const fanCanvas = el('fanCanvas');

  function yToValue(y, meta) {
    const t = Math.max(0, Math.min(1, (meta.pad.top + meta.plotH - y) / meta.plotH));
    if (state.logScale) return meta.minVal * Math.pow(meta.maxVal / meta.minVal, t);
    return t * meta.maxVal;
  }

  function pointerPos(e) {
    const rect = fanCanvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, width: rect.width };
  }

  const insidePlot = ({ x, width }) => x >= chartMeta.pad.left && x <= width - chartMeta.pad.right;

  function yearAt(x, maxYear) {
    const raw = ((x - chartMeta.pad.left) / chartMeta.plotW) * chartMeta.maxYear;
    return Math.round(Math.max(0, Math.min(maxYear, raw)));
  }

  // Which drag handle is under the pointer; `slop` widens the target for fingers.
  function handleAt({ x, y, width }, slop = 0) {
    if (state.shockEnabled && y <= 28 + slop && Math.abs(x - chartMeta.xOf(state.shockYear)) <= 38 + slop) return 'shock';
    if (x >= width - chartMeta.pad.right - 10 && Math.abs(y - chartMeta.yOf(state.targetGoal)) <= 16 + slop) return 'goal';
    return null;
  }

  function clearHover() {
    el('fanTooltip').classList.add('hidden');
    if (state.hoverYear === null) return;
    state.hoverYear = null;
    if (currentSim) redrawFan();
  }

  function selectPathAt(pos) {
    const year = yearAt(pos.x, Math.min(chartMeta.maxYear, state.playYear));
    let bestIdx = null;
    let bestDist = 18;
    currentSim.samplePaths.forEach((p, i) => {
      const d = Math.abs(chartMeta.yOf(p[year]) - pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    state.selectedPathIdx = bestIdx;
    state.selectedYear = year;
    if (bestIdx === null) {
      el('spotlightBar').textContent =
        'No sample path within 18px of click — click closer to a sample trajectory to spotlight.';
    }
    updateSpotlight();
    redrawFan();
  }

  // Stops the page scrolling only when a finger lands on a drag handle.
  fanCanvas.addEventListener('touchstart', e => {
    if (chartMeta && e.touches.length === 1 && handleAt(pointerPos(e.touches[0]), 10)) e.preventDefault();
  }, { passive: false });

  fanCanvas.addEventListener('pointerdown', e => {
    if (!chartMeta || !currentSim || e.button !== 0) return;
    const pos = pointerPos(e);
    dragMode = handleAt(pos, e.pointerType === 'touch' ? 10 : 0);
    if (dragMode) {
      fanCanvas.setPointerCapture(e.pointerId);
      if (dragMode === 'goal') state.lockedMaxVal = chartMeta.maxVal;
      clearHover();
    } else if (state.showSamplePaths && insidePlot(pos)) {
      selectPathAt(pos);
    }
  });

  fanCanvas.addEventListener('pointermove', e => {
    if (!chartMeta || !currentSim) return;
    const pos = pointerPos(e);

    if (dragMode === 'shock') {
      const yr = Math.max(1, yearAt(pos.x, chartMeta.maxYear)); // returns start in year 1
      if (yr !== state.shockYear) {
        state.shockYear = yr;
        runAndRender(false);
      }
      return;
    }

    if (dragMode === 'goal') {
      const step = state.currency === 'INR' ? 100000 : 10000;
      state.targetGoal = Math.max(0, Math.round(yToValue(pos.y, chartMeta) / step) * step);
      el('targetGoal').value = state.targetGoal;
      recordEntry('targetGoal');
      currentSim.goalProbability = window.MCEngine.goalProbability(currentSim.terminal, state.targetGoal);
      updateKPIs();
      redrawFan();
      return;
    }

    const handle = handleAt(pos);
    fanCanvas.style.cursor = handle === 'shock' ? 'ew-resize' : handle === 'goal' ? 'ns-resize' : 'crosshair';

    if (!insidePlot(pos)) {
      clearHover();
      return;
    }
    const yr = yearAt(pos.x, Math.min(chartMeta.maxYear, state.playYear));
    state.hoverYear = yr;
    const tt = el('fanTooltip');
    tt.textContent =
      `Year ${yr}\nP90: ${fmt(currentSim.p90[yr])}\nP50: ${fmt(currentSim.p50[yr])}\nP10: ${fmt(currentSim.p10[yr])}\nDepleted: ${currentSim.depletionCurve[yr].toFixed(1)}%`;
    tt.style.left = `${Math.min(pos.width - 140, pos.x + 14)}px`;
    tt.style.top = `${Math.max(8, pos.y - 30)}px`;
    tt.classList.remove('hidden');
    redrawFan();
  });

  function endDrag() {
    if (!dragMode) return;
    dragMode = null;
    state.lockedMaxVal = null;
    if (currentSim) redrawFan(); // rescale the axis to the new goal
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => fanCanvas.addEventListener(type, endDrag));
  fanCanvas.addEventListener('pointerleave', clearHover);

  window.SequenceLab.bindDrag(el('seqBarCanvas'), renderSequenceLab);
  el('seqShuffleBtn').addEventListener('click', () => { window.SequenceLab.randomize(); renderSequenceLab(); });
  el('seqCrashEarlyBtn').addEventListener('click', () => { window.SequenceLab.crashEarly(); renderSequenceLab(); });
  el('seqCrashLateBtn').addEventListener('click', () => { window.SequenceLab.crashLate(); renderSequenceLab(); });

  MONEY_FIELDS.forEach(id => el(id).addEventListener('change', () => {
    runAndRender(true);
    recordEntry(id);
  }));
  [...YEAR_FIELDS, 'expReturn', 'volatility', 'inflation', 'numPaths', 'realTermsToggle', 'logScaleToggle', 'showSamplePaths']
    .forEach(id => el(id).addEventListener('change', () => runAndRender(true)));
  ['expReturn', 'volatility', 'inflation', 'numPaths'].forEach(id => el(id).addEventListener('input', updateSliderLabels));
  el('fatTailToggle').addEventListener('change', () => {
    fatTailBeforeCrisis = null; // an explicit choice outlives the crisis preset
    runAndRender(true);
  });
  el('currencySelect').addEventListener('change', () => {
    convertFields();
    runAndRender(true);
    updateFxNote();
  });

  el('runSimBtn').addEventListener('click', () => {
    state.seed = window.MCEngine.randomSeed();
    runAndRender(true);
  });
  window.addEventListener('resize', renderAllCharts);

  async function loadLiveRates() {
    let storage = null;
    try { storage = window.localStorage; } catch { /* storage blocked: rates just are not saved */ }
    await window.MCCurrency.loadRates({ fetchFn: (...args) => fetch(...args), storage });
    ratesLoading = false;
    updateFxNote();
    // If the currency was changed before the rates arrived, convert again with the new ones.
    if (MONEY_FIELDS.some(id => entries[id].currency !== state.currency)) {
      convertFields();
      runAndRender(false);
    } else {
      updateKPIs();
    }
  }

  try {
    MONEY_FIELDS.forEach(id => { baseSteps[id] = Number(el(id).step); });
    syncMix();
    runAndRender(true);
    MONEY_FIELDS.forEach(recordEntry);
    convertFields(); // browsers may restore a previously selected currency on reload
    updateFxNote();
    loadLiveRates().catch(err => console.error('Exchange-rate update failed:', err));
  } catch (err) {
    console.error('Simulator startup error:', err);
    el('spotlightBar').textContent = `Startup error: ${err.message} (check DevTools Console).`;
  }
})();
