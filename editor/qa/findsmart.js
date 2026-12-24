/* Find and replace with close spellings and patterns (lfc-regex): matches are listed before anything changes, a spelling can be
   unticked, $1 works, a bad pattern is explained, and a long story stays usable.
   Usage: node findsmart.js [chromium|firefox|webkit]   Copyright (c) 2026 LFC Foundry. MIT License. */
const which = process.argv[2] || 'firefox'; const B = require('./engine').pick(which);
const fs = require('fs');
const EDITOR = require('url').pathToFileURL(process.env.QA_EDITOR || require('path').join(__dirname, '..', 'story-editor.html')).href;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sample = JSON.parse(fs.readFileSync(__dirname + '/fixtures/sample.story.json', 'utf8'));
const SETTINGS = JSON.stringify({ chosen: true, remember: true, advanced: { write: true, map: true, items: true, game: true } });
(async () => {
  const b = await B.launch(); const errs = [];
  const pg = await (await b.newContext({ viewport: { width: 1200, height: 850 }, locale: 'en-US' })).newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(EDITOR); await pg.evaluate(s => localStorage.setItem('story-editor-v1-settings', s), SETTINGS); await pg.goto(EDITOR);
  await pg.waitForFunction(() => window.__editor && !document.getElementById('splash'), null, { timeout: 20000 });
  const load = async s => { await pg.evaluate(t => window.__editor.loadText(t, 'x.story.json'), JSON.stringify(s)); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const k = [...document.querySelectorAll('dialog[open] button')].find(x => x.textContent === 'Open it'); if (k) k.click(); }); };
  const notes = () => pg.evaluate(() => [...document.querySelectorAll('.notes .issue .t')].map(x => x.textContent));
  const until = async f => { for (let i = 0; i < 100; i++) { const n = await notes(); if (f(n)) return n; await pg.waitForTimeout(100); } return notes(); };
  await load(sample); await pg.evaluate(() => [...document.querySelectorAll('#tabs button')].find(x => x.textContent.includes('Check')).click()); await pg.waitForTimeout(3000);
  ok(!(await notes()).some(t => /almost the same/.test(t)), 'the built-in example story raises no near-copy warning: ' + (await notes()).filter(t => /almost the same/.test(t)).join(' | '));
  const s = JSON.parse(JSON.stringify(sample));
  const S = JSON.parse(JSON.stringify(sample));
  const start = () => S.passages.find(p => p.id === S.start);
  start().blocks.push({ text: 'Margaret Holloway keeps the oil. Ask Margret, or MARGARAT, never the Margarets. Zoë has 12 coins and 1 coin. ' + 'a'.repeat(60) + '!' });
  await load(S);
  
  const text = () => pg.evaluate(() => window.__editor.project.passages.map(p => p.blocks.map(b => b.text).join(' ')).join(' '));
  const F = 'dialog.finder ';
  const open = async () => { await pg.keyboard.press('Control+Shift+F'); await pg.waitForSelector(F); };
  const type = async q => { await pg.fill(F + 'input[aria-label="Find"]', q); await pg.waitForTimeout(250); };
  const said = () => pg.evaluate(() => document.querySelector('dialog.finder [aria-live]').textContent);
  const chips = () => pg.evaluate(() => [...document.querySelectorAll('.findwords label')].map(x => x.textContent));
  await open(); await type('Margaret'); ok(/^2 matches/.test(await said()) && !(await chips()).length, 'plain search is unchanged: ' + await said());
  await pg.check(F + 'input[data-k="near"]'); await pg.waitForTimeout(400);
  const c = await chips(); ok(['Margret (1)', 'MARGARAT (1)', 'Margarets (1)'].every(x => c.includes(x)), 'each spelling is listed before replacing: ' + c.join(', '));
  await pg.evaluate(() => [...document.querySelectorAll('.findwords label')].find(x => x.textContent.startsWith('Margarets')).querySelector('input').click()); await pg.waitForTimeout(200);
  if (process.env.SHOT) { await pg.screenshot({ path: process.env.SHOT }); }
  await pg.fill(F + 'input[aria-label="Replace with"]', 'judith'); await pg.click(F + 'button:has-text("Replace all")'); await pg.waitForTimeout(300);
  let t = await text(); ok(t.includes('Ask Judith, or JUDITH, never the Margarets.') && t.includes('Judith Holloway'), 'close spellings replaced in the same capitals, the unticked one kept');
  await pg.check(F + 'input[data-k="pattern"]'); ok(!(await pg.isChecked(F + 'input[data-k="near"]')), 'patterns and close spellings are one or the other');
  await type('(\\d+) coins?'); ok(/^2 matches/.test(await said()), 'a pattern finds both: ' + await said());
  await pg.fill(F + 'input[aria-label="Replace with"]', '$1 shells'); await pg.click(F + 'button:has-text("Replace all")'); await pg.waitForTimeout(300);
  t = await text(); ok(t.includes('12 shells and 1 shells'), '$1 keeps what the brackets found');
  await type('('); ok(/cannot be used/.test(await said()), 'a mistake is explained: ' + await said());
  let at = Date.now(); await type('(a+)+$'); ok(Date.now() - at < 4000, 'a pattern that would freeze the browser answers: ' + await said());
  await pg.keyboard.press('Escape');
  const big = JSON.parse(JSON.stringify(sample)); const one = big.passages.find(p => p.id === big.start);
  for (let i = 0; i < 3000; i++) big.passages.push({ ...one, id: 'x' + i, name: 'Room ' + i });
  await load(big); await pg.waitForTimeout(2000); await open();
  for (const [k, q] of [['', 'keeper'], ['near', 'keeper'], ['pattern', 'kee+per\\w*']]) {
    for (const b of ['near', 'pattern']) { if ((await pg.isChecked(F + `input[data-k="${b}"]`)) !== (b === k)) await pg.click(F + `input[data-k="${b}"]`); }
    const ms = await pg.evaluate(q => { const i = document.querySelector('dialog.finder input[aria-label="Find"]'); i.value = q; const a = performance.now(); i.dispatchEvent(new Event('input')); return Math.round(performance.now() - a); }, q);
    console.log('3,000 pages, ' + (k || 'plain') + ' search: ' + ms + ' ms, ' + await said());
  }
  ok(!errs.length, 'no page errors: ' + errs.join(' | ')); await b.close(); process.exit(fails ? 1 : 0);
})();
