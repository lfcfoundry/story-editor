/* The landing page (index.html): no errors, nothing fetched, fits phone and laptop in light and dark, links are well formed and the package pages it names exist.
   Usage: node landing.js [firefox|chromium|webkit]   SHOTS=1 keeps pictures in work/shots. Copyright (c) 2026 LFC Foundry. MIT License. */
const which = process.argv[2] || 'firefox';
const B = require('./engine').pick(which);
const fs = require('fs');
const path = require('path');
const FILE = require('url').pathToFileURL(process.env.QA_LANDING || path.join(__dirname, '..', '..', 'index.html')).href;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await B.launch();
  for (const [name, vp] of [['laptop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 780 }]]) {
    for (const theme of ['light', 'dark']) {
      const ctx = await b.newContext({ viewport: vp, colorScheme: theme });
      const pg = await ctx.newPage();
      const errs = [], reqs = [];
      pg.on('pageerror', e => errs.push(e.message));
      pg.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) reqs.push(r.url()); });
      await pg.goto(FILE);
      /* pictures further down load only when scrolled to: ask for all of them now, then wait */
      await pg.evaluate(() => Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); })));
      const m = await pg.evaluate(() => {
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const h1 = document.querySelector('h1');
        const links = [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'));
        const imgs = [...document.images].map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.alt.length > 10 || !!i.closest('[aria-hidden="true"]') }));
        const exs = [...document.querySelectorAll('.ex')].map(e => ({ art: !!e.querySelector('svg.art[role=img][aria-label]'), shots: e.querySelectorAll('.shots img').length, len: /typical playthrough/.test(e.textContent), play: (e.querySelector('a.btn') || { getAttribute: () => null }).getAttribute('href') }));
        const map = document.querySelector('.mapfig img');
        const cut = [...document.querySelectorAll('.btn,.card,.ex,.chip,.promises li')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
        return { imgs, exs, map: map && map.getAttribute('src'), h1: h1 && h1.textContent, h1vis: h1 && vis(h1), sw: document.documentElement.scrollWidth, iw: innerWidth, links, cut, lang: document.documentElement.lang, title: document.title, h2s: [...document.querySelectorAll('h2')].map(e => e.textContent), btns: [...document.querySelectorAll('.hero .btn')].map(a => [a.textContent, a.getAttribute('href'), vis(a)]) };
      });
      const tag = `${name}, ${theme}`;
      ok(errs.length === 0, `${tag}: no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
      ok(reqs.length === 0, `${tag}: nothing is fetched from the network${reqs.length ? ': ' + reqs.join(' ') : ''}`);
      ok(m.h1 === 'Story Editor' && m.h1vis, `${tag}: the heading shows`);
      ok(m.imgs.length === 12 && m.imgs.every(i => i.ok && i.alt), `${tag}: all 12 pictures load, and those outside the hero strip have alt text: ${m.imgs.filter(i => !i.ok || !i.alt).map(i => i.src).join(' ')}`);
      ok(m.exs.length === 2 && m.exs.every(e => e.art && e.shots === 2 && e.len) && m.exs[0].play === 'examples/the-keepers-light.html' && m.exs[1].play === 'examples/the-drowned-archive.html', `${tag}: both example stories have an illustration, a playthrough length, desktop and phone pictures and a play button`);
      ok(m.map === 'examples/img/story-page-map.png', `${tag}: the Story Page Map picture is there`);
      ok(m.sw <= m.iw, `${tag}: no sideways scroll (${m.sw} in ${m.iw})`);
      ok(m.cut === 0, `${tag}: no card, button or label is cut off (${m.cut})`);
      if (name === 'laptop' && theme === 'light') {
        const root = path.join(__dirname, '..', '..');
        ok(m.lang === 'en-US' && m.title === 'Story Editor - write branching stories that really work', 'page language and title are set');
        ok(m.btns.length === 2 && m.btns.every(x => x[2]) && m.btns[0][1] === 'play/' && m.btns[1][1] === 'examples/the-keepers-light.html', 'the two hero buttons show, the first opens the editor and the second plays the example: ' + JSON.stringify(m.btns));
        ok(m.links.filter(h => /^https:/.test(h)).every(h => /^https:\/\/(lfcfoundry\.github\.io\/|github\.com\/lfcfoundry(\/|$))/.test(h)), 'every web link goes to the project or its pages');
        const rel = m.links.filter(h => !/^https:/.test(h));
        ok(rel.length >= 3 && rel.every(h => /^(play\/|examples\/[a-z.-]+)$/.test(h) && fs.existsSync(path.join(root, h.endsWith('/') ? h + 'index.html' : h))), 'every other link is the editor or an example file that exists: ' + rel.join(' '));
        ok(m.h2s.join('|') === "What it is and how it works|Why it exists|Branching stories break where you can't see|See it|Try an example story|What you can do|Who it helps|Simple promises", 'the sections come in the expected order: ' + m.h2s.join(' | '));
        ok(m.imgs.every(i => fs.existsSync(path.join(root, i.src))), 'every picture file exists in the repo');
        const rd = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
        ok(/\(https:\/\/lfcfoundry\.github\.io\/story-editor\/\)/.test(rd) && !/about\.html/.test(rd), 'the README links to the landing page at its real address');
      }
      if (process.env.SHOTS) await pg.screenshot({ path: path.join(__dirname, 'work', 'shots', `landing-${name}-${theme}.png`), fullPage: true });
      await ctx.close();
    }
  }
  /* the example games open and play: one choice taken, nothing fetched, no errors */
  for (const f of ['the-keepers-light', 'the-drowned-archive']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 } });
    const pg = await ctx.newPage();
    const errs = [], reqs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) reqs.push(r.url()); });
    await pg.goto(require('url').pathToFileURL(path.join(__dirname, '..', '..', 'examples', f + '.html')).href);
    await pg.waitForTimeout(1500);
    const before = await pg.evaluate(() => document.body.innerText.slice(0, 300));
    await pg.click('button >> nth=0');
    await pg.waitForTimeout(500);
    const after = await pg.evaluate(() => document.body.innerText.slice(0, 300));
    ok(errs.length === 0 && reqs.length === 0 && before.length > 40 && before !== after, `example game ${f}: opens, one choice moves the story, no errors, nothing fetched`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
