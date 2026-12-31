/* ============================================================================
   SAVEKIT-DURABLE: the crash-safe copy from save-kit 2.9.0 (JS-modules, modules/save-kit/save-kit.js as merged, the "durable" part), copied
   unchanged so the editor and the games share one tested code path. SaveKit.durableCopy(name) -> { newer(seq), next(seq), write(text, seq), flushed() }:
   each text is also put in IndexedDB with durability 'strict' (on disk before the browser says done), newest only; newer(seq) answers with
   the copy that was there when the page opened, if its seq is higher and its text is whole. Used by ui1-state.js (safeCopy).
   Copyright (c) 2026 LFC Foundry. MIT License.
   ============================================================================ */
const SaveKitDurable = (function () {
  'use strict';
  function isNum(v) { return typeof v === 'number' && isFinite(v) && v >= 0; }
  // ---- durable mirror (IndexedDB copy of create()'s saves) ----
  // Each save is also put in IndexedDB with durability 'strict' (written through to disk before the browser says done), newest only:
  // while one write runs, later saves wait and only the newest is written. The record already there is read before any write (since 2.9.0 a read
  // that failed is tried again at the next write, and nothing is written until one works), then gate(job) says whether this save may replace it.
  function durableMirror(name, given, gate, stored) {
    var idb = given !== undefined ? given : typeof indexedDB !== 'undefined' ? indexedDB : null, dbp = null, busy = false, pend = null, waiters = [], boot = null;
    var m = { state: 0, rec: null, look: look, write: write, swap: swap, drop: function () { pend = null; }, flushed: flushed };   // state: 0 not answered yet, 1 read (rec: what was there, null for nothing), 2 could not be read
    function db() {
      if (!dbp) dbp = new Promise(function (ok) {
        if (!idb) { ok(null); return; }
        try {
          var rq = idb.open(name, 1);
          rq.onupgradeneeded = function () { rq.result.createObjectStore('slots'); };
          rq.onsuccess = function () { var d = rq.result; d.onversionchange = d.onclose = function () { try { d.close(); } catch (e) {} dbp = null; }; ok(d); };
          rq.onerror = rq.onblocked = function () { dbp = null; ok(null); };
        } catch (e) { dbp = null; ok(null); }
      });
      return dbp;
    }
    // -> Promise<boolean>: was the copy read? One read is enough; a failed one is done again.
    function look() {
      if (boot && m.state !== 2) return boot;
      m.state = 0;
      boot = db().then(function (d) {
        return new Promise(function (ok) {
          if (!d) { ok(false); return; }
          try { var rq = d.transaction('slots', 'readonly').objectStore('slots').get('main'); rq.onsuccess = function () { m.rec = rq.result || null; ok(true); }; rq.onerror = function () { ok(false); }; } catch (e) { ok(false); }
        });
      }).then(function (r) { m.state = r ? 1 : 2; return r; });
      return boot;
    }
    function done(r) { var w = waiters; waiters = []; for (var i = 0; i < w.length; i++) w[i](r); }
    function run() {
      if (busy || !pend) return;
      busy = true;
      look().then(function (r) {
        var ok = r && !!pend && gate(pend), job = pend;   // gate() may swap the waiting text
        pend = null;
        return ok ? db().then(function (d) { return put(d, job); }) : false;
      }).then(null, function () { return false; }).then(function (r) { busy = false; if (pend) run(); else done(r); });
    }
    function put(d, job) {
      return new Promise(function (ok) {
        if (!d) { ok(false); return; }
        try {
          var t = d.transaction('slots', 'readwrite', { durability: 'strict' });
          t.objectStore('slots').put(job, 'main');
          t.oncomplete = function () { stored(job); ok(true); }; t.onerror = t.onabort = function () { ok(false); };
        } catch (e) { ok(false); }
      });
    }
    function write(t, at) { pend = { t: t, n: t.length, at: at }; run(); }
    function swap(a, b) { if (pend && pend.t === a) { pend.t = b; pend.n = b.length; } }
    function flushed() { return !busy && !pend ? Promise.resolve(true) : new Promise(function (ok) { waiters.push(ok); }); }
    look();
    return m;
  }
  function whole(r) { return !!r && typeof r.t === 'string' && r.t.length === r.n; }
  // durableCopy(name, { indexedDB }) -> { newer(seq), next(seq), write(text, seq), flushed(), readFailed() }: the same strict IndexedDB copy for any text
  // (an app with its own save format and checks). write() never throws and keeps only the newest waiting text; it never puts a lower seq over a higher one.
  // newer(seq) -> Promise<{ text, seq, fork } or null>: the copy that was there when this page opened, when its seq is above the given one (the seq of what
  // the app loaded) and its text is whole; fork: true (else missing) when the app's own text was also changed since the two parted. next(seq), since 2.9.0: the number for the next
  // save, given the number of what the app holds now. It goes up a whole step only once the copy was read and is not newer; until then it stays half a step
  // up, so saves made without seeing the copy can never look newer than it, whatever the clock says and however many there are.
  function durableCopy(name, o) {
    var base = null, first = null, handed = false;
    var m = durableMirror(String(name || 'save-kit-durable'), o && 'indexedDB' in o ? o.indexedDB : undefined, function (job) {
      var r = m.rec;
      if (!first) first = r;
      if (!whole(r) || !isNum(r.at)) return true;
      return job.at >= r.at && (handed || base === null || r.at <= base);
    }, function (job) { m.rec = job; handed = true; });
    return {
      write: function (text, seq) { if (typeof text === 'string' && isNum(seq)) m.write(text, seq); },
      next: function (seq) {
        var r = m.rec, n = isNum(seq) ? Math.floor(seq) : 0;
        return m.state !== 1 || (whole(r) && isNum(r.at) && r.at > (isNum(seq) ? seq : -1)) ? n + 0.5 : Math.max(Date.now(), n + 1);
      },
      newer: function (seq) {
        if (base === null) base = isNum(seq) ? seq : -Infinity;
        return m.look().then(function (ok) {
          var r = first || (first = m.rec);
          if (!ok || !whole(r) || !isNum(r.at) || r.at <= (isNum(seq) ? seq : -Infinity)) return null;
          handed = true;
          return isNum(seq) && seq !== Math.floor(seq) ? { text: r.t, seq: r.at, fork: true } : { text: r.t, seq: r.at };
        }, function () { return null; });
      },
      readFailed: function () { return m.state === 2; },
      flushed: m.flushed
    };
  }
  return { durableCopy: durableCopy };
})();
