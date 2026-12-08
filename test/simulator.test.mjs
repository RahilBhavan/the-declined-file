import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decide, evaluatePolicy, generateCohort, observe, POLICIES, simulate } from '../src/simulator.mjs';

const [tight] = POLICIES;
const cases = [
  { id: 'W1-01', week: 1, score: 80, amount: 1000, reviewPass: false, outcome: 'repaid' },
  { id: 'W1-02', week: 1, score: 74, amount: 2000, reviewPass: true, outcome: 'defaulted' },
  { id: 'W1-03', week: 1, score: 71, amount: 1000, reviewPass: true, outcome: 'repaid' },
  { id: 'W1-04', week: 1, score: 60, amount: 1000, reviewPass: true, outcome: 'repaid' },
  { id: 'W2-01', week: 2, score: 72, amount: 1000, reviewPass: false, outcome: 'defaulted' },
  { id: 'W2-02', week: 2, score: 81, amount: 3000, reviewPass: false, outcome: 'repaid' },
];

test('hand-calculated outcomes reconcile approval, visible labels, loss, and false decline', () => {
  const result = evaluatePolicy(cases, tight, 7, 1);
  assert.deepEqual(result.book.map(({ decision, label }) => [decision, label]), [
    ['approved-direct', 'repaid'],
    ['approved-after-review', 'defaulted'],
    ['declined-capacity', 'unobserved'],
    ['declined-score', 'unobserved'],
    ['declined-after-review', 'unobserved'],
    ['approved-direct', 'pending'],
  ]);
  assert.deepEqual(result.observed, {
    applications: 6, approved: 3, declined: 3, labelsVisible: 2, approvedPending: 1,
    observedDefaults: 1, observedDefaultRate: 0.5, reviewed: 2, availableSlots: 7,
    declinedForCapacity: 1,
  });
  assert.deepEqual(result.oracle, {
    cohortDefaults: 2, cohortRepayers: 4, approvedDefaults: 1, approvedRepayers: 2, declinedRepayers: 2,
    fundedLoss: 1000, repaymentMargin: 340, cohortDefaultRate: 2 / 6, approvedDefaultRate: 1 / 3,
    falseDeclineRate: 0.5, contribution: -660,
  });
});

test('a file reveals exactly six weeks after origination and declined files never reveal', () => {
  const decisions = decide(cases, tight, 1);
  assert.equal(observe(cases, decisions, 6)[1].label, 'pending');
  assert.equal(observe(cases, decisions, 7)[1].label, 'defaulted');
  assert.equal(observe(cases, decisions, 14)[2].label, 'unobserved');
  assert.equal(observe(cases, decisions, 14)[2].revealsAt, null);
  assert.equal(observe(cases, decisions, 1).length, 4);
  assert.equal(evaluatePolicy(cases, tight, 6, 1).observed.observedDefaultRate, null);
  for (const row of observe(cases, decisions, 14)) {
    assert.equal(Object.hasOwn(row, 'outcome'), false);
    assert.equal(Object.hasOwn(row, 'reviewPass'), false);
  }
});

test('review slots are consumed in score and arrival order without latent labels', () => {
  const tied = cases.map((row, index) => index === 2 ? { ...row, score: 74 } : row).toReversed();
  const decisions = decide(tied, tight, 1);
  assert.equal(decisions.get('W1-02'), 'approved-after-review');
  assert.equal(decisions.get('W1-03'), 'declined-capacity');
  const withOutcomesFlipped = tied.map((row) => ({
    ...row, outcome: row.outcome === 'repaid' ? 'defaulted' : 'repaid',
  }));
  assert.deepEqual(decide(withOutcomesFlipped, tight, 1), decisions);
  assert.equal(decide(cases, tight, 0).get('W1-02'), 'declined-capacity');
});

test('stress pairs the applications and decisions, and can only add defaults after week 4', () => {
  for (const seed of [0, 42, 104729, 0xffffffff]) {
    const steady = generateCohort(seed, 'steady');
    const stress = generateCohort(seed, 'stress');
    assert.equal(stress.length, 560);
    assert.equal(new Set(stress.map((row) => row.id)).size, 560);
    assert.deepEqual(steady.slice(0, 280), stress.slice(0, 280));
    assert.deepEqual(steady.map(({ outcome, ...file }) => file), stress.map(({ outcome, ...file }) => file));
    assert.ok(steady.every((file, index) => file.outcome !== 'defaulted' || stress[index].outcome === 'defaulted'));
    assert.deepEqual(decide(steady, tight, 8), decide(stress, tight, 8));
  }
});

test('capacity, selection and dollar invariants hold throughout the horizon', () => {
  for (const cutoff of [1, 6, 7, 8, 11, 14]) {
    for (const slots of [0, 4, 8, 25]) {
      const full = simulate({ cutoff, slots });
      for (const { observed, oracle, book } of full.evaluations) {
        assert.equal(observed.approved + observed.declined, Math.min(cutoff, 8) * 70);
        assert.equal(observed.labelsVisible + observed.approvedPending, observed.approved);
        assert.equal(oracle.approvedRepayers + oracle.approvedDefaults, observed.approved);
        assert.equal(oracle.cohortRepayers - oracle.approvedRepayers, oracle.declinedRepayers);
        assert.equal(oracle.contribution, oracle.repaymentMargin - oracle.fundedLoss);
        assert.ok(oracle.approvedDefaults >= observed.observedDefaults);
        for (let week = 1; week <= cutoff; week += 1) {
          assert.ok(book.filter((row) => row.week === week && row.decision.endsWith('-after-review')).length <= slots);
        }
        if (cutoff === 14) {
          assert.equal(observed.approvedPending, 0);
          assert.equal(observed.observedDefaultRate, oracle.approvedDefaultRate);
        }
      }
    }
  }
});

test('empty cohorts and invalid boundary inputs report insufficiency', () => {
  const empty = evaluatePolicy([], tight, 2, 0);
  assert.equal(empty.observed.observedDefaultRate, null);
  assert.equal(empty.oracle.falseDeclineRate, null);
  for (const input of [{ cohort: '__proto__' }, { cutoff: 0 }, { cutoff: 15 }, { slots: 8.5 }, { slots: 26 }, { seed: -1 }]) {
    assert.throws(() => simulate(input), RangeError);
  }
});

test('command-line replay shares the engine and rejects bad input', () => {
  const report = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'steady', '14', '0', '2001'], { encoding: 'utf8' }));
  assert.equal(report.seed, 2001);
  assert.deepEqual(report.evaluations, simulate({ cohort: 'steady', cutoff: 14, slots: 0, seed: 2001 })
    .evaluations.map(({ policy, observed, oracle }) => ({ policy, observed, oracle })));
  const invalid = spawnSync(process.execPath, ['src/cli.mjs', 'stress', 'one'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Observation week/);
});

test('the frozen benchmark and three-policy sample reproduce byte for byte', () => {
  const current = execFileSync(process.execPath, ['benchmark/replay.mjs'], { encoding: 'utf8' });
  assert.equal(current, readFileSync('benchmark/results.json', 'utf8'));
});
