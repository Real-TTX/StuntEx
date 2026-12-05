// MatGame supplies the surrounding page. The HD renderer, worker and game file
// decoder are shared with the standalone build.
'use strict';

(async function () {
  const setup = document.getElementById('setup');
  const status = document.getElementById('status');
  const start = document.getElementById('start');
  const zip = document.getElementById('zip');
  const folder = document.getElementById('folder');
  const chooseZip = document.getElementById('choose-zip');
  const chooseFolder = document.getElementById('choose-folder');
  const serverMode = new URLSearchParams(location.search).get('server') === '1';
  let game = null;
  self.stuntsBuild = '__BUILD__';

  function setBusy(busy) {
    chooseZip.disabled = chooseFolder.disabled = start.disabled = busy;
  }

  async function prepare(files) {
    if (!StuntsSetup.complete(files)) {
      throw new Error(serverMode
        ? 'Im Serverarchiv fehlen Spieldateien von Stunts 1.1.'
        : 'Die Spieldateien sind unvollständig. Wähle den gesamten Ordner von Stunts 1.1 oder ein ZIP mit seinem Inhalt.');
    }
    const code = await StuntsBoot.code(files);
    game = { files, code };
    start.hidden = false;
  }

  async function importGame(input) {
    if (!input.files.length) return;
    setBusy(true);
    status.textContent = 'Spieldateien werden gelesen und geprüft …';
    try {
      const files = await StuntsSetup.collect(input.files);
      await prepare(files);
      try {
        await StuntsSetup.store(files);
        status.textContent = 'Spiel bereit. Deine Kopie ist in diesem Browser gespeichert.';
      } catch {
        status.textContent = 'Spiel bereit. Der Browser konnte die Dateien nur für diese Sitzung laden.';
      }
      start.disabled = false;
      start.focus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      input.value = '';
      setBusy(false);
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = resolve;
      script.onerror = () => reject(new Error('Eine Spieldatei konnte nicht geladen werden. Bitte lade die Seite neu.'));
      script.src = src;
      document.body.append(script);
    });
  }

  async function startGame() {
    if (!game) return;
    setBusy(true);
    status.textContent = 'Spiel startet …';
    window.stuntsBoot = game;
    try {
      // Classic script runtime exceptions also fire "load" on the script element.
      // Surface a WebGL or startup failure before removing the welcome screen.
      let startupError;
      const captureError = event => { startupError = event.error || new Error(event.message); };
      window.addEventListener('error', captureError);
      try {
        for (const src of [game.code.url, 'main.js', 'qol.js']) {
          await loadScript(src);
          if (startupError) throw startupError;
        }
      } finally {
        window.removeEventListener('error', captureError);
      }
      setup.remove();
    } catch (error) {
      status.textContent = 'Start fehlgeschlagen. ' + error.message;
      const retry = document.createElement('a');
      retry.href = location.href;
      retry.className = 'portal';
      retry.textContent = 'Seite neu laden';
      status.after(retry);
    }
  }
  start.onclick = startGame;

  if (serverMode) {
    document.getElementById('source-info').textContent = 'Dieser MatGame-Server stellt Stunts 1.1 für den HD-Modus bereit.';
    document.getElementById('import-actions').hidden = true;
    document.getElementById('local-copy').hidden = false;
  }

  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    status.textContent = 'Der HD-Import benötigt HTTPS oder localhost und einen Browser mit Unterstützung für geteilten Speicher.';
    return;
  }
  chooseFolder.hidden = !('webkitdirectory' in folder);
  chooseZip.onclick = () => zip.click();
  chooseFolder.onclick = () => folder.click();
  zip.onchange = () => importGame(zip);
  folder.onchange = () => importGame(folder);

  let stopped;
  try {
    stopped = sessionStorage.getItem('stunts-stopped');
    sessionStorage.removeItem('stunts-stopped');
  } catch { /* The game can also run without session storage. */ }

  if (serverMode) {
    if (stopped) {
      status.textContent = 'Das Spiel wurde beendet. ' + stopped;
      return;
    }
    status.textContent = 'Serverkopie wird geladen und geprüft …';
    try {
      const response = await fetch('server/stunts11.zip');
      if (!response.ok) throw new Error('Das Spielarchiv ist auf diesem Server nicht verfügbar.');
      const file = new File([await response.blob()], 'stunts11.zip');
      await prepare(await StuntsSetup.collect([file]));
      await startGame();
    } catch (error) {
      const reason = error.message.includes('not the Stunts 1.1')
        ? 'Die Prüfsumme passt nicht zur unterstützten Brøderbund-Version 1.1.'
        : error.message;
      status.textContent = 'Die Serverkopie konnte nicht gestartet werden. ' + reason;
    }
    return;
  }

  try {
    const saved = await StuntsSetup.load();
    if (saved) {
      status.textContent = 'Gespeicherte Spieldateien werden geprüft …';
      await prepare(saved);
      status.textContent = 'Deine gespeicherte Kopie ist spielbereit.';
    }
    if (stopped) {
      status.textContent = 'Das Spiel wurde beendet. ' + stopped;
    }
  } catch (error) {
    status.textContent = error.message;
  }
  setBusy(false);
})();
