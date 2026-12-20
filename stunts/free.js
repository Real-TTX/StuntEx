'use strict';

(async function startRace() {
  const byId = id => document.getElementById(id);
  const notice = byId('notice');
  notice.classList.add('busy');
  const renderer = new THREE.WebGLRenderer({ canvas: byId('view'), antialias: true });
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
  const canvas = renderer.domElement;
  const mobile = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  // Mobile WebKit can lose the composited WebGL image when a live drawing
  // buffer changes size. Keep it stable and project into the CSS aspect.
  const stableBuffer = mobile && /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)\/|Android/.test(navigator.userAgent);
  let bufferSide = 0;
  let dirty = true;
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    // Keep high-density iPhones sharp without allocating a 3x buffer for
    // every layer on tablets. Recalculate safe areas after Safari rotates.
    const limit = mobile ? Math.sqrt(2300000 / (width * height)) : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, limit);
    if (stableBuffer) {
      if (!bufferSide) {
        const longest = Math.max(width, height);
        const budget = Math.min(2300000, Math.max(longest ** 2, width * height * dpr ** 2 * 1.35));
        bufferSide = Math.floor(Math.sqrt(budget) / dpr);
        renderer.setPixelRatio(dpr);
        renderer.setSize(bufferSide, bufferSide, false);
      }
    } else if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
    if (camera.view?.enabled) camera.clearViewOffset();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const css = getComputedStyle(document.documentElement);
    const safe = {};
    for (const edge of ['left', 'top', 'right', 'bottom']) {
      safe[edge] = parseFloat(css.getPropertyValue('--safe-' + edge)) || 0;
    }
    display.resize(width, height, safe, mobile || width <= 680);
    dirty = true;
  }

  const choice = new URLSearchParams(location.search);
  const selectedCar = StuntExCars.find(c => c.id === choice.get('car')) || StuntExCars[0];
  const carId = selectedCar.id;
  const transmission = choice.get('gear') === 'manual' ? 'manual' : 'auto';
  const manual = transmission === 'manual';
  const practice = choice.get('mode') === 'free';
  const competing = choice.get('mode') === 'duel';
  const drivers = competing ? StuntExGrid.parse(choice.get('grid'), choice.get('rival')) : [];
  const rivals = [];
  const trackChoice = choice.get('track') || '';
  const customKey = trackChoice.startsWith('custom:') ? trackChoice.slice('custom:'.length) : null;
  const wantsCustom = trackChoice === 'custom' || customKey !== null;
  const custom = wantsCustom ? window.StuntExCustomTrack?.load(customKey) : null;
  const track = custom || (Object.hasOwn(StuntExTracks, trackChoice) ? StuntExTracks[trackChoice] : StuntExTrack);
  const assets = await new StuntExAssets().load(track);
  const world = new StuntExWorld(assets, renderer);
  const audio = new StuntsAudio();
  const cockpit = new StuntExCockpit();
  const cabin = new StuntExCabin(cockpit);
  const menu = byId('menu');
  const resumeButton = byId('resume');
  const resetButton = byId('reset-car');
  if (!practice && !competing) resetButton.textContent = 'Zurücksetzen (+3 s)';
  const timeDisplay = byId('clock');
  const speedDisplay = byId('speed');
  const gearDisplay = byId('gear');
  const gateDisplay = byId('gates');
  const timeLabel = byId('time-label');
  const positions = byId('positions');
  const standings = byId('standings');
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
  if (!practice && !competing) {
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

  const player = { id: 'player', name: 'Du', car: carId, color: '#ffce75' };
  const carNames = new Map(StuntExCars.map(c => [c.id, c.name]));
  const rows = new Map();
  function rowFor(driver, full) {
    const row = document.createElement('li');
    row.style.setProperty('--driver', driver.color);
    row.classList.toggle('self', driver === player);
    for (const [part, text] of [
      ['place', ''], ['number', driver.number ?? '◆'],
      ['name', full ? driver.name : driver.name.split(' ')[0]], ['model', carNames.get(driver.car)], ['score', ''],
    ]) {
      const span = document.createElement('span');
      span.className = part;
      span.textContent = text;
      row.append(span);
    }
    return row;
  }
  function classification(race, poses) {
    const replay = race.mode === 'replay' ? race.rec[race.replay.i] : null;
    return StuntExGrid.standings([
      { driver: player, pos: race.car.pos, stunt: race.car.stunt,
        nextCheckpoint: replay?.nextCheckpoint ?? race.nextCheckpoint,
        finishTime: race.mode === 'finished' ? race.time : replay?.finishTime },
      ...poses.map((pose, i) => ({ driver: drivers[i], pos: pose.pos, stunt: pose.stunt,
        nextCheckpoint: pose.nextCheckpoint, finishTime: pose.finishTime })),
    ], track.checkpoints);
  }
  function updatePositions(race, poses) {
    const order = classification(race, poses);
    const place = order.find(r => r.driver === player).rank;
    const label = (race.mode === 'replay' ? 'REPLAY · ' : '') + 'Platz ' + place + ' / ' + order.length;
    if (timeLabel.textContent !== label) timeLabel.textContent = label;
    order.forEach(({ driver, rank, finishTime }, i) => {
      const row = rows.get(driver.id);
      if (positions.children[i] !== row) positions.insertBefore(row, positions.children[i] ?? null);
      if (row.firstChild.textContent !== String(rank)) row.firstChild.textContent = rank;
      const time = finishTime == null ? '' : formatTime(finishTime);
      if (row.lastChild.textContent !== time) {
        row.lastChild.textContent = time;
        row.classList.toggle('across', !!time);
      }
    });
    return order.map(row => ({ ...row, model: carNames.get(row.driver.car) }));
  }
  function showStandings(finished) {
    const poses = rivals.map((r, i) => game.mode === 'replay' ? game.rec[game.replay.i].rivals[i] : r.snapshot());
    const order = classification(game, poses);
    standings.replaceChildren(...order.map(({ driver, rank, finishTime, nextCheckpoint }) => {
      const row = rowFor(driver, true);
      row.firstChild.textContent = rank;
      if (finishTime != null) row.lastChild.textContent = formatTime(finishTime);
      else if (finished) {
        const metres = Math.max(1, Math.ceil(rivals[drivers.indexOf(driver)].distanceToFinish()));
        row.lastChild.textContent = metres + ' m übrig';
      } else row.lastChild.textContent = nextCheckpoint + ' / ' + track.checkpoints.length;
      return row;
    }));
    if (finished) {
      const rank = order.find(r => r.driver === player).rank;
      const tied = order.filter(r => r.rank === rank).length > 1;
      byId('menu-title').textContent = tied ? 'Platz ' + rank + ' geteilt' : rank === 1 ? 'Gewonnen!' : 'Platz ' + rank + ' von ' + order.length;
    }
  }

  // Fit the whole course to the map once, then add the current gate and car each frame.
  const map = document.createElement('canvas');
  map.width = 270;
  map.height = 144;
  const mapContext = map.getContext('2d');
  const courseMap = document.createElement('canvas');
  courseMap.width = map.width;
  courseMap.height = map.height;
  const outline = courseMap.getContext('2d');
  const x = track.path.map(point => point[0]);
  const z = track.path.map(point => point[2]);
  const minX = Math.min(...x), maxX = Math.max(...x);
  const minZ = Math.min(...z), maxZ = Math.max(...z);
  const scale = Math.min((map.width - 28) / Math.max(1, maxX - minX), (map.height - 28) / Math.max(1, maxZ - minZ));
  const mapX = worldX => map.width / 2 + (worldX - (minX + maxX) / 2) * scale;
  const mapY = worldZ => map.height / 2 + (worldZ - (minZ + maxZ) / 2) * scale;
  outline.strokeStyle = '#06101c';
  outline.lineWidth = 10;
  outline.lineJoin = 'round';
  outline.beginPath();
  track.path.forEach(([px, , pz], i) => {
    if (i === 0) outline.moveTo(mapX(px), mapY(pz));
    else outline.lineTo(mapX(px), mapY(pz));
  });
  outline.closePath();
  outline.stroke();
  outline.lineWidth = 5;
  outline.strokeStyle = '#b7d4e4';
  outline.stroke();
  const finish = track.checkpoints.at(-1);
  if (finish && !practice) {
    outline.save();
    outline.translate(mapX(finish.x), mapY(finish.z));
    outline.rotate(Math.atan2(finish.dx, -finish.dz));
    for (let i = 0; i < 4; ++i) for (let j = 0; j < 2; ++j) {
      outline.fillStyle = (i + j) % 2 ? '#f2fafb' : '#08121a';
      outline.fillRect(i * 5 - 10, j * 5 - 5, 5, 5);
    }
    outline.restore();
  }
  function drawMap(race, currentGate) {
    mapContext.clearRect(0, 0, map.width, map.height);
    mapContext.drawImage(courseMap, 0, 0);
    const gate = track.checkpoints[currentGate];
    if (!practice && gate) {
      mapContext.beginPath();
      mapContext.arc(mapX(gate.x), mapY(gate.z), 7, 0, Math.PI * 2);
      mapContext.fillStyle = '#0c1620';
      mapContext.fill();
      mapContext.lineWidth = 3.5;
      mapContext.strokeStyle = '#ffd06a';
      mapContext.stroke();
    }
    const px = Math.max(14, Math.min(map.width - 14, mapX(race.car.pos[0])));
    const py = Math.max(14, Math.min(map.height - 14, mapY(race.car.pos[2])));
    const occupied = [[px, py]];
    for (const rival of rivals) {
      const position = rival.model.position;
      // Separate overlapping dots on the small map without moving the
      // underlying cars. The line points back to the exact track position.
      const x = mapX(position.x), y = mapY(position.z);
      let u = x, v = y;
      for (let k = 0; k < 24 && occupied.some(([a, b], i) => (u - a) ** 2 + (v - b) ** 2 < (i ? 14 : 19) ** 2); k++) {
        const r = 20 + Math.floor(k / 8) * 12;
        u = Math.max(7, Math.min(map.width - 7, x + Math.cos(k * Math.PI / 4) * r));
        v = Math.max(7, Math.min(map.height - 7, y + Math.sin(k * Math.PI / 4) * r));
      }
      occupied.push([u, v]);
      if (x !== u || y !== v) {
        mapContext.beginPath();
        mapContext.moveTo(x, y);
        mapContext.lineTo(u, v);
        mapContext.strokeStyle = rival.driver.color;
        mapContext.lineWidth = 2;
        mapContext.stroke();
      }
      mapContext.beginPath();
      mapContext.arc(u, v, 6, 0, 2 * Math.PI);
      mapContext.fillStyle = rival.driver.color;
      mapContext.fill();
      mapContext.strokeStyle = '#142027';
      mapContext.lineWidth = 2;
      mapContext.stroke();
    }
    // At the vertical sides of a loop there is no horizontal heading.
    // Use a dot there instead of letting the arrow flip as the car pitches.
    const [dx, , dz] = race.car.local([0, 0, -1]);
    mapContext.save();
    mapContext.translate(px, py);
    mapContext.beginPath();
    if (dx * dx + dz * dz > .04) {
      mapContext.rotate(Math.atan2(dx, -dz));
      mapContext.moveTo(0, -12);
      mapContext.lineTo(9, 9);
      mapContext.lineTo(0, 5);
      mapContext.lineTo(-9, 9);
      mapContext.closePath();
    } else mapContext.arc(0, 0, 8, 0, 2 * Math.PI);
    mapContext.fillStyle = competing ? player.color : '#ffd06a';
    mapContext.fill();
    mapContext.strokeStyle = '#07121b';
    mapContext.lineJoin = 'round';
    mapContext.lineWidth = 3;
    mapContext.stroke();
    mapContext.restore();
  }
  const data = { manual, menu, map, track: track.name, order: [] };
  const hud = {
    msg: showMessage,
    flash(text) {
      if (text === '+3 s recovery') flash(competing ? 'Zurückgesetzt' : 'Zurückgesetzt · +3 s');
      else if (text.startsWith('Missed part of the track')) flash('Es fehlen noch Kontrollpunkte.');
      else flash(text);
    },
    update(race) {
      speedDisplay.textContent = Math.round(race.car.kmh);
      gearDisplay.textContent = race.car.gear === -1 ? 'R' : race.car.gear || 'N';
      if (race.mode !== 'replay') timeDisplay.textContent = formatTime(race.time + race.penalty);
      viewDisplay.textContent = viewNames[race.view];
      const inside = race.view === 'cockpit';
      race.model.setBraking?.(race.mode === 'replay' ? race.rec[race.replay.i].braking : race.mode === 'countdown' || race.braking);
      // Drive all instruments from the same clock, including during replays.
      const animationTime = race.mode === 'replay' ? race.replay.t : race.mode === 'countdown' ? -race.count : race.time;
      cockpit.update(race.car, animationTime, race.visualSteer);
      const replay = race.mode === 'replay';
      const currentGate = replay ? race.rec[race.replay.i].nextCheckpoint : race.nextCheckpoint;
      gateDisplay.textContent = currentGate + '/' + track.checkpoints.length;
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
      if (competing) data.order = updatePositions(race, rivals.map((r, i) => r.present(race, camera, i)));
      drawMap(race, currentGate);
      Object.assign(data, {
        inside, replay, reset: !resetButton.hidden, practice: practice && byId('practice-label').textContent,
        gates: gateDisplay.textContent, clock: timeDisplay.textContent,
        best: Number.isFinite(best) ? formatTime(best) : '', notice: notice.textContent,
        flash: byId('flash').hidden ? '' : byId('flash').textContent
      });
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
      frame.nextCheckpoint = this.nextCheckpoint;
      if (competing) {
        frame.rivals = rivals.map(r => r.snapshot());
        frame.finishTime = this.mode === 'finished' ? this.time : null;
      }
      if (this.impact && this.time - this.impact.time < .32) frame.impact = this.impact;
      return frame;
    }
    afterPhysicsStep(dt) {
      const hit = competing && StuntExRivals.advanceField(rivals, dt, this.car);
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
      // In a race, losing speed and track position is the penalty.
      if (competing) {
        this.penalty = 0;
        StuntExRivals.clearSpawn(this.car, rivals.map(r => r.car));
      }
    }
    finish() {
      this.mode = 'finished';
      showMessage('');
      if (competing) {
        // The regular 30 Hz recording happens before the final gate check.
        // Include the classified finish even when it falls between frames.
        if (this.rec.at(-1)?.t === this.time) this.rec.pop();
        this.rec.push(this.snapshot());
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
  byId('practice-label').hidden = !practice;
  if (competing) {
    for (const driver of drivers) {
      const car = await assets.loadCar(driver.car);
      const rival = new StuntExRivals.Rival(track, driver, car, game.collision, rivals.length, drivers.length);
      rival.addModel(world, car);
      rivals.push(rival);
    }
    const title = drivers.length === 1 ? 'Duell gegen ' + drivers[0].name : 'Rennen mit ' + (drivers.length + 1) + ' Autos';
    const main = byId('view').closest('main');
    main.setAttribute('aria-label', 'StuntEx ' + title);
    main.classList.add('competing');
    menu.classList.add('race-menu');
    byId('best').parentElement.hidden = true;
    positions.hidden = standings.hidden = false;
    for (const driver of [player, ...drivers]) rows.set(driver.id, rowFor(driver, false));
    byId('race-setup').textContent += ' · ' + title;
    byId('recover').textContent = 'Zurücksetzen';
    document.title = title + ' · ' + track.name + ' · StuntEx';
  }
  if (practice) {
    if (game.practiceStart) byId('practice-label').textContent = game.practiceStart.name;
    byId('recover').textContent = game.practiceStart ? 'Wiederholen' : 'Zurücksetzen';
    byId('view').closest('main').setAttribute('aria-label', 'StuntEx Freie Fahrt');
  }
  const touch = new StuntExTouch(canvas, direction => {
    if (manual && !menu.open && (game.mode === 'drive' || game.mode === 'countdown')) game.car.shift(direction);
  }, action => {
    if (!menu.open) byId(action === 'reset' ? 'reset-car' : action).click();
  }, at => game.recordSteer(at));
  game.touch = touch;
  const display = new StuntExHud(renderer, cockpit, touch);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  byId('shift-help').hidden = !manual;
  if (!manual) byId('steer-help').textContent = '← → · A D';
  byId('reverse-help').textContent = manual ? 'Im Stand über N in R' : 'Bremse halten';
  if (mobile) {
    const shortcuts = ['Pedal rechts halten', 'Tippen oder ziehen', 'Plus / Minus', 'Über den Pedalen', 'Kamerasymbol', 'Über Pause', 'Pausensymbol'];
    [...byId('help-list').children].slice(0, shortcuts.length).forEach((el, i) => {
      el.lastElementChild.textContent = shortcuts[i];
    });
  }
  notice.classList.remove('busy');
  if (wantsCustom && !custom) flash('Die eigene Strecke ist in diesem Browser nicht verfügbar. Du fährst auf Kupfergrat.');
  else if (game.practiceStart) {
    flash(game.practiceStart.name + ' · Geradeaus Gas geben · ' +
      (matchMedia('(any-pointer: coarse)').matches ? 'Pause → Wiederholen' : 'R zum Wiederholen'));
  } else if (!mobile && innerWidth > 680) {
    flash(manual ? '↑ Gas · ← → Lenken · A / Z oder + / − Schalten' : 'Pfeiltasten oder W A S D zum Fahren');
  }

  function clearInput() {
    touch.clear();
    game.clearKeys();
  }
  function help(show) {
    byId('help').setAttribute('aria-expanded', String(show));
    byId('help').textContent = show ? 'Zurück' : 'Steuerung';
    byId('help-list').hidden = !show;
    for (const id of ['resume', 'restart', 'sound', 'garage']) byId(id).hidden = show;
    byId('recover').hidden = show || game.mode !== 'drive';
    dirty = true;
  }
  byId('help').addEventListener('click', () => help(byId('help-list').hidden));
  document.addEventListener('focusin', () => { dirty = true; });
  document.addEventListener('focusout', () => { dirty = true; });
  function openMenu() {
    if (menu.open) return;
    clearInput();
    const finished = game.mode === 'finished';
    byId('menu-title').textContent = finished ? 'Im Ziel!' : 'Pause';
    if (competing) showStandings(finished);
    resumeButton.textContent = finished ? 'Wiederholung' : game.mode === 'replay' ? 'Weiter ansehen' : 'Weiterfahren';
    byId('result').hidden = competing || !finished;
    help(false);
    audio.ctx?.suspend().catch(() => {});
    menu.showModal();
  }
  function closeMenu() {
    menu.close();
    dirty = true;
    if (!audio.muted) audio.ctx?.resume().catch(() => {});
    renderer.domElement.focus({ preventScroll: true });
  }
  function restartRace() {
    clearInput();
    byId('flash').hidden = true;
    timeLabel.textContent = 'Rundenzeit';
    for (const rival of rivals) rival.restart();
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
    dirty = true;
    event.currentTarget.textContent = audio.muted ? 'Ton aus' : 'Ton an';
    event.currentTarget.setAttribute('aria-pressed', String(!audio.muted));
    audio.ctx?.suspend().catch(() => {});
  });
  resumeButton.addEventListener('click', () => {
    if (game.mode === 'finished') {
      game.startReplay();
      timeLabel.textContent = 'Wiederholung';
    }
    closeMenu();
  });
  menu.addEventListener('cancel', event => {
    event.preventDefault();
    if (!byId('help-list').hidden) help(false);
    else if (game.mode !== 'finished') closeMenu();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) openMenu(); });
  window.addEventListener('blur', clearInput);
  renderer.domElement.tabIndex = -1;
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.visualViewport?.removeEventListener('resize', resize);
    cabin.destroy();
    display.destroy();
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
    if (!menu.open || dirty) {
      dirty = false;
      if (!menu.open) game.update(dt, now);
      game.present(camera, menu.open ? 0 : dt);
      world.followCamera(camera);
      if (!menu.open) audio.update(game.car);
      const mirror = display.prepare(data);
      const { width, height, slots } = display;
      const lift = game.view === 'chase' ? slots.chaseLift : 0;
      if (lift) {
        if (!camera.view?.enabled || camera.view.offsetY !== lift)
          camera.setViewOffset(width, height, 0, lift, width, height);
      } else if (camera.view?.enabled) camera.clearViewOffset();
      renderer.render(world.scene, camera);
      if (data.inside) cabin.render(renderer, world, camera, now, display);
      else cabin.renderInstruments(renderer, display);
      if (mirror) {
        const sx = bufferSide ? bufferSide / display.width : 1;
        const sy = bufferSide ? bufferSide / display.height : 1;
        cockpit.drawMirror(renderer, world.scene, camera, now, {
          x: mirror.x * sx, y: mirror.y * sy, w: mirror.w * sx, h: mirror.h * sy
        });
      }
      display.draw(data);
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
