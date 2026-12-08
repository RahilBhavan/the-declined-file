export const COHORT_WEEKS = 8;
export const SEASONING_WEEKS = 6;
export const SAMPLE_SEED = 104729;

const WEEKLY_APPLICATIONS = 70;
const MAX_AGE = COHORT_WEEKS + SEASONING_WEEKS;
const MAX_REVIEW_SLOTS = 25;
const REPAYMENT_MARGIN = 0.085;
const DEFAULT_LOSS = 0.50;

export const COHORTS = Object.freeze({
  steady: 'Steady underwriting environment',
  stress: 'Repayment stress from week 5',
});

export const POLICIES = Object.freeze([
  Object.freeze({ id: 'tight', name: 'Tight', approveAt: 80, reviewAt: 70 }),
  Object.freeze({ id: 'middle', name: 'Middle', approveAt: 68, reviewAt: 57 }),
  Object.freeze({ id: 'wide', name: 'Wide', approveAt: 57, reviewAt: 45 }),
]);

function range(value, min, max, name) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer from ${min} to ${max}`);
  }
}

function seeded(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function generateCohort(seed, cohort) {
  range(seed, 0, 0xffffffff, 'Seed');
  if (!Object.hasOwn(COHORTS, cohort)) throw new RangeError('Unknown cohort');

  const random = seeded(seed);
  const applications = [];
  for (let week = 1; week <= COHORT_WEEKS; week += 1) {
    for (let arrival = 1; arrival <= WEEKLY_APPLICATIONS; arrival += 1) {
      const score = 35 + Math.floor(random() * 61);
      const amount = 1_000 + 200 * Math.floor(random() * 21);
      const hiddenFactor = random();
      const reviewDraw = random();
      const outcomeDraw = random();
      const baseRisk = 0.015 + 0.21 * ((95 - score) / 60) ** 2 + 0.105 * hiddenFactor ** 3;
      const shift = cohort === 'stress' && week >= 5 ? 0.095 : 0;
      const reviewPass = reviewDraw < 0.95 - 0.78 * hiddenFactor;
      applications.push({
        id: `W${week}-${String(arrival).padStart(2, '0')}`,
        week,
        score,
        amount,
        reviewPass,
        outcome: outcomeDraw < baseRisk + shift ? 'defaulted' : 'repaid',
      });
    }
  }
  return applications;
}

function reviewOrder(left, right) {
  return right.score - left.score || left.id.localeCompare(right.id, 'en');
}

/** Underwriting consumes only information available at origination and review. */
export function decide(applications, policy, slots) {
  range(slots, 0, MAX_REVIEW_SLOTS, 'Weekly review slots');

  const decisions = new Map();
  for (let week = 1; week <= COHORT_WEEKS; week += 1) {
    const queue = [];
    for (const application of applications.filter((row) => row.week === week)) {
      if (application.score >= policy.approveAt) {
        decisions.set(application.id, 'approved-direct');
      } else if (application.score >= policy.reviewAt) {
        queue.push(application);
      } else {
        decisions.set(application.id, 'declined-score');
      }
    }

    queue.sort(reviewOrder).forEach((row, index) => {
      if (index >= slots) {
        decisions.set(row.id, 'declined-capacity');
      } else {
        decisions.set(row.id, row.reviewPass ? 'approved-after-review' : 'declined-after-review');
      }
    });
  }
  return decisions;
}

const isApproved = (decision) => decision.startsWith('approved-');
const isReviewed = (decision) => decision.endsWith('-after-review');

export function observe(applications, decisions, cutoff) {
  range(cutoff, 1, MAX_AGE, 'Observation week');
  return applications.filter((row) => row.week <= cutoff).map((row) => {
    const decision = decisions.get(row.id);
    const approved = isApproved(decision);
    const matureWeek = row.week + SEASONING_WEEKS;
    return {
      id: row.id,
      week: row.week,
      score: row.score,
      amount: row.amount,
      decision,
      label: !approved ? 'unobserved' : cutoff < matureWeek ? 'pending' : row.outcome,
      revealsAt: approved ? matureWeek : null,
    };
  });
}

function ratio(numerator, denominator) {
  return denominator > 0 ? numerator / denominator : null;
}

function getObservedMetrics(book, slots, cutoff) {
  const visible = book.filter((row) => row.label === 'defaulted' || row.label === 'repaid');
  const observedDefaults = visible.filter((row) => row.label === 'defaulted').length;
  const approved = book.filter((row) => isApproved(row.decision)).length;
  return {
    applications: book.length,
    approved,
    declined: book.length - approved,
    labelsVisible: visible.length,
    approvedPending: book.filter((row) => row.label === 'pending').length,
    observedDefaults,
    observedDefaultRate: ratio(observedDefaults, visible.length),
    reviewed: book.filter((row) => isReviewed(row.decision)).length,
    availableSlots: slots * Math.min(COHORT_WEEKS, cutoff),
    declinedForCapacity: book.filter((row) => row.decision === 'declined-capacity').length,
  };
}

function getOracleMetrics(applications, decisions, cutoff) {
  const metrics = {
    cohortDefaults: 0,
    cohortRepayers: 0,
    approvedDefaults: 0,
    approvedRepayers: 0,
    declinedRepayers: 0,
    fundedLoss: 0,
    repaymentMargin: 0,
  };
  const arrived = applications.filter((row) => row.week <= cutoff);
  for (const row of arrived) {
    const approved = isApproved(decisions.get(row.id));
    if (row.outcome === 'defaulted') {
      metrics.cohortDefaults += 1;
      if (approved) {
        metrics.approvedDefaults += 1;
        metrics.fundedLoss += Math.round(row.amount * DEFAULT_LOSS);
      }
    } else {
      metrics.cohortRepayers += 1;
      if (approved) {
        metrics.approvedRepayers += 1;
        metrics.repaymentMargin += Math.round(row.amount * REPAYMENT_MARGIN);
      } else {
        metrics.declinedRepayers += 1;
      }
    }
  }
  return {
    ...metrics,
    cohortDefaultRate: ratio(metrics.cohortDefaults, arrived.length),
    approvedDefaultRate: ratio(metrics.approvedDefaults, metrics.approvedDefaults + metrics.approvedRepayers),
    falseDeclineRate: ratio(metrics.declinedRepayers, metrics.cohortRepayers),
    contribution: metrics.repaymentMargin - metrics.fundedLoss,
  };
}

export function evaluatePolicy(applications, policy, cutoff, slots) {
  const decisions = decide(applications, policy, slots);
  const book = observe(applications, decisions, cutoff);
  return {
    policy,
    observed: getObservedMetrics(book, slots, cutoff),
    oracle: getOracleMetrics(applications, decisions, cutoff),
    book,
  };
}

export function simulate({ cohort = 'stress', cutoff = 11, slots = 8, seed = SAMPLE_SEED } = {}) {
  const applications = generateCohort(seed, cohort);
  return {
    cohort,
    cutoff,
    slots,
    seed,
    evaluations: POLICIES.map((policy) => evaluatePolicy(applications, policy, cutoff, slots)),
  };
}
