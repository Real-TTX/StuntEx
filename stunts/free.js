'use strict';

(async function startRace() {
  const byId = id => document.getElementById(id);
  const notice = byId('notice');
  notice.classList.add('busy');
  const renderer = new THREE.WebGLRenderer({ canvas: byId('view'), antialias: true });
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
  function resize() {
    const canvas = renderer.domElement;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const choice = new URLSearchParams(location.search);
  const carId = choice.get('car') === 'sprint' ? 'sprint' : 'apex';
  const transmission = choice.get('gear') === 'manual' ? 'manual' : 'auto';
  const manual = transmission === 'manual';
  const practice = choice.get('mode') === 'free';
  const trackChoice = choice.get('track') || '';
  const customKey = trackChoice.startsWith('custom:') ? trackChoice.slice('custom:'.length) : null;
  const wantsCustom = trackChoice === 'custom' || customKey !== null;
  const custom = wantsCustom ? window.StuntExCustomTrack?.load(customKey) : null;
  const track = custom || StuntExTrack;
  const assets = await new StuntExAssets().load(track);
  const world = new StuntExWorld(assets, renderer);
  const audio = new StuntsAudio();
  const cockpitPanel = byId('cockpit');
  const cockpit = new StuntExCockpit(cockpitPanel);
  const menu = byId('menu');
  const resumeButton = byId('resume');
  const timeDisplay = byId('clock');
  const speedDisplay = byId('speed');
  const gearDisplay = byId('gear');
  const revDisplay = byId('rpm');
  const gateDisplay = byId('gates');
  const viewDisplay = byId('view-name');
  const viewNames = { cockpit: 'Cockpit', chase: 'Verfolgung', tv: 'Strecke', orbit: 'Rundblick' };
  const views = Object.keys(viewNames);
  const formatTime = seconds => StuntsGame.fmt(seconds).replace('.', ',');
  const bestKey = 'stuntex:zeitfahren:' + track.id + ':' + carId;
  let best = Infinity;
  function readBest() {
    try {
      const stored = Number(localStorage.getItem(bestKey));
      if (Number.isFinite(stored) && stored > 0) best = Math.min(best, stored);
    } catch { /* The race also works with storage disabled. */ }
    if (Number.isFinite(best)) byId('best').textContent = formatTime(best);
  }
  if (!practice) {
    readBest();
    window.addEventListener('storage', event => { if (event.key === bestKey) readBest(); });
  }

  let flashTimer;
  function flash(text) {
    const label = byId('flash');
    label.textContent = text;
    label.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { label.hidden = true; }, 2500);
  }
  function showMessage(text) {
    const message = text === 'GO' ? 'Los!' : text;
    if (notice.textContent !== message) notice.textContent = message;
  }
  function cycleView() {
    game.view = views[(views.indexOf(game.view) + 1) % views.length];
    viewDisplay.textContent = viewNames[game.view];
    flash(viewNames[game.view]);
  }

  // Fit the whole course to the map once, then add the current gate and car each frame.
  const map = byId('map');
  const mapContext = map.getContext('2d');
  const courseMap = document.createElement('canvas');
  courseMap.width = map.width;
  courseMap.height = map.height;
  const outline = courseMap.getContext('2d');
  const x = track.path.map(point => point[0]);
  const z = track.path.map(point => point[2]);
  const minX = Math.min(...x), maxX = Math.max(...x);
  const minZ = Math.min(...z), maxZ = Math.max(...z);
  const scale = Math.min((map.width - 22) / Math.max(1, maxX - minX), (map.height - 18) / Math.max(1, maxZ - minZ));
  const mapX = worldX => map.width / 2 + (worldX - (minX + maxX) / 2) * scale;
  const mapY = worldZ => map.height / 2 + (worldZ - (minZ + maxZ) / 2) * scale;
  outline.strokeStyle = '#d4d7cd';
  outline.lineWidth = 4;
  outline.lineJoin = 'round';
  outline.beginPath();
  track.path.forEach(([px, , pz], i) => {
    if (i === 0) outline.moveTo(mapX(px), mapY(pz));
    else outline.lineTo(mapX(px), mapY(pz));
  });
  outline.closePath();
  outline.stroke();
  function drawMap(race) {
    mapContext.clearRect(0, 0, map.width, map.height);
    mapContext.drawImage(courseMap, 0, 0);
    const gate = track.checkpoints[race.nextCheckpoint];
    if (!practice && gate && race.mode !== 'replay') {
      mapContext.fillStyle = '#ffcb70';
      mapContext.fillRect(mapX(gate.x) - 4, mapY(gate.z) - 4, 8, 8);
    }
    const px = Math.max(5, Math.min(map.width - 5, mapX(race.car.pos[0])));
    const py = Math.max(5, Math.min(map.height - 5, mapY(race.car.pos[2])));
    mapContext.beginPath();
    mapContext.arc(px, py, 5, 0, 2 * Math.PI);
    mapContext.fillStyle = '#ff7554';
    mapContext.fill();
    mapContext.strokeStyle = '#fff4da';
    mapContext.lineWidth = 2;
    mapContext.stroke();
  }
  const hud = {
    msg: showMessage,
    flash(text) {
      if (text === '+3 s recovery') flash('Zurückgesetzt · +3 s');
      else if (text.startsWith('Missed part of the track')) flash('Es fehlen noch Kontrollpunkte.');
      else flash(text);
    },
    update(race) {
      speedDisplay.textContent = Math.round(race.car.kmh);
      gearDisplay.textContent = race.car.gear === -1 ? 'R' : race.car.gear || 'N';
      const revs = Math.min(1, race.car.rpm / race.carData.spec.maxRpm);
      revDisplay.style.transform = 'scaleX(' + revs.toFixed(2) + ')';
      if (race.mode !== 'replay') timeDisplay.textContent = formatTime(race.time + race.penalty);
      viewDisplay.textContent = viewNames[race.view];
      const inside = race.view === 'cockpit';
      cockpitPanel.hidden = !inside;
      cockpitPanel.parentElement.classList.toggle('cockpit-view', inside);
      if (inside) cockpit.update(race.car);
      gateDisplay.textContent = race.mode === 'replay' ? '–' : (race.nextCheckpoint || 0) + '/' + track.checkpoints.length;
      drawMap(race);
    },
    replay(time) { timeDisplay.textContent = formatTime(time); },
  };

  class TimeTrial extends StuntsGame.Game {
    onKey(event, down) {
      if (!this.car || menu.open || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === 'Escape' || event.code === 'KeyC') {
        event.preventDefault();
        if (down && !event.repeat) {
          if (event.code === 'Escape') openMenu();
          else cycleView();
        }
        return;
      }
      if (event.target.closest?.('button, a') && (event.code === 'Enter' || event.code === 'Space')) return;
      if (event.code === 'Enter' && this.mode === 'replay') {
        if (down && !event.repeat) restartRace();
        return;
      }
      if (event.repeat && event.code === 'KeyR') return;
      super.onKey(event, down);
    }
    finish() {
      this.mode = 'finished';
      const total = this.time + this.penalty;
      readBest();
      const improved = total < best;
      if (improved) {
        best = total;
        try { localStorage.setItem(bestKey, String(total)); } catch { /* Session best still applies. */ }
        byId('best').textContent = formatTime(best);
      }
      showMessage('');
      byId('result').textContent = (improved ? 'Neue Bestzeit' : 'Rundenzeit') + ' · ' + formatTime(total);
      openMenu();
    }
  }
  const game = new TimeTrial({ assets, world, renderer, camera, hud, audio, transmission, practice, quickRecovery: true });
  await game.load(track.id, carId);
  game.view = 'cockpit';
  document.title = (practice ? 'Freie Fahrt · ' : '') + track.name + ' · StuntEx';
  byId('track-name').textContent = track.name;
  byId('car-name').textContent = game.carData.name;
  byId('race-setup').textContent = [track.name, game.carData.name, manual ? 'Handschaltung' : 'Automatik'].join(' · ');
  byId('times').hidden = byId('map-legend').hidden = byId('race-help').hidden = practice;
  byId('practice-label').hidden = !practice;
  if (practice) {
    byId('recover').textContent = 'Zurücksetzen';
    byId('map').setAttribute('aria-label', 'Streckenkarte mit Fahrzeugposition');
    byId('view').closest('main').setAttribute('aria-label', 'StuntEx Freie Fahrt');
  }
  byId('shift-help').hidden = byId('shift-controls').hidden = !manual;
  byId('reverse-help').textContent = manual ? 'Schalte im Stand mit Z über den Leerlauf in R. Gib dann Gas, um rückwärts zu fahren.' :
    'Halte im Stand die Bremse, um rückwärts zu fahren.';
  notice.classList.remove('busy');
  if (wantsCustom && !custom) flash('Die eigene Strecke ist in diesem Browser nicht verfügbar. Du fährst auf Kupfergrat.');
  else if (!matchMedia('(any-pointer: coarse)').matches && innerWidth > 680) {
    flash(manual ? '↑ Gas · ← → Lenken · A / Z Schalten' : '↑ Gas · ↓ Bremse · ← → Lenken');
  }

  // Keep simultaneous steering and throttle independent, including cancelled touches.
  const touches = new Map();
  const drivingButtons = [...document.querySelectorAll('[data-key]')];
  for (const button of document.querySelectorAll('[data-shift]')) {
    button.addEventListener('click', () => {
      if (!menu.open && game.mode !== 'replay') game.car.shift(Number(button.dataset.shift));
    });
  }
  for (const button of drivingButtons) {
    const key = button.dataset.key;
    button.addEventListener('pointerdown', event => {
      if (menu.open || touches.has(key)) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(key, event.pointerId);
      game.keys.add(key);
      button.classList.add('held');
    });
    const release = event => {
      if (touches.get(key) !== event.pointerId) return;
      touches.delete(key);
      game.keys.delete(key);
      button.classList.remove('held');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('pointercancel', release);
  }
  function clearInput() {
    touches.clear();
    game.keys.clear();
    drivingButtons.forEach(button => button.classList.remove('held'));
  }
  function openMenu() {
    if (menu.open) return;
    clearInput();
    const finished = game.mode === 'finished';
    byId('menu-title').textContent = finished ? 'Im Ziel!' : 'Pause';
    resumeButton.textContent = finished ? 'Wiederholung' : game.mode === 'replay' ? 'Weiter ansehen' : 'Weiterfahren';
    byId('result').hidden = !finished;
    byId('recover').hidden = game.mode !== 'drive';
    audio.ctx?.suspend().catch(() => {});
    menu.showModal();
  }
  function closeMenu() {
    menu.close();
    if (!audio.muted) audio.ctx?.resume().catch(() => {});
    renderer.domElement.focus({ preventScroll: true });
  }
  function restartRace() {
    clearInput();
    byId('flash').hidden = true;
    byId('time-label').textContent = 'Rundenzeit';
    game.view = 'cockpit';
    game.restart();
    if (menu.open) closeMenu();
  }
  byId('pause').disabled = false;
  byId('camera').disabled = false;
  byId('pause').addEventListener('click', openMenu);
  byId('camera').addEventListener('click', () => { cycleView(); renderer.domElement.focus({ preventScroll: true }); });
  byId('restart').addEventListener('click', restartRace);
  byId('recover').addEventListener('click', () => { game.recover(); closeMenu(); });
  byId('sound').addEventListener('click', event => {
    audio.setMuted(!audio.muted);
    event.currentTarget.textContent = audio.muted ? 'Ton aus' : 'Ton an';
    event.currentTarget.setAttribute('aria-pressed', String(!audio.muted));
    audio.ctx?.suspend().catch(() => {});
  });
  resumeButton.addEventListener('click', () => {
    if (game.mode === 'finished') {
      game.startReplay();
      byId('time-label').textContent = 'Wiederholung';
    }
    closeMenu();
  });
  menu.addEventListener('cancel', event => {
    event.preventDefault();
    if (game.mode !== 'finished') closeMenu();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) openMenu(); });
  window.addEventListener('blur', clearInput);
  renderer.domElement.tabIndex = -1;
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    if (menu.open) menu.close();
    audio.ctx?.suspend().catch(() => {});
    byId('pause').disabled = true;
    byId('camera').disabled = true;
    raceError('Die 3D-Ansicht wurde unterbrochen. Lade die Seite neu, um weiterzufahren.');
  });
  let last = performance.now();
  let frame;
  function render(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!menu.open) {
      game.update(dt);
      game.present(camera, dt);
      world.followCamera(camera);
      audio.update(game.car);
      renderer.render(world.scene, camera);
    }
    frame = requestAnimationFrame(render);
  }
  frame = requestAnimationFrame(render);
})().catch(error => {
  console.error(error);
  raceError('Die Fahransicht konnte nicht starten. Prüfe, ob WebGL im Browser verfügbar ist, und lade die Seite neu.');
});

function raceError(message) {
  const notice = document.getElementById('notice');
  notice.classList.add('problem');
  notice.setAttribute('role', 'alert');
  notice.textContent = message;
  document.getElementById('error-exit').hidden = false;
}
