# The Declined File: credit policies shape the repayment labels they can see


**Live:** https://rahilbhavan.github.io/the-declined-file/
![The synthetic stressed cohort at week 11 under the Middle policy. The lender sees 16 defaults among 185 funded loans with labels (8.6%). The simulator counts 34 defaults among all 295 funded loans at maturity (11.5%) and 90 potential defaults across all 560 applicants (16.1%).](docs/replay.png)

The Declined File replays three credit policies against paired fictional applicants. Move the observation week, change the shared review capacity, or switch to a stressed cohort and see which outcomes the lender can observe. A separate simulator view shows hidden outcomes, funded loss and false declines.

## Results

- **The opening case has 185 labels for 560 applications.** At week 11 under stress, the Middle policy has funded 295 loans. The lender has 185 labels and sees 16 defaults (8.6%). At maturity the simulation gives that funded book 34 defaults (11.5%). Across all 560 applicants, 90 would default if funded (16.1%). The 110 pending funded loans can acquire labels later. The 265 declined applicants never appear in the repayment ledger. [Frozen sample](benchmark/results.json)
- **The lowest visible default rate often picked a different policy.** At week 11 with eight slots per week, the set of policies tied for the lowest visible funded default rate excluded every policy tied for highest simulated contribution in 46 of 48 steady replays and 29 of 48 stressed replays. A policy can show fewer visible defaults while funding too few repayers to earn as much contribution. [Frozen benchmark](benchmark/results.json)
- **The highest mean contribution changes under stress.** Across 48 paired seeds at week 14 with eight review slots per week, Wide leads in steady conditions and Middle leads after the modeled shock. There are 560 applicants per seed. These are experimental US dollars without review or funding costs. [Frozen benchmark](benchmark/results.json)

| Policy | Cutoffs: auto / review floor | Steady mean contribution | Stress mean contribution | Stress mean funded loss | Stress mean false-decline rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tight | 80 / 70 | $32,273 | $17,696 | $25,044 | 64.6% |
| Middle | 68 / 57 | $44,327 | $19,927 | $46,792 | 44.6% |
| Wide | 57 / 45 | $48,802 | $16,720 | $71,442 | 26.6% |

## How it works

`src/simulator.mjs` produces a deterministic cohort and allocates each week's review slots before consulting repayment outcomes. The lender ledger reveals funded labels six weeks after origination. The simulator evaluates all arrivals through the selected week, including the hidden outcomes of declined applicants and future outcomes for loans with pending labels. The browser and CLI call the same engine.

## Run it

Use Node.js 24 and Python 3.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080. The browser needs no install, account, key, or external service.

```sh
node src/cli.mjs stress 11 8 104729
node benchmark/replay.mjs | diff - benchmark/results.json
node --test test/*.test.mjs
node --check web/app.mjs
```

The verification run passed eight Node.js checks, including byte-for-byte benchmark reproduction. The [browser receipt](docs/verification.md) records keyboard, chart and layout checks separately.

## Repository layout

- `index.html` and `web/` contain the static replay.
- `src/` contains the shared simulator and CLI.
- `benchmark/` contains the replay driver and frozen output.
- `test/` contains hand-calculated cases, invariants and browser checks.
- `docs/` contains the experimental decisions and verification.

## Documentation

- [Decision log](docs/decisions.md) records the experiment, implementation and visual choices.
- [Verification](docs/verification.md) records exact commands, render review, contrast and the assets checked.
- [Phone capture](docs/replay-phone.png) shows the default state and the full policy comparison at 390 px.

## Sources

The applicant records, scores, reviews, repayment labels and dollars are synthetic. The experiment takes its framing from Lakkaraju et al., *The Selective Labels Problem* (2017). The paper supplied no calibration or input records. [DOI](https://doi.org/10.1145/3097983.3098066)

## Scope and limits

- This independent portfolio experiment has no lender affiliation. It has no production lending system, borrower data, fairness finding, or real credit recommendation.
- The simulator assigns one potential repayment outcome per application. It assumes a single product, fixed label delay, no borrower response to the offer and a simple principal loss model. It omits funding, servicing, review costs and loss recoveries over time.
- The ranking summarizes a frozen model and parameter sweep. Real-world ranking, reviewer performance and policy effects require external data or experiments.

## License

No license file yet. The bundled fonts have their own [Archivo](web/fonts/OFL-Archivo.txt) and [IBM Plex Sans](web/fonts/OFL-IBMPlex.txt) licenses.

Part of [Rahil Bhavan's projects](https://github.com/RahilBhavan).
