# Verification record

## Runtime and commands

Verified on December 8, 2026 with Node.js 24.22.0 and Chromium 158.0.8127.88 on Linux.

```sh
node --test test/*.test.mjs
node --check web/app.mjs
node src/cli.mjs stress 11 8 104729
node benchmark/replay.mjs | diff - benchmark/results.json
sha256sum -c docs/verified-assets.sha256
```

Eight Node.js tests passed. They include a hand-calculated six-file case, decision and label timing checks, capacity and pairing checks, public CLI parity, and byte-for-byte reproduction of 576 replay configurations. The benchmark uses 48 paired seeds, two cohorts, two report weeks, three capacities and three policies per replay.

The optional browser verification uses a local, isolated static server on an ephemeral port. Set `PLAYWRIGHT_MODULE` to the existing Playwright package path if it is outside this repository. Set `CHROMIUM` to the browser executable if needed. An optional `BROWSER_OUTPUT` directory saves the captures.

```sh
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node scripts/browser.mjs
```

The browser check passed at 320×844, 390×844, 768×900 and 1280×900. It checked horizontal fit, fonts, axis and bar widths, the observed and fully matured default rates for all three policies, contrast on the four solid text pairs, keyboard focus and use of both sliders, cohort switching, the policy selector, opening a file example and the absence of a reveal week on that declined file. It drove the week without labels, fully matured week and zero-review state. The browser ran in reduced-motion mode. No page errors or failed resource responses were observed.

## Exact design review

- **Owner.** Rahil Design, Proofline 1.0.0. Core display colors are Ink `#142E28`, Signal `#DFFF5E`, and Paper `#F4F5EF`. The supporting Ink Mid `#466357` is used for metadata. Archivo and IBM Plex Sans are the exact kit fonts.
- **Artifacts.** [Desktop capture](replay.png) at 1280×900, [phone capture](replay-phone.png) at 390 px wide, plus the app and dataset files listed in the [hash receipt](verified-assets.sha256).
- **Figure brief.** The reader is a recruiter or risk analyst checking how repayments become visible. The point is that at week 11 in the stress scenario, the Middle policy shows 16 defaults among 185 funded loans with labels (8.6%), while 90 out of 560 applicants (16.1%) would default under the simulator. The fully matured funded comparison shows 34 of 295 (11.5%). The three directly labeled bars have a fixed zero-to-100% scale, and each denominator is printed. The synthetic source and case week are on screen. This figure demonstrates an information gap under a frozen model.
- **Numerical integrity and contrast.** Rendered width matched the underlying first rate within 5% relative error, accounting for pixel quantization, at all four tested widths. The text contrast test used computed solid CSS colors and the WCAG relative-luminance formula. The lowest measured ratio was 6.02:1. The layout uses translucent separators and an outlined accent bar, so the solid-card palette validator is outside its supported scope. The browser checked the actual applicable color pairs.
- **Revision review.** The first phone render wrapped the week label and staggered the two slider tracks. Shortening the visible label kept both controls aligned at 390 px. The final desktop and phone screenshots were visually inspected for placement, typography, labels and table legibility. The source comparison and README alt text agree with the chart values.
- **Limits.** Review was conducted by the implementing agent. A human audience test, screen reader session, Safari, Firefox, a physical mobile device, and a color-vision simulation were outside this verification run. All marks have redundant direct labels and numeric values.

The hosted workflow mirrors the Node.js test and syntax commands. The browser check was run locally.
