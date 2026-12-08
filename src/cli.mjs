import { simulate } from './simulator.mjs';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log('Usage: node src/cli.mjs [steady|stress] [observation-week] [weekly-review-slots] [seed]');
  process.exit(0);
}

function numericArg(value) {
  if (value === undefined) return undefined;
  return /^(0|[1-9]\d*)$/.test(value) ? Number(value) : NaN;
}

try {
  if (args.length > 4) throw new Error('Expected at most four arguments. See --help.');
  const [cohort, cutoff, slots, seed] = args;
  const report = simulate({
    cohort,
    cutoff: numericArg(cutoff),
    slots: numericArg(slots),
    seed: numericArg(seed),
  });
  report.evaluations = report.evaluations.map(({ policy, observed, oracle }) => ({ policy, observed, oracle }));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
