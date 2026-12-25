/**
 * Screenshots of every page, sub-tab and main popup, at desktop and phone size, on the `midGame` demo character.
 *   node scripts/screens.mjs <out folder> [--url http://localhost:5174/] [--only mining,town] [--size desktop|phone]
 * Needs a dev server from this checkout and an installed Chromium (CHROME=path to override). Nothing touches a real save.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const out = args[0];
const url = opt('url', 'http://localhost:5174/');
const only = opt('only', '')?.split(',').filter(Boolean);
const sizes = { desktop: [1440, 900], phone: [390, 844] };
const wantSize = opt('size', '');

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  const dir = existsSync(root) && readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
  const exe = dir && ['chrome-win', 'chrome-win64'].map((d) => join(root, dir, d, 'chrome.exe')).find(existsSync);
  if (!exe) throw new Error('No Chromium found: set CHROME');
  return exe;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (t) => t.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'x';

const profile = mkdtempSync(join(tmpdir(), 'poi-screens-'));
const chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank']);
const browserWs = await new Promise((resolve, reject) => {
  chrome.stderr.on('data', (d) => {
    const m = /DevTools listening on (ws:\S+)/.exec(String(d));
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(new Error('Chromium did not start')), 15000);
});
const port = new URL(browserWs).port;

async function open() {
  const page = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) waiting.get(d.id)?.(d);
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300) ?? d.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  return { send, js, errors };
}

const PAGES = ['hideout', 'combat', 'campaign', 'codex', 'maps', 'vendor', 'equipment', 'guild-stash', 'skills', 'tree', 'mining', 'woodcutting', 'harvesting', 'thieving', 'archaeology', 'astrology', 'fishing', 'greenhouse', 'smelting', 'smithing', 'sawmilling', 'woodcrafting', 'tailoring', 'alchemy', 'gemcutting', 'cartography', 'mastery', 'settings'];
/** Everything that switches what a page shows. */
const TABS = '.main [role=tab], .main .smith-tabs > button, .main [class*=tabs] > button, .main [data-screen-tab]';
const failures = [];

for (const [size, [width, height]] of Object.entries(sizes)) {
  if (wantSize && wantSize !== size) continue;
  const dir = join(out, size);
  mkdirSync(dir, { recursive: true });
  const { send, js, errors } = await open();
  const metrics = (h) => send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: 1, mobile: size === 'phone' });
  if (size === 'phone') await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const shoot = async (name, full = true) => {
    let h = height;
    if (full) {
      const inner = await js(`(() => { const m = document.querySelector('.main'); if (!m) return 0; const a = document.querySelector('.app'); return ${size === 'phone'} ? Math.max(a.scrollHeight, document.documentElement.scrollHeight) : m.scrollHeight + (innerHeight - m.clientHeight); })()`);
      h = Math.min(4200, Math.max(height, inner));
      if (h !== height) { await metrics(h); await wait(250); }
    }
    // icons and scenes still loading would come out blank
    await js(`Promise.race([new Promise((r) => setTimeout(r, 8000)), Promise.all([...document.images].filter((i) => !i.complete && i.getClientRects().length && i.loading !== 'lazy').map((i) => new Promise((r) => { i.onload = i.onerror = r; })))]).then(() => 1)`);
    await js(`Promise.race([new Promise((r) => setTimeout(r, 8000)), Promise.all([...document.images].filter((i) => i.getClientRects().length && i.loading !== 'lazy').map((i) => i.decode().catch(() => 0)))]).then(() => 1)`);
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(join(dir, `${name}.jpg`), Buffer.from(r.result.data, 'base64'));
    if (h !== height) await metrics(height);
  };
  const overflow = async (name) => {
    const wide = await js(`(() => { const m = document.querySelector('.main'); return m && m.scrollWidth > m.clientWidth + 1 ? m.scrollWidth - m.clientWidth : 0; })()`);
    if (wide) failures.push(`${size} ${name}: scrolls sideways by ${wide}px`);
  };

  await metrics(height);
  await send('Page.navigate', { url });
  for (let i = 0; i < 120 && !(await js('typeof window.scenario === "function" && !!document.querySelector("#root")?.children.length')); i++) await wait(500);
  await wait(1200);
  if (!only.length || only.includes('title')) await shoot('00-title', false);
  await js(`scenario('midGame').then(() => 1)`);
  await wait(800);
  await js(`document.querySelectorAll('.toast').forEach((t) => t.click())`);

  for (const [i, page] of PAGES.entries()) {
    if (only.length && !only.includes(page)) continue;
    const label = `${String(i + 1).padStart(2, '0')}-${page}`;
    if (page === 'greenhouse') continue; // part of Foraging now; the number stays so older sets still line up
    const nav = `document.querySelector('[data-tut="nav-${page}"]') ?? [...document.querySelectorAll('.nav-item')].find((b) => b.textContent.trim() === 'Settings')`;
    try {
      await js(`(${nav}).click()`);
      await wait(700);
      await js(`document.querySelectorAll('.toast').forEach((t) => t.click())`);
      await shoot(label);
      await overflow(label);
      const tabs = await js(`[...document.querySelectorAll('${TABS}')].map((b) => ({ t: b.textContent.trim(), off: b.disabled, on: b.classList.contains('active') || b.getAttribute('aria-selected') === 'true' }))`);
      const seen = new Set();
      for (const [n, t] of tabs.entries()) {
        if (t.off || t.on || seen.has(t.t) || seen.size >= 14) continue;
        seen.add(t.t);
        const clicked = await js(`(() => { const b = [...document.querySelectorAll('${TABS}')].find((x) => x.textContent.trim() === ${JSON.stringify(t.t)}); if (!b) return false; b.click(); return true; })()`);
        if (!clicked) continue;
        await wait(350);
        await shoot(`${label}--${String(n).padStart(2, '0')}-${slug(t.t)}`);
        await overflow(`${label} / ${t.t}`);
      }
    } catch (e) {
      failures.push(`${size} ${label}: ${String(e).slice(0, 200)}`);
    }
  }

  const popup = async (name, before, action, after = '') => {
    if (only.length && !only.includes('popups')) return;
    try {
      if (before) { await js(`(document.querySelector('[data-tut="nav-${before}"]')).click()`); await wait(600); }
      await js(action);
      await wait(600);
      await shoot(`90-popup-${name}`, false);
      if (after) await js(after);
      await wait(200);
    } catch (e) {
      failures.push(`${size} popup ${name}: ${String(e).slice(0, 200)}`);
    }
  };
  // the crafting panel on a magic item, with a Regal Orb pointed at
  const cell = `document.querySelector('.inv-page .inv-main .rar-magic') ?? document.querySelector('.cell.rar-rare')`;
  const regal = `document.querySelector('[data-tut="orb-regal"]')`;
  await popup('item-panel', 'equipment', `(${cell}).click(); new Promise((r) => setTimeout(r, 300)).then(() => { const b = ${regal}; b?.scrollIntoView({ block: 'nearest' }); b?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); })`);
  await popup('journal', 'hideout', `[...document.querySelectorAll('.nav-item')].find((b) => b.textContent.trim() === 'Journal').click()`, `document.querySelector('.journal-dialog .btn').click()`);
  await popup('away', 'hideout', `game.simulateAway(28800000)`, `game.dismissOffline()`);
  await popup('report', 'hideout', `[...document.querySelectorAll('.sidebar button')].find((b) => /report|feedback/i.test(b.textContent)).click()`, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  if (!only.length || only.includes('popups')) {
    await js(`game.exit().then(() => 1)`);
    await wait(700);
    await shoot('95-character-select', false);
  }
  if (errors.length) failures.push(...[...new Set(errors)].map((e) => `${size} script error: ${e}`));
}

chrome.kill();
console.log(failures.length ? failures.join('\n') : 'No problems.');
process.exit(0);
