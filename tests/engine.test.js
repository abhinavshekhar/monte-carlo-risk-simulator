const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./helpers');

const { MCEngine } = loadScripts('engine.js');

const BASE = {
  initialCapital: 100000, targetGoal: 750000, monthlyContrib: 1200, annualWithdrawal: 40000,
  accumYears: 15, withdrawYears: 15, expReturn: 0.085, volatility: 0.16, inflation: 0.03,
  numPaths: 2000, fatTail: false, realTerms: true, shockEnabled: false, shockYear: 16,
  shockMagnitude: -0.3, seed: 42
};
const run = overrides => MCEngine.runSimulation({ ...BASE, ...overrides });

test('the same seed reproduces the same terminal wealth', () => {
  assert.deepEqual(run().terminal, run().terminal);
});

test('a different seed produces different terminal wealth', () => {
  assert.notDeepEqual(run().terminal, run({ seed: 43 }).terminal);
});

test('a path keeps its market history when withdrawals change', () => {
  const a = run({ annualWithdrawal: 40000 }).samplePaths;
  const b = run({ annualWithdrawal: 10000 }).samplePaths;
  // Accumulation years do not depend on withdrawals, so they must match on every path.
  a.forEach((p, i) => assert.deepEqual(Array.from(p.slice(0, 16)), Array.from(b[i].slice(0, 16))));
});

test('adding paths leaves the existing paths unchanged', () => {
  assert.deepEqual(run({ numPaths: 500 }).samplePaths, run({ numPaths: 1000 }).samplePaths);
});

test('a shock never improves the survival rate for the same seed', () => {
  assert.ok(run({ shockEnabled: true }).survivalRate <= run().survivalRate);
});

test('mean one-year growth matches the expected return', () => {
  const sim = run({
    numPaths: 10000, accumYears: 1, withdrawYears: 0, monthlyContrib: 0, realTerms: false
  });
  const mean = sim.terminal.reduce((a, b) => a + b, 0) / sim.terminal.length / BASE.initialCapital - 1;
  assert.ok(Math.abs(mean - 0.085) < 0.006, `mean return was ${mean}`);
});

test('starting from zero capital is not reported as depleted at year 0', () => {
  assert.equal(run({ initialCapital: 0 }).depletionCurve[0], 0);
});

test('a portfolio with no capital and no contributions is depleted from year 1', () => {
  assert.equal(run({ initialCapital: 0, monthlyContrib: 0 }).depletionCurve[1], 100);
});

test('goal probability can be recomputed from terminal wealth for a new goal', () => {
  const sim = run();
  const other = run({ targetGoal: 300000 });
  assert.equal(MCEngine.goalProbability(sim.terminal, 300000), other.goalProbability);
});

test('goal probability counts outcomes equal to the goal', () => {
  assert.equal(MCEngine.goalProbability([0, 100, 200, 300], 200), 50);
});

test('sanitizeInputs rounds fractional years', () => {
  const s = MCEngine.sanitizeInputs({ ...BASE, accumYears: 12.5, withdrawYears: 7.2 });
  assert.equal(s.accumYears, 13);
  assert.equal(s.withdrawYears, 7);
});

test('sanitizeInputs keeps years inside their limits', () => {
  const high = MCEngine.sanitizeInputs({ ...BASE, accumYears: 900, withdrawYears: 900 });
  const low = MCEngine.sanitizeInputs({ ...BASE, accumYears: -3, withdrawYears: -3 });
  assert.deepEqual([high.accumYears, high.withdrawYears], [50, 50]);
  assert.deepEqual([low.accumYears, low.withdrawYears], [1, 0]);
});

test('sanitizeInputs replaces negative or missing amounts with zero', () => {
  const s = MCEngine.sanitizeInputs({ ...BASE, initialCapital: -5, monthlyContrib: NaN, annualWithdrawal: '' });
  assert.deepEqual([s.initialCapital, s.monthlyContrib, s.annualWithdrawal], [0, 0, 0]);
});

test('milestone years always end on the final year', () => {
  assert.deepEqual(Array.from(MCEngine.milestoneYears(31)), [0, 5, 10, 15, 20, 25, 30, 31]);
  assert.deepEqual(Array.from(MCEngine.milestoneYears(30)), [0, 5, 10, 15, 20, 25, 30]);
  assert.deepEqual(Array.from(MCEngine.milestoneYears(1)), [0, 1]);
});
