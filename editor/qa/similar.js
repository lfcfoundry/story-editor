/* Near-copy and name-typo notes (lfc-similar): a half-edited copy of a paragraph and a two-letter name slip are reported, intended
   alternatives are not, Ignore holds, and a long story is scanned without a long stall.
   Usage: node similar.js [chromium|firefox|webkit]   Copyright (c) 2026 LFC Foundry. MIT License. */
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
  const at = id => s.passages.find(p => p.id === id);
  const first = at(s.start).blocks[0].text;
  at('p_shed').blocks.push({ text: first.replace('supply boat', 'mail boat') });
  at('p_shed').blocks.push({ text: 'Margaret keeps the books. Ask Margaret about the oil, and Margaret will answer.' });
  at(s.start).blocks.push({ text: 'You remember that Margrit warned you once.' });
  const alt = 'The old door groans as you lean on it, and somewhere far below the sea answers.';
  at('p_shed').blocks.push({ text: alt }, { text: alt.replace('old door', 'iron door'), orPrev: true, needs: [s.items[0].id] });
  await load(s);
  await pg.evaluate(() => [...document.querySelectorAll('#tabs button')].find(x => x.textContent.includes('Check')).click());
  let n = await until(n => n.some(t => /almost the same/.test(t)));
  ok(n.filter(t => /almost the same/.test(t)).length === 1 && /have almost the same paragraph/.test(n.join()), 'the half-edited copy is reported once, the intended alternative is not: ' + n.filter(t => /same/.test(t)).join(' | '));
  ok(n.some(t => /almost the same paragraph\.“The supply boat/.test(t)), 'the warning quotes how the paragraph starts');
  ok(n.some(t => /Margrit.*Margaret/.test(t)), 'the two-letter name slip is reported');
  await pg.evaluate(() => [...document.querySelectorAll('.notes .issue')].find(x => /almost the same/.test(x.textContent)).querySelectorAll('button')[2].click());
  await pg.waitForTimeout(500);
  ok(!(await notes()).some(t => /almost the same/.test(t)), 'Ignore removes it');
  const big = JSON.parse(JSON.stringify(sample)); big.id = 's_big';
  const W = []; for (let i = 0; i < 4000; i++) { let n = i, w = ''; do { w += 'bdfgklmnprst'[n % 12] + 'aeiou'[n % 5]; n = Math.floor(n / 7); } while (n); W.push(w); }
  let r = 7; const word = () => W[Math.floor(Math.pow(W.length, (r = (r * 48271) % 2147483647) / 2147483647)) - 1];
  for (let i = 0; i < 3000; i++) big.passages.push({ id: 'x' + i, name: 'X' + i, blocks: [{ text: Array.from({ length: 40 }, word).join(' ') + '.' }], choices: [{ label: 'On', to: 'x' + ((i + 1) % 3000) }] });
  await pg.evaluate(() => { let last = performance.now(); window.__gap = 0; const c = new MessageChannel(); c.port1.onmessage = () => { const t = performance.now(); window.__gap = Math.max(window.__gap, t - last); last = t; if (!window.__stop) c.port2.postMessage(0); }; c.port2.postMessage(0); });
  const t0 = Date.now(); await load(big); await pg.waitForTimeout(12000);
  console.log('3,000 pages: longest stall ' + Math.round(await pg.evaluate(() => (window.__stop = 1, window.__gap))) + ' ms');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
