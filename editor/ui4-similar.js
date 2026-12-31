/* ----- near-copies (lfc-similar) -----
   Paragraphs anywhere in the story, and choices on one page, that are almost the same: usually a paragraph pasted and half edited. Worked out
   in short slices after the writing notes, so typing never waits, and added to the notes when done. Alternatives (a paragraph shown only with
   or without an item, or in place of the one before) are meant to be alike, so two on the same page are left alone. */
const COPY_MIN = 75, // how alike two paragraphs must be, of 100
  COPY_WORDS = 8; // shorter lines repeat on purpose
let copyNotes = [],
  copyFor = null, // the story the notes belong to
  copyRun = null; // the scan under way

/** A short key for a pair of texts, so Ignore holds until either text changes. */
function copyKey(a, b) {
  let n = 2166136261;
  const t = a < b ? `${a}\n${b}` : `${b}\n${a}`;
  for (let i = 0; i < t.length; i++) n = Math.imul(n ^ t.charCodeAt(i), 16777619);
  return `copy|${(n >>> 0).toString(36)}`;
}

/** The opening words of a paragraph, cut at a word, for the note to quote. */
function copyStart(text) {
  const t = text.replace(/\s+/g, ' ');
  return t.length <= 70 ? `“${t}”` : `“${t.slice(0, 71).replace(/ [^ ]*$/, '')}…”`;
}

/** The notes as they are now; starts a new scan if the story has changed since. */
function copyNotesNow() {
  if (copyFor !== cur) copyScan(cur);
  return copyNotes.filter(x => !prefs.writingIgnore.includes(x.key) && byId(x.pid));
}

async function copyScan(story) {
  if (copyRun && copyRun.story === story) return;
  if (copyRun) copyRun.stop.abort();
  const run = (copyRun = { story, stop: new AbortController() });
  const paras = [];
  const found = [];
  const named = p => `“${pname(p)}”`;
  let since = performance.now();
  for (const p of project.passages) {
    if (performance.now() - since > 6) {
      await new Promise(r => setTimeout(r, 0)); // give the typing a turn
      if (run !== copyRun) return;
      since = performance.now();
    }
    for (const b of p.blocks || []) {
      const text = String(b.text || '').trim();
      if (text.split(/\s+/).length >= COPY_WORDS) paras.push({ p, text, alt: !!(b.orPrev || b.needs?.length || b.forbid?.length) });
    }
    const labels = (p.choices || []).map(c => String(c.label || '').trim());
    for (const m of LfcSimilar.near(labels, { min: COPY_MIN })) {
      const a = labels[m.a],
        b = labels[m.b];
      if (a && a.toLowerCase() !== b.toLowerCase() && alikeKey(a).join(' ') !== alikeKey(b).join(' '))
        found.push({ pid: p.id, kind: 'copy', key: copyKey(a, b), msg: `On ${named(p)} two choices are almost the same: “${a}” and “${b}”.` });
    }
  }
  /* a story of endlessly repeated wording could take minutes: stop after 8 seconds and say so (5 until the search began to leave room for every picture, which makes it take a little longer) */
  let pairs = [],
    slow = false;
  const limit = setTimeout(() => {
    slow = true;
    run.stop.abort();
  }, 8000);
  try {
    pairs = await LfcSimilar.nearSoon(
      paras.map(x => x.text),
      { min: COPY_MIN, signal: run.stop.signal }
    );
  } catch (e) {
    if (!slow) {
      if (!run.stop.signal.aborted) logError('near-copies', e);
      return;
    }
    found.push({ pid: project.start, kind: 'copy', key: 'copy|slow', msg: 'This story repeats so much wording that its paragraphs were not all compared.' });
  } finally {
    clearTimeout(limit);
  }
  if (run !== copyRun) return;
  for (const m of pairs) {
    const a = paras[m.a],
      b = paras[m.b];
    if (a.p === b.p && (a.alt || b.alt)) continue;
    const msg = a.p === b.p ? `${named(a.p)} has two paragraphs that are almost the same.` : `${named(a.p)} and ${named(b.p)} have almost the same paragraph.`;
    found.push({ pid: a.p.id, pid2: a.p === b.p ? null : b.p.id, kind: 'copy', key: copyKey(a.text, b.text), msg, quote: copyStart(a.text) });
  }
  const before = copyNotes.map(x => x.msg).join('\n');
  copyNotes = found;
  copyFor = story;
  copyRun = null;
  if (story !== cur || before === found.map(x => x.msg).join('\n')) {
    if (writingFor === cur) writingFor = ''; // the next look merges them in
    return;
  }
  writingFor = '';
  renderTopSoon();
  if (view === 'check') renderMain();
}
