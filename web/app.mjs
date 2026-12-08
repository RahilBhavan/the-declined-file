import { SAMPLE_SEED, simulate } from '../src/simulator.mjs';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const count = new Intl.NumberFormat('en-US');
const byId = (id) => document.getElementById(id);
const showRate = (value) => value === null ? '—' : percent.format(value);
const form = document.querySelector('.controls');

const observedRows = [
  ['Funded loans', (item) => count.format(item.approved)],
  ['Visible repayment labels', (item) => count.format(item.labelsVisible)],
  ['Visible funded default rate', (item) => showRate(item.observedDefaultRate)],
  ['Reviews used / available', (item) => `${item.reviewed} / ${item.availableSlots}`],
  ['Declined at review capacity', (item) => count.format(item.declinedForCapacity)],
];

const oracleRows = [
  ['Funded default rate at maturity', (item) => showRate(item.approvedDefaultRate)],
  ['Funded loss', (item) => usd.format(item.fundedLoss)],
  ['False declines', (item) => `${item.declinedRepayers} · ${showRate(item.falseDeclineRate)}`],
  ['Contribution', (item) => usd.format(item.contribution)],
];

function renderRate(id, value, denominatorText) {
  const row = byId(id);
  row.querySelector('.rate-track div').style.setProperty('--proportion', `${(value ?? 0) * 100}%`);
  row.querySelector('strong').textContent = showRate(value);
  row.querySelector('small').textContent = denominatorText;
}

function renderRows(id, rows, evaluations, sectionTitle) {
  const body = byId(id);
  const headingRow = document.createElement('tr');
  const heading = document.createElement('th');
  heading.textContent = sectionTitle;
  heading.colSpan = 4;
  heading.scope = 'rowgroup';
  headingRow.className = 'group';
  headingRow.append(heading);

  const metrics = rows.map(([label, print]) => {
    const row = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = label;
    row.append(title);
    for (const evaluation of evaluations) {
      const cell = document.createElement('td');
      cell.textContent = print(evaluation);
      row.append(cell);
    }
    return row;
  });
  body.replaceChildren(headingRow, ...metrics);
}

const fileStates = [
  ['repaid', 'Repaid'],
  ['defaulted', 'Defaulted'],
  ['pending', 'Funded, label pending'],
  ['unobserved', 'Declined, no repayment label'],
];
const reasons = {
  'approved-direct': 'Above the automatic approval threshold',
  'approved-after-review': 'Approved after review',
  'declined-score': 'Below the review band',
  'declined-capacity': 'Weekly review slots filled',
  'declined-after-review': 'Declined after review',
};

function renderFiles(book) {
  const rows = [];
  for (const [state, label] of fileStates) {
    const example = book.find((row) => row.label === state);
    const title = document.createElement('dt');
    const text = document.createElement('dd');
    title.textContent = label;
    if (!example) {
      text.textContent = 'No file in this state at the chosen week.';
    } else {
      const timing = example.revealsAt ? ` · Label week ${example.revealsAt}` : '';
      text.textContent = `${example.id} · Score ${example.score} · ${reasons[example.decision]}${timing}`;
    }
    rows.push(title, text);
  }
  byId('files-list').replaceChildren(...rows);
}

function render() {
  const cutoff = byId('cutoff').valueAsNumber;
  const slots = byId('slots').valueAsNumber;
  const selection = byId('policy').value;
  const cohort = form.elements.cohort.value;
  const { evaluations } = simulate({ cutoff, slots, cohort });
  const { policy, observed, oracle, book } = evaluations.find((item) => item.policy.id === selection);

  byId('week-value').textContent = `week ${cutoff}`;
  byId('slot-value').textContent = slots;
  byId('rule').textContent = `Auto-approve at ${policy.approveAt}+. Review scores ${policy.reviewAt}–${policy.approveAt - 1} as space allows.`;
  byId('case-caption').textContent = `Week ${cutoff} / ${policy.name} policy / Seed ${SAMPLE_SEED}`;
  if (observed.labelsVisible === 0) {
    byId('readout').textContent = `No repayments are visible yet. The simulated cohort default rate is ${showRate(oracle.cohortDefaultRate)}.`;
  } else {
    byId('readout').textContent = `Of funded loans with labels, ${showRate(observed.observedDefaultRate)} defaulted. Across all applicants, the simulator knows ${showRate(oracle.cohortDefaultRate)} would default if funded.`;
  }

  renderRate('visible-rate', observed.observedDefaultRate, `${observed.observedDefaults} of ${observed.labelsVisible} visible`);
  renderRate('funded-rate', oracle.approvedDefaultRate, `${oracle.approvedDefaults} of ${observed.approved} funded`);
  renderRate('cohort-rate', oracle.cohortDefaultRate, `${oracle.cohortDefaults} of ${observed.applications} applicants`);
  byId('book-caption').textContent = `${observed.approvedPending} funded loans are still waiting for labels. ${observed.declined} declined applicants will never get a label in this ledger.`;

  for (const cell of document.querySelectorAll('[data-policy]')) {
    const selected = cell.dataset.policy === policy.id;
    cell.classList.toggle('selected', selected);
    cell.textContent = selected ? `${policy.name} · Inspected` : evaluations.find((item) => item.policy.id === cell.dataset.policy).policy.name;
  }

  renderRows('observed-table', observedRows, evaluations.map((item) => item.observed), 'Lender record');
  renderRows('oracle-table', oracleRows, evaluations.map((item) => item.oracle), 'Simulator evaluation');
  renderFiles(book);
}

form.addEventListener('input', render);
form.addEventListener('submit', (event) => event.preventDefault());
render();
