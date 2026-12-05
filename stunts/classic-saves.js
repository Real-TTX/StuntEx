'use strict';

window.StuntExClassicSaves = (() => {
  const key = 'stunts-1.0-cb3c6468';
  const button = document.getElementById('save-classic');
  const status = document.getElementById('save-status');
  let database, previous = null, revision = 0, conflict = false;

  function report(text, show = false) {
    if (status.textContent === text) return;
    status.textContent = text;
    if (show) document.getElementById('help').open = true;
  }

  function same(a, b) {
    return a === b || (a && b && a.length === b.length && a.every((byte, i) => byte === b[i]));
  }

  async function restore() {
    try {
      database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('stuntex-classic', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('saves');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const record = await new Promise((resolve, reject) => {
        const request = database.transaction('saves').objectStore('saves').get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (record) {
        if (!(record.delta === null || record.delta instanceof Uint8Array) || !Number.isSafeInteger(record.revision) || record.revision < 1) {
          throw new Error('Invalid save');
        }
        previous = record.delta;
        revision = record.revision;
      }
    } catch {
      database?.close();
      database = null;
      report('Der lokale Speicher ist nicht verfügbar. Änderungen aus dieser Sitzung können verloren gehen.', true);
    }
    return previous;
  }

  function write(delta) {
    // Read the revision and write the replacement in one transaction across tabs.
    return new Promise((resolve, reject) => {
      const tx = database.transaction('saves', 'readwrite');
      const store = tx.objectStore('saves');
      const request = store.get(key);
      let next;
      request.onsuccess = () => {
        const current = request.result;
        const currentRevision = current?.revision ?? 0;
        if (currentRevision !== revision) {
          if (same(current?.delta ?? null, delta)) next = currentRevision;
          else conflict = true;
          return;
        }
        next = revision + 1;
        store.put({ revision: next, delta }, key);
      };
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(tx.error);
    });
  }

  function attach(ci) {
    if (!database) return;
    button.disabled = false;
    report(previous ? 'Lokale Spieldaten geladen.' : 'Strecken, Replays und Bestzeiten werden auf diesem Gerät gesichert.');
    let active, failed = false;
    async function save() {
      // Only the cumulative changes, never the base game archive.
      const delta = await ci.persist(true);
      if (same(previous, delta)) return;
      const next = await write(delta);
      if (conflict) {
        button.disabled = true;
        report('Ein anderer Tab hat neue Spieldaten gesichert. Diese Sitzung kann sie nicht überschreiben.', true);
        return;
      }
      revision = next;
      previous = delta;
    }
    function flush(manual = false) {
      const next = (active ?? Promise.resolve()).then(async () => {
        if (conflict) return false;
        try {
          await save();
          if (conflict) return false;
          if (manual || failed) report('Alle Änderungen sind auf diesem Gerät gesichert.');
          failed = false;
          return true;
        } catch {
          failed = true;
          report('Sichern fehlgeschlagen. Prüfe den freien Browserspeicher und versuche es erneut.', true);
          return false;
        }
      });
      active = next;
      return next.finally(() => { if (active === next) active = null; });
    }
    button.addEventListener('click', () => flush(true));
    setInterval(() => { if (!document.hidden) flush(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', () => flush());
    for (const link of document.querySelectorAll('a[data-save-before-leave]')) {
      link.addEventListener('click', async event => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (await flush() || window.confirm('Die aktuellen Spieldaten konnten nicht gesichert werden. Trotzdem verlassen?')) {
          window.location.assign(link.href);
        }
      });
    }
  }

  return { restore, attach };
})();
