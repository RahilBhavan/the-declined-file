import { POLICIES, SAMPLE_SEED, simulate } from '../src/simulator.mjs';

const seeds = Array.from({ length: 48 }, (_, index) => 2001 + index);
const cutoffs = [11, 14];
const capacities = [0, 8, 16];
const cohorts = ['steady', 'stress'];

function trimReport(scenario) {
  return scenario.evaluations.map(({ policy, observed, oracle }) => ({ policy: policy.id, observed, oracle }));
}

function summarize(runs) {
  const averages = (fn) => Number((runs.reduce((sum, value) => sum + fn(value), 0) / runs.length).toFixed(6));
  return POLICIES.map(({ id }, index) => ({
    policy: id,
    meanFunded: averages((row) => row[index].observed.approved),
    meanObservedDefaultRate: averages((row) => row[index].observed.observedDefaultRate),
    meanCohortDefaultRate: averages((row) => row[index].oracle.cohortDefaultRate),
    meanFalseDeclineRate: averages((row) => row[index].oracle.falseDeclineRate),
    meanContribution: averages((row) => row[index].oracle.contribution),
    meanFundedLoss: averages((row) => row[index].oracle.fundedLoss),
    meanReviews: averages((row) => row[index].observed.reviewed),
    bestContributionRunsIncludingTies: runs.filter((row) =>
      row[index].oracle.contribution === Math.max(...row.map((policy) => policy.oracle.contribution)),
    ).length,
  }));
}

function excludesBestContribution(evaluations) {
  const comparable = evaluations.filter(({ observed }) => observed.observedDefaultRate !== null);
  if (comparable.length === 0) return false;

  const lowestObserved = Math.min(...comparable.map((item) => item.observed.observedDefaultRate));
  const highestContribution = Math.max(...evaluations.map((item) => item.oracle.contribution));
  return !comparable.some(({ observed, oracle }) =>
    observed.observedDefaultRate === lowestObserved && oracle.contribution === highestContribution,
  );
}

const scenarios = [];
for (const cohort of cohorts) {
  for (const cutoff of cutoffs) {
    for (const slots of capacities) {
      const runs = seeds.map((seed) => trimReport(simulate({ seed, cohort, cutoff, slots })));
      scenarios.push({
        cohort,
        cutoff,
        slots,
        lowestObservedDefaultExcludesBestContributionRuns: runs.filter(excludesBestContribution).length,
        results: summarize(runs),
      });
    }
  }
}

const sample = simulate();
process.stdout.write(`${JSON.stringify({
  seeds,
  scenarios,
  sample: {
    seed: SAMPLE_SEED,
    cohort: sample.cohort,
    cutoff: sample.cutoff,
    slots: sample.slots,
    results: trimReport(sample),
  },
}, null, 2)}\n`);
