/* The reader window: the second window opens from the button, follows typing and page changes, keeps a reader's answers, keeps nothing of
   its own, and is not offered on a phone. The editor is opened straight from disk (WebKitGTK goes through the qa-kit's local server).
   Usage: node reader.js [chromium|firefox|webkit]   Copyright (c) 2026 LFC Foundry. MIT License. */
const which = process.argv[2] || 'firefox'; const B = require('./engine').pick(which);
const fs = require('fs');
const EDITOR = require('url').pathToFileURL(process.env.QA_EDITOR || require('path').join(__dirname, '..', 'story-editor.html')).href;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sample = JSON.parse(fs.readFileSync(__dirname + '/fixtures/sample.story.json', 'utf8'));
const SETTINGS = JSON.stringify({ chosen: true, remember: true, advanced: { write: true, map: true, items: true, game: true } });
/* what the window shows, read through the editor: opening a window by the same name hands back the one that is already there */
const win = (pg, expr) => pg.evaluate(`(() => { const w = window.open('', 'story-editor-reader'); const d = w.document; return (${expr}); })()`);
const shows = async (pg, expr) => { for (let i = 0; i < 100; i++) { if (await win(pg, expr)) return true; await pg.waitForTimeout(50); } return false; };
const text = "(d.getElementById('game') || {}).textContent || ''";
(async () => {
  const b = await B.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-US' });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(EDITOR); await pg.evaluate(s => localStorage.setItem('story-editor-v1-settings', s), SETTINGS); await pg.goto(EDITOR);
  await pg.waitForFunction(() => window.__editor && !document.getElementById('splash'), null, { timeout: 20000 });
  const load = s => pg.evaluate(t => window.__editor.loadText(t, 'x.story.json'), JSON.stringify(s));
  const clear = async () => { await pg.waitForTimeout(400); const t = await pg.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => { const s = d.innerText; const k = [...d.querySelectorAll('button')].find(x => x.textContent === 'Open it'); if (k) k.click(); else d.close(); return s; }).join(' | ')); if (t) console.log('closed: ' + t.replace(/\s+/g, ' ').slice(0, 200)); };
  await clear(); await load(sample); await clear(); await pg.waitForSelector('.readerbtn');

  /* a pop-up blocker */
  await pg.evaluate(() => { window.__open = window.open; window.open = () => null; });
  await pg.click('.readerbtn');
  ok(/blocked the window/.test(await pg.evaluate(() => document.querySelector('dialog[open]')?.innerText || '')), 'a blocked window is said in plain words');
  await pg.evaluate(() => { window.open = window.__open; document.querySelector('dialog[open]').close(); });

  await pg.click('.readerbtn');
  ok(await shows(pg, "!!d.querySelector('.kl')"), 'the button opens the window and the story shows in it');
  const area = '#main textarea';
  await pg.click(area); await pg.keyboard.press('End'); await pg.keyboard.type(' Zebra quill');
  ok(await shows(pg, `(${text}).includes('Zebra quill')`), 'typed words appear in the window');
  ok(await pg.evaluate(() => document.activeElement.tagName === 'TEXTAREA'), 'the typing stays in the editor');
  /* another page: by its id, as the page list does */
  const pages = await pg.evaluate(() => window.__editor.project.passages.map(p => ({ id: p.id, h: p.heading, t: p.blocks[0]?.text || '' })));
  const other = pages.find(p => p.id === 'p_shed');
  const openPage = async p => { const h = p.id === 'p_shed' ? 'Shed' : 'Start'; await pg.evaluate(h => { [...document.querySelectorAll('#pages .nm')].find(x => x.textContent === h).click(); }, h); };
  await openPage(other);
  ok(await shows(pg, `(${text}).includes(${JSON.stringify(other.t.slice(0, 20))})`), 'the window follows to the page being written');
  await win(pg, "d.getElementById('fol').click()");
  await openPage(pages[0]); await pg.waitForTimeout(300);
  ok((await win(pg, text)).includes(other.t.slice(0, 20)), 'with the box unticked the reader stays put');
  await win(pg, "d.getElementById('fol').click()");

  /* questions asked before page one */
  const asked = JSON.parse(JSON.stringify(sample)); asked.id = 's_reader_q';
  asked.items.push({ id: 'st_a', name: 'Sailor', kind: 'state' }, { id: 'st_b', name: 'Miller', kind: 'state' });
  asked.givens = [{ id: 'g1', question: 'Who are you?', options: ['st_a', 'st_b'] }];
  asked.passages.find(p => p.id === asked.start).blocks.push({ text: 'Only the miller sees this.', needs: ['st_b'] });
  await load(asked); await clear();
  ok(await shows(pg, `(${text}).includes('Who are you?')`), 'a story with an opening question asks it');
  await pg.click(area); await pg.keyboard.press('End'); await pg.keyboard.type(' ibis'); await pg.waitForTimeout(300);
  ok((await win(pg, text)).includes('Who are you?'), 'typing leaves the question waiting');
  await win(pg, "[...d.querySelectorAll('.kl-choices button')].find(x => x.textContent === 'Miller').click()");
  ok(await shows(pg, `(${text}).includes('Only the miller sees this.') && (${text}).includes('ibis')`), 'the answer is used');
  await pg.click(area); await pg.keyboard.press('End'); await pg.keyboard.type(' egret');
  ok(await shows(pg, `(${text}).includes('egret') && (${text}).includes('Only the miller sees this.')`), 'the answer holds while the text changes');

  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => { const x = document.querySelector('.readerbtn'); return !x || getComputedStyle(x).display === 'none'; }), 'a phone-sized screen gets no button');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
