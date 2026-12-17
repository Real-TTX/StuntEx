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
  const selectedCar = StuntExCars.find(c => c.id === choice.get('car')) || StuntExCars[0];
  const carId = selectedCar.id;
  const transmission = choice.get('gear') === 'manual' ? 'manual' : 'auto';
  const manual = transmission === 'manual';
  const practice = choice.get('mode') === 'free';
  const duel = choice.get('mode') === 'duel';
  let rival;
  const trackChoice = choice.get('track') || '';
  const customKey = trackChoice.startsWith('custom:') ? trackChoice.slice('custom:'.length) : null;
  const wantsCustom = trackChoice === 'custom' || customKey !== null;
  const custom = wantsCustom ? window.StuntExCustomTrack?.load(customKey) : null;
  const track = custom || (Object.hasOwn(StuntExTracks, trackChoice) ? StuntExTracks[trackChoice] : StuntExTrack);
  const assets = await new StuntExAssets().load(track);
  const world = new StuntExWorld(assets, renderer);
  const audio = new StuntsAudio();
  const cockpitPanel = byId('cockpit');
  const cockpit = new StuntExCockpit(cockpitPanel);
  const menu = byId('menu');
  const resumeButton = byId('resume');
  const resetButton = byId('reset-car');
  if (!practice && !duel) resetButton.querySelector('span').textContent = 'Zurücksetzen (+3 s)';
  const timeDisplay = byId('clock');
  const speedDisplay = byId('speed');
  const gearDisplay = byId('gear');
  const revDisplay = byId('rpm');
  const gateDisplay = byId('gates');
  const timeLabel = byId('time-label');
  const rivalTime = byId('rival-time');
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
  if (!practice && !duel) {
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
    if (rival) {
      const position = rival.model.position;
      mapContext.beginPath();
      mapContext.arc(mapX(position.x), mapY(position.z), 8, 0, 2 * Math.PI);
      mapContext.fillStyle = rival.driver.color;
      mapContext.fill();
      mapContext.strokeStyle = '#142027';
      mapContext.lineWidth = 2;
      mapContext.stroke();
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
      if (text === '+3 s recovery') flash(duel ? 'Zurückgesetzt' : 'Zurückgesetzt · +3 s');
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
      race.model.setBraking?.(race.mode === 'replay' ? race.rec[race.replay.i].braking : race.mode === 'countdown' || race.braking);
      // Keep the shifter running in the exterior views and on replay time.
      const animationTime = race.mode === 'replay' ? race.replay.t : race.mode === 'countdown' ? -race.count : race.time;
      cockpit.update(race.car, animationTime, race.visualSteer);
      gateDisplay.textContent = race.mode === 'replay' ? '–' : (race.nextCheckpoint || 0) + '/' + track.checkpoints.length;
      const replay = race.mode === 'replay';
      resetButton.hidden = race.mode !== 'drive' || !(race.car.tumble?.time > .5 ||
        race.time < race.offerResetUntil || race.offCourse);
      const impact = replay ? race.rec[race.replay.i].impact : race.impact;
      if (impact && (inside || race.view === 'chase')) {
        const age = (replay ? race.replay.t : race.time) - impact.time;
        if (age >= 0 && age < .32) {
          const kick = impact.strength * Math.sin(age * 52) * Math.exp(-age * 11);
          camera.translateY(kick * .1);
          camera.rotateZ(kick * impact.side * .05);
        }
      }
      if (rival) {
        rival.present(race, camera);
        if (race.mode !== 'replay') {
          timeLabel.textContent = rival.playerAhead(race) ? 'Platz 1 / 2' : 'Platz 2 / 2';
          if (rival.finishTime !== null && rivalTime.hidden) {
            rivalTime.textContent = formatTime(rival.finishTime);
            rivalTime.hidden = false;
          }
        }
      }
      drawMap(race);
    },
    replay(time) { timeDisplay.textContent = formatTime(time); },
  };

  class Race extends StuntsGame.Game {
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
      if (manual) {
        const up = event.key === '+' || event.code === 'NumpadAdd';
        const downshift = event.key === '-' || event.code === 'NumpadSubtract' || event.key?.toLowerCase() === 'z';
        if (up || downshift) {
          event.preventDefault();
          if (down && !event.repeat && (this.mode === 'drive' || this.mode === 'countdown')) this.car.shift(up ? 1 : -1);
          return;
        }
      }
      if (event.repeat && event.code === 'KeyR') return;
      super.onKey(event, down);
    }
    input() {
      const input = super.input();
      this.braking = input.brake > .08 || input.handbrake;
      return input;
    }
    snapshot() {
      const frame = super.snapshot();
      frame.braking = this.braking;
      if (rival) frame.rival = rival.snapshot();
      if (this.impact && this.time - this.impact.time < .32) frame.impact = this.impact;
      return frame;
    }
    afterPhysicsStep(dt) {
      const hit = rival?.advanceStep(dt, this.car);
      const speed = Math.max(hit?.speed || 0, this.car.bodyImpact);
      if (speed > 1.5 && (!this.impact || this.time - this.impact.time > .12)) {
        this.impact = { time: this.time, strength: Math.min(1, speed / 15), side: hit?.side || 0 };
        audio.impact(this.impact.strength);
      }
      if (this.car.tumble) {
        this.offerResetUntil = this.time + 4;
      } else if (this.time >= this.checkCourseAt) {
        this.checkCourseAt = this.time + .4;
        this.offCourse = !this.car.stunt && !this.car.stuntFall && this.farFromCourse();
      }
    }
    restart() {
      super.restart();
      this.clearImpact();
    }
    clearImpact() {
      this.impact = null;
      this.checkCourseAt = this.offerResetUntil = 0;
      this.offCourse = false;
    }
    recover(automatic) {
      super.recover(automatic);
      this.clearImpact();
      // In a duel, losing speed and track position is the penalty.
      if (rival) {
        this.penalty = 0;
        StuntExContacts.clearSpawn(this.car, rival.car);
      }
    }
    finish() {
      this.mode = 'finished';
      showMessage('');
      if (rival) {
        const player = 'Du · ' + formatTime(this.time);
        const score = rival.finishTime === null ? Math.ceil(rival.distanceToFinish()) + ' m zurück' : formatTime(rival.finishTime);
        const other = rival.driver.name + ' · ' + score;
        byId('result').textContent = player + '\n' + other;
        openMenu();
        return;
      }
      const total = this.time + this.penalty;
      readBest();
      const improved = total < best;
      if (improved) {
        best = total;
        try { localStorage.setItem(bestKey, String(total)); } catch { /* Session best still applies. */ }
        byId('best').textContent = formatTime(best);
      }
      byId('result').textContent = (improved ? 'Neue Bestzeit' : 'Rundenzeit') + ' · ' + formatTime(total);
      openMenu();
    }
  }
  const game = new Race({ assets, world, renderer, camera, hud, audio, transmission, practice, quickRecovery: true });
  const stunt = choice.get('stunt');
  if (practice && track.practice && Object.hasOwn(track.practice, stunt)) game.practiceStart = track.practice[stunt];
  await game.load(track.id, carId);
  game.view = 'cockpit';
  document.title = (practice ? 'Freie Fahrt · ' : '') + track.name + ' · StuntEx';
  byId('track-name').textContent = track.name;
  byId('car-name').textContent = game.carData.name;
  const gearbox = manual ? (selectedCar.sequential ? 'Sequenziell' : 'Handschaltung') : 'Automatik';
  byId('race-setup').textContent = [track.name, game.carData.name, gearbox].join(' · ');
  byId('times').hidden = byId('map-legend').hidden = byId('race-help').hidden = practice;
  byId('practice-label').hidden = !practice;
  if (duel) {
    const driver = StuntExRivals.getDriver(choice.get('rival'));
    const car = await assets.loadCar(driver.car);
    rival = new StuntExRivals.Rival(track, driver, car, game.collision);
    rival.addModel(world, car);
    byId('view').closest('main').setAttribute('aria-label', 'StuntEx Duell gegen ' + driver.name);
    byId('best').parentElement.hidden = true;
    byId('rival').hidden = false;
    byId('rival-name').textContent = driver.name;
    byId('rival').style.setProperty('--rival', driver.color);
    byId('map').setAttribute('aria-label', 'Streckenkarte mit beiden Wagen und nächstem Kontrollpunkt');
    byId('race-setup').textContent += ' · Duell gegen ' + driver.name;
    byId('race-help').textContent = 'Durchfahre alle Kontrollpunkte und komm als Erster ins Ziel. Lass beim Überholen Platz. Bei Berührung können beide Wagen ausbrechen.';
    byId('recover').textContent = 'Zurücksetzen';
    document.title = 'Duell gegen ' + driver.name + ' · ' + track.name + ' · StuntEx';
  }
  if (practice) {
    if (game.practiceStart) byId('practice-label').textContent = game.practiceStart.name;
    byId('recover').textContent = game.practiceStart ? 'Wiederholen' : 'Zurücksetzen';
    byId('map').setAttribute('aria-label', 'Streckenkarte mit Fahrzeugposition');
    byId('view').closest('main').setAttribute('aria-label', 'StuntEx Freie Fahrt');
  }
  byId('shift-help').hidden = byId('shift-controls').hidden = !manual;
  byId('shift-help').querySelector('dd').textContent = 'A / Z oder + / −';
  byId('reverse-help').textContent = manual ? 'Schalte im Stand mit Z oder − über den Leerlauf in R. Gib dann Gas, um rückwärts zu fahren.' :
    'Halte im Stand die Bremse, um rückwärts zu fahren.';
  notice.classList.remove('busy');
  if (wantsCustom && !custom) flash('Die eigene Strecke ist in diesem Browser nicht verfügbar. Du fährst auf Kupfergrat.');
  else if (game.practiceStart) {
    flash(game.practiceStart.name + ' · Geradeaus Gas geben · ' +
      (matchMedia('(any-pointer: coarse)').matches ? 'Pause → Wiederholen' : 'R zum Wiederholen'));
  } else if (!matchMedia('(any-pointer: coarse)').matches && innerWidth > 680) {
    flash(manual ? '↑ Gas · ← → Lenken · A / Z oder + / − Schalten' : '↑ Gas · ↓ Bremse · ← → Lenken');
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
    if (finished && rival) {
      byId('menu-title').textContent = rival.finishTime === null ? 'Duell gewonnen!' : rival.driver.name + ' gewinnt';
      if (rival.finishTime !== null && formatTime(game.time) === formatTime(rival.finishTime)) {
        byId('menu-title').textContent = 'Unentschieden';
      }
    }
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
    timeLabel.textContent = 'Rundenzeit';
    rivalTime.hidden = true;
    rival?.restart();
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
  resetButton.addEventListener('click', () => {
    if (game.mode !== 'drive' || menu.open) return;
    game.recover();
    renderer.domElement.focus({ preventScroll: true });
  });
  byId('sound').addEventListener('click', event => {
    audio.setMuted(!audio.muted);
    event.currentTarget.textContent = audio.muted ? 'Ton aus' : 'Ton an';
    event.currentTarget.setAttribute('aria-pressed', String(!audio.muted));
    audio.ctx?.suspend().catch(() => {});
  });
  resumeButton.addEventListener('click', () => {
    if (game.mode === 'finished') {
      game.startReplay();
      timeLabel.textContent = 'Wiederholung';
      rivalTime.hidden = true;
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
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!menu.open) {
      game.update(dt);
      game.present(camera, dt);
      world.followCamera(camera);
      audio.update(game.car);
      renderer.render(world.scene, camera);
      if (game.view === 'cockpit' && duel) cockpit.drawMirror?.(renderer, world.scene, camera, now);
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
