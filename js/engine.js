// Stochastic Simulation Engine — Monte Carlo Risk Simulator
window.MCEngine = (() => {
  function randNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  function randStudentT(df = 5) {
    const z = randNormal();
    let chi2 = 0;
    for (let i = 0; i < df; i++) {
      const n = randNormal();
      chi2 += n * n;
    }
    return z / Math.sqrt(chi2 / df);
  }

  function quantile(sortedArr, q) {
    if (!sortedArr.length) return 0;
    const pos = (sortedArr.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    if (sortedArr[base + 1] !== undefined) {
      return sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]);
    }
    return sortedArr[base];
  }

  function runSimulation(params) {
    const {
      initialCapital,
      targetGoal,
      monthlyContrib,
      annualWithdrawal,
      accumYears,
      withdrawYears,
      expReturn,
      volatility,
      inflation,
      numPaths,
      fatTail,
      realTerms,
      shockEnabled,
      shockYear,
      shockMagnitude = -0.30
    } = params;

    const totalYears = Math.max(1, accumYears + withdrawYears);
    const effectiveMu = realTerms ? (1 + expReturn) / (1 + inflation) - 1 : expReturn;
    const muLog = Math.log(1 + Math.max(-0.5, effectiveMu)) - 0.5 * volatility * volatility;
    const annualContrib = monthlyContrib * 12;

    const paths = [];
    const samplePaths = [];
    const sampleCount = Math.min(40, numPaths);
    const drawdowns = [];
    let survivedCount = 0;
    let goalMetCount = 0;

    for (let p = 0; p < numPaths; p++) {
      const series = new Float64Array(totalYears + 1);
      let balance = initialCapital;
      let peak = balance;
      let maxDD = 0;
      let alive = true;
      series[0] = balance;

      for (let y = 1; y <= totalYears; y++) {
        if (!alive) {
          series[y] = 0;
          continue;
        }

        // Phase cash flow
        if (y <= accumYears) {
          balance += annualContrib;
        } else {
          const w = realTerms ? annualWithdrawal : annualWithdrawal * Math.pow(1 + inflation, y - 1);
          balance -= w;
        }

        if (balance <= 0) {
          balance = 0;
          alive = false;
          series[y] = 0;
          maxDD = 1;
          continue;
        }

        // Stochastic return step
        const z = fatTail ? randStudentT(5) * Math.sqrt(3 / 5) : randNormal();
        let ret = Math.exp(muLog + volatility * z) - 1;

        // Fat-tail rare crash shock
        if (fatTail && Math.random() < 0.035) {
          ret -= (0.15 + Math.random() * 0.2);
        }

        // Interactive Black Swan Shock Pin
        if (shockEnabled && y === shockYear) {
          ret += shockMagnitude;
        }

        ret = Math.max(-0.85, ret);
        balance = Math.max(0, balance * (1 + ret));
        series[y] = balance;

        if (balance > peak) peak = balance;
        if (peak > 0) {
          const dd = (peak - balance) / peak;
          if (dd > maxDD) maxDD = dd;
        }
        if (balance <= 0) alive = false;
      }

      if (alive && series[totalYears] > 0) survivedCount++;
      if (series[totalYears] >= targetGoal) goalMetCount++;
      drawdowns.push(maxDD);
      paths.push(series);
      if (p < sampleCount) samplePaths.push(Array.from(series));
    }

    // Cross-sectional percentiles per year
    const p10 = [], p25 = [], p50 = [], p75 = [], p90 = [], depletionCurve = [];
    const col = new Float64Array(numPaths);

    for (let y = 0; y <= totalYears; y++) {
      let zeroCount = 0;
      for (let p = 0; p < numPaths; p++) {
        const v = paths[p][y];
        col[p] = v;
        if (v <= 0) zeroCount++;
      }
      col.sort();
      p10.push(quantile(col, 0.10));
      p25.push(quantile(col, 0.25));
      p50.push(quantile(col, 0.50));
      p75.push(quantile(col, 0.75));
      p90.push(quantile(col, 0.90));
      depletionCurve.push((zeroCount / numPaths) * 100);
    }

    // Terminal stats & 5% CVaR
    const terminal = new Float64Array(numPaths);
    for (let p = 0; p < numPaths; p++) terminal[p] = paths[p][totalYears];
    terminal.sort();
    const tailCutoff = Math.max(1, Math.floor(numPaths * 0.05));
    let cvarSum = 0;
    for (let i = 0; i < tailCutoff; i++) cvarSum += terminal[i];
    const cvar5 = cvarSum / tailCutoff;

    drawdowns.sort((a, b) => a - b);
    const medianDrawdown = quantile(drawdowns, 0.50) * 100;
    const volDrag = ((volatility * volatility) / 2) * 100;

    return {
      totalYears,
      p10, p25, p50, p75, p90,
      depletionCurve,
      samplePaths,
      terminal: Array.from(terminal),
      survivalRate: (survivedCount / numPaths) * 100,
      goalProbability: (goalMetCount / numPaths) * 100,
      medianWealth: p50[totalYears],
      p10Terminal: p10[totalYears],
      cvar5,
      medianDrawdown,
      volDrag
    };
  }

  return { runSimulation };
})();
