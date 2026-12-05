'use strict';

(async function () {
  const game = document.getElementById('game');
  const loading = document.getElementById('loading');
  const message = document.getElementById('message');
  const recovery = document.getElementById('recovery');
  const help = document.getElementById('help');
  const controls = document.getElementById('controls');
  const archive = 'https://js-dos.com/cdn/upload/Stunts-@stunts.zip';
  const emulator = 'https://cdn.jsdelivr.net/npm/js-dos@8.5.4/dist/emulators/';
  const config = ['[cpu]', 'cycles=fixed 12000', '[autoexec]', '@echo off', 'mount c .', 'c:', 'STUNTS.COM'].join('\n');

  function enableControls(ci) {
    const pressed = new Map();
    const form = document.getElementById('dos-input');
    const input = document.getElementById('dos-text');
    form.hidden = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const text = input.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
      if (!text) return;
      input.value = '';
      input.blur();
      help.open = false;
      for (const letter of text) {
        ci.simulateKeyPress(letter.charCodeAt(0));
        await new Promise(resolve => setTimeout(resolve, 55));
      }
      ci.simulateKeyPress(257);
    });
    controls.addEventListener('pointerdown', event => {
      const button = event.target.closest('button');
      if (!button) return;
      event.preventDefault();
      const key = Number(button.dataset.key);
      button.setPointerCapture(event.pointerId);
      pressed.set(event.pointerId, key);
      ci.sendKeyEvent(key, true);
    });
    controls.addEventListener('lostpointercapture', event => {
      const key = pressed.get(event.pointerId);
      pressed.delete(event.pointerId);
      if (key !== undefined && !Array.from(pressed.values()).includes(key)) ci.sendKeyEvent(key, false);
    });
    window.addEventListener('blur', () => {
      for (const key of pressed.values()) ci.sendKeyEvent(key, false);
      pressed.clear();
    });
    controls.hidden = false;
  }

  function showError(text) {
    loading.hidden = false;
    message.textContent = text;
    recovery.hidden = false;
  }

  const timer = setTimeout(() => {
    showError('Der Start dauert länger als erwartet. Du kannst weiter warten oder es erneut versuchen.');
  }, 30000);

  try {
    if (typeof Dos !== 'function') throw new Error('Der DOS-Player konnte nicht geladen werden.');
    const response = await fetch(archive, {
      credentials: 'omit',
      integrity: 'sha256-yzxkaM4c7cEgbYfQCvlJQDfLNq2RNCr7AOg7CqvxOnA='
    });
    if (!response.ok) throw new Error('Die Stunts-Demo ist gerade nicht erreichbar.');
    const files = new Uint8Array(await response.arrayBuffer());
    const saved = await StuntExClassicSaves.restore();
    Dos(game, {
      dosboxConf: config,
      initFs: saved ? [files, saved] : files,
      pathPrefix: emulator,
      autoStart: true,
      kiosk: true,
      renderAspect: '4/3',
      imageRendering: 'pixelated',
      onEvent(event, ci) {
        if (event === 'ci-ready') {
          clearTimeout(timer);
          loading.hidden = true;
          enableControls(ci);
          StuntExClassicSaves.attach(ci);
        }
      }
    });
  } catch (error) {
    clearTimeout(timer);
    console.error('StuntEx:', error);
    showError('Stunts konnte nicht geladen werden. Prüfe deine Verbindung zu js-dos.');
  }

  document.addEventListener('pointerdown', event => {
    if (!help.contains(event.target)) help.open = false;
  });
})();
