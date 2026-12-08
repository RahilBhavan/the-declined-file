import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import readline from 'node:readline';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const output = process.env.BROWSER_OUTPUT;
const server = spawn(process.env.PYTHON ?? 'python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1']);
const lines = readline.createInterface({ input: server.stdout });
let browser;

try {
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('HTTP server did not start')), 5000);
    server.on('error', reject);
    server.on('exit', (code) => reject(new Error(`HTTP server exited with ${code}`)));
    lines.on('line', (line) => {
      const match = line.match(/port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
  });

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true });
  if (output) mkdirSync(output, { recursive: true });

  for (const width of [320, 390, 768, 1280]) {
    const height = width < 680 ? 844 : 900;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const browserErrors = [];
    page.on('pageerror', (error) => browserErrors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) browserErrors.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.evaluate(() => document.fonts.ready);
    assert.match(await page.locator('#readout').innerText(), /8\.6% defaulted.*16\.1%/);
    assert.match(await page.locator('#visible-rate small').innerText(), /16 of 185/);
    assert.match(await page.locator('#cohort-rate small').innerText(), /90 of 560/);
    assert.equal(await page.locator('#oracle-table').getByText('$51,400', { exact: true }).count(), 1);
    const visibleRates = page.getByRole('row', { name: /Visible funded default rate/ });
    assert.deepEqual(await visibleRates.getByRole('cell').allTextContents(), ['8.5%', '8.6%', '11.4%']);
    const matureRates = page.getByRole('row', { name: /Funded default rate at maturity/ });
    assert.deepEqual(await matureRates.getByRole('cell').allTextContents(), ['8.6%', '11.5%', '12.8%']);

    const geometry = await page.evaluate(() => {
      const elements = ['.axis', '.rate-track', '#visible-rate .rate-track div'];
      const [axis, track, bar] = elements.map((selector) => document.querySelector(selector).getBoundingClientRect());
      return {
        noOverflow: document.documentElement.scrollWidth <= window.innerWidth,
        displayLoaded: document.fonts.check('900 52px Archivo'),
        bodyLoaded: document.fonts.check('400 17px "IBM Plex Sans"'),
        scaleAligns: Math.abs(axis.x - track.x) < 1 && Math.abs(axis.width - track.width) < 1,
        visibleBarRatio: bar.width / track.width,
        contrast: [
          ['main', 'body'],
          ['.book-caption', 'body'],
          ['.readout', '.exhibit-header'],
          ['.caption', '.exhibit-header'],
        ].map(([foreground, background]) => {
          function luminance(color) {
            const channels = color.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
            const linear = channels.map((channel) => {
              const srgb = channel / 255;
              return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
          }

          const foregroundLight = luminance(getComputedStyle(document.querySelector(foreground)).color);
          const backgroundSelector = background === 'body' ? ':root' : background;
          const backgroundLight = luminance(getComputedStyle(document.querySelector(backgroundSelector)).backgroundColor);
          return (Math.max(foregroundLight, backgroundLight) + 0.05)
            / (Math.min(foregroundLight, backgroundLight) + 0.05);
        }),
      };
    });
    assert.equal(geometry.noOverflow, true, `horizontal overflow at ${width}px`);
    assert.equal(geometry.displayLoaded, true);
    assert.equal(geometry.bodyLoaded, true);
    assert.equal(geometry.scaleAligns, true);
    assert.ok(Math.min(...geometry.contrast) >= 4.5);
    assert.ok(Math.abs(geometry.visibleBarRatio / (16 / 185) - 1) < 0.05);

    if (output && width === 390) await page.screenshot({ path: join(output, 'phone.png'), fullPage: true });
    if (output && width === 1280) {
      await page.screenshot({ path: join(output, 'desktop.png') });
      await page.screenshot({ path: join(output, 'desktop-full.png'), fullPage: true });
    }

    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.value), 'stress');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.getByRole('radio', { name: 'Steady' }).isChecked(), true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'cutoff');
    const focus = await page.locator('#cutoff').evaluate((element) => getComputedStyle(element).outlineWidth);
    assert.equal(focus, '3px');
    await page.keyboard.press('Home');
    assert.match(await page.locator('#readout').innerText(), /No repayments are visible yet/);
    assert.equal(await page.locator('#visible-rate strong').innerText(), '—');
    await page.keyboard.press('End');
    assert.match(await page.locator('#book-caption').innerText(), /^0 funded loans/);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'slots');
    await page.keyboard.press('Home');
    assert.equal(await page.locator('#slot-value').innerText(), '0');
    assert.equal(await page.locator('#observed-table').getByText('0 / 0', { exact: true }).count(), 3);
    await page.locator('#policy').selectOption('wide');
    assert.match(await page.locator('#rule').innerText(), /Auto-approve at 57/);
    await page.getByText('Inspect example files', { exact: true }).click();
    assert.match(await page.locator('#files-list').innerText(), /Declined, no repayment label/);
    assert.equal(await page.locator('#files-list dd').last().innerText().then((line) => line.includes('Label week')), false);

    assert.deepEqual(browserErrors, []);
    await page.close();
    console.log(`PASS ${width}×${height}: case values, chart geometry, text contrast ${Math.min(...geometry.contrast).toFixed(2)}:1, fonts, keyboard, empty labels, maturity, review capacity and ledger`);
  }
  console.log(`Chromium ${browser.version()}`);
} finally {
  if (browser) await browser.close();
  lines.close();
  server.kill();
}
