/* ----- the reader window -----
   The story as a reader sees it, in a second window beside the editor or on a second screen. The editor stays the only one that saves: the
   window is sent what changed, stays on its page with what the reader holds, and keeps nothing itself. A change to page text sends only the
   pages edited, so typing costs the same in a long story as in a short one. Other changes send the whole story, and when that is slow (a very
   long story) it waits for a pause in the typing. Closing the editor closes the window. */
let readerWin = null,
  readerTimer = 0,
  readerFrame = 0,
  readerAt = '', // the page last followed
  readerVer = -1, // the story version already noted
  readerAll = true, // the whole story is due
  readerCost = 0, // ms the last whole-story send took, the window's redraw included
  readerT0 = 0;
const readerPages = new Set();

/** The script of the window itself. It runs after the game's own code, which gives it klPlayer. */
const READER_JS = `const root=document.getElementById('game'),fol=document.getElementById('fol'),css=document.getElementById('gcss');
let story=null,at='',fl=null,test={},mine={},tj='{}',drawn='';
const has=id=>story.passages.some(p=>p.id===id);
const draw=()=>{const y=scrollY;root.textContent='';const o={persist:false,startId:at,givens:Object.assign({},mine,test),flags:fl||undefined,exact:!!fl};
o.onPage=(id,f)=>{at=id;fl=Object.assign({},f);(story.givens||[]).forEach(g=>{const a=g.options.find(x=>f[x]);if(a)mine[g.id]=a});o.startId=o.flags=undefined;o.exact=false;o.givens=test};
klPlayer(root,story,o);drawn=JSON.stringify([story.id,story.start,story.givens]);scrollTo(0,y)};
addEventListener('message',e=>{const m=e.data;if(e.source!==opener||!m||!m.reader)return;let dirty=false;
if(m.story){story=m.story;dirty=true}
if(m.css!==undefined)css.textContent=m.css;
if(!story)return;
/* another story, or other opening questions: nothing the reader held carries over */
const sig=JSON.stringify([story.id,story.start,story.givens]);if(sig!==drawn){at='';fl=null;mine={}}
for(const p of m.pages||[]){const i=story.passages.findIndex(q=>q.id===p.id);if(i<0)return opener.postMessage({readerAll:1},'*');const q=story.passages[i];Object.keys(q).forEach(k=>delete q[k]);Object.assign(q,p);dirty=true} // in place: the player holds these objects
const t=JSON.stringify(m.givens);if(t!==tj){tj=t;test=m.givens;fl=null;dirty=true}
let moved=false;if(m.page&&fol.checked&&has(m.page)&&m.page!==at){at=m.page;fl=null;moved=dirty=true}
if(at&&!has(at)){at='';fl=null;dirty=true}
/* a reader still answering the opening questions keeps those answers while the text changes */
if(dirty&&!moved&&!m.story&&root.querySelector('.kl-ask')&&drawn===sig)dirty=false;
if(dirty){if(!at)at=story.start;draw()}
opener.postMessage({readerShown:1},'*')});
opener.postMessage({readerAll:1},'*');`;

/** Opens the window (or brings it forward). Pop-up blockers allow it because it is opened by the press itself. */
function readerOpen() {
  if (readerWin && !readerWin.closed) return readerWin.focus();
  const a = gameAssets();
  const all = Object.keys(a.parts.js.feats);
  let w = null;
  try {
    w = window.open('', 'story-editor-reader', 'popup,width=460,height=760');
    if (w) w.document.open();
  } catch (e) {
    logError('reader window', e); // a leftover window the browser will not let this page write to
    w = null;
  }
  if (!w) return info('The browser blocked the window', ['Allow pop-up windows for this page, then press Reader window again.']);
  readerWin = w;
  readerAt = '';
  readerAll = true;
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reader window</title><style>html,body{margin:0}.strip{font:14px system-ui,sans-serif;padding:8px 14px;border-bottom:1px solid #8886}${a.fonts}</style><style id="gcss">${gameCss(a.parts.css, all, cleanGame(project.game))}</style></head><body><div class="strip"><label><input type="checkbox" id="fol" checked> Follow the page I am writing</label></div><div id="game"></div><script>(()=>{${a.parts.js.head}
${all.map(n => a.parts.js.feats[n]).join('\n')}
${READER_JS}})()<\/script></body></html>`);
  w.document.close();
}

/** Called after an edit: `page` when only that page changed, nothing when anything else may have. */
function readerEdit(page) {
  if (!readerWin) return;
  if (page) readerPages.add(page);
  else readerAll = true;
  readerVer = curVer;
  readerSoon();
}

/** Sends what is due, at most once per frame, and only while the window is open. */
function readerSoon() {
  if (!readerWin) return;
  if (readerWin.closed) return void (readerWin = null);
  if ((readerAll || curVer !== readerVer) && readerCost > 8) {
    clearTimeout(readerTimer); // slow to send whole: wait for a pause
    readerTimer = setTimeout(readerSend, Math.min(2000, readerCost * 10));
  } else if (!readerFrame) readerFrame = requestAnimationFrame(readerSend);
}

function readerSend() {
  clearTimeout(readerTimer);
  cancelAnimationFrame(readerFrame);
  readerFrame = 0;
  if (!readerWin || readerWin.closed) return void (readerWin = null);
  const m = { reader: 1, page: selId === readerAt ? '' : selId, givens: Object.assign({}, sessionGivens) };
  readerT0 = 0;
  if (readerAll || curVer !== readerVer || (readerPages.size && project.langs?.length)) {
    const a = gameAssets();
    readerT0 = performance.now();
    m.story = exportStory(project);
    m.css = gameCss(a.parts.css, Object.keys(a.parts.js.feats), cleanGame(project.game));
  } else if (readerPages.size) m.pages = exportStory({ ...project, passages: [...readerPages] }).passages;
  readerAll = false;
  readerPages.clear();
  readerVer = curVer;
  readerAt = selId;
  readerWin.postMessage(m, '*'); // '*': a page opened from disk has no address to name
}

window.addEventListener('message', e => {
  if (!readerWin || e.source !== readerWin || !e.data) return;
  if (e.data.readerAll) {
    readerAll = true;
    readerSend();
  } else if (e.data.readerShown && readerT0) {
    readerCost = performance.now() - readerT0;
    readerT0 = 0;
  }
});
window.addEventListener('pagehide', () => readerWin && readerWin.close());
