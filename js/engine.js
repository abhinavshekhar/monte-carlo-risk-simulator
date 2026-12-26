// Stochastic Simulation Engine — Monte Carlo Risk Simulator
window.MCEngine = (() => {
  // Small seeded generator (mulberry32) returning values in [0, 1).
  function createRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Gives every path its own stream, so changing one setting does not reshuffle the others.
  function streamSeed(seed, pathIdx, stream) {
    let h = (seed ^ Math.imul(pathIdx + 1, 0x9E3779B1) ^ Math.imul(stream + 1, 0x85EBCA6B)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7FEB352D);
    h = Math.imul(h ^ (h >>> 15), 0x846CA68B);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function randomSeed() {
    return Math.floor(Math.random() * 4294967296);
  }

  function randNormal(rng) {
    const u = 1 - rng(); // (0, 1], so the log is always finite
    const v = rng();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  // Turns a normal draw into a Student-t draw.
  function toStudentT(z, rng, df) {
    let chi2 = 0;
    for (let i = 0; i < df; i++) {
      const n = randNormal(rng);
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

  function clampNumber(value, min, max) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  }

  function sanitizeInputs(raw) {
    return {
      ...raw,
      initialCapital: clampNumber(raw.initialCapital, 0, Infinity),
      targetGoal: clampNumber(raw.targetGoal, 0, Infinity),
      monthlyContrib: clampNumber(raw.monthlyContrib, 0, Infinity),
      annualWithdrawal: clampNumber(raw.annualWithdrawal, 0, Infinity),
      accumYears: Math.round(clampNumber(raw.accumYears, 1, 50)),
      withdrawYears: Math.round(clampNumber(raw.withdrawYears, 0, 50))
    };
  }

  function goalProbability(terminal, goal) {
    if (!terminal.length) return 0;
    let met = 0;
    for (const v of terminal) if (v >= goal) met++;
    return (met / terminal.length) * 100;
  }

  function milestoneYears(totalYears) {
    const step = Math.max(1, Math.floor(totalYears / 6));
    const years = [];
    for (let y = 0; y < totalYears; y += step) years.push(y);
    years.push(totalYears);
    return years;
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
      shockMagnitude = -0.30,
      seed = randomSeed()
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

    for (let p = 0; p < numPaths; p++) {
      const rng = createRng(streamSeed(seed, p, 0));
      const tailRng = createRng(streamSeed(seed, p, 1));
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

        let z = randNormal(rng);
        if (fatTail) z = toStudentT(z, tailRng, 5) * Math.sqrt(3 / 5);
        let ret = Math.exp(muLog + volatility * z) - 1;

        if (fatTail) {
          const crashRoll = tailRng();
          const crashSize = 0.15 + tailRng() * 0.2; // always drawn, to keep the stream aligned
          if (crashRoll < 0.035) ret -= crashSize;
        }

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
      drawdowns.push(maxDD);
      paths.push(series);
      if (p < sampleCount) samplePaths.push(Array.from(series));
    }

    const p10 = [], p25 = [], p50 = [], p75 = [], p90 = [], depletionCurve = [];
    const col = new Float64Array(numPaths);

    for (let y = 0; y <= totalYears; y++) {
      let zeroCount = 0;
      for (let p = 0; p < numPaths; p++) {
        const v = paths[p][y];
        col[p] = v;
        if (y > 0 && v <= 0) zeroCount++; // year 0 is before any contribution, so nothing has failed yet
      }
      col.sort();
      p10.push(quantile(col, 0.10));
      p25.push(quantile(col, 0.25));
      p50.push(quantile(col, 0.50));
      p75.push(quantile(col, 0.75));
      p90.push(quantile(col, 0.90));
      depletionCurve.push((zeroCount / numPaths) * 100);
    }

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
      goalProbability: goalProbability(terminal, targetGoal),
      medianWealth: p50[totalYears],
      p10Terminal: p10[totalYears],
      p90Terminal: p90[totalYears],
      cvar5,
      medianDrawdown,
      volDrag
    };
  }

  return { runSimulation, sanitizeInputs, goalProbability, milestoneYears, randomSeed };
})();
