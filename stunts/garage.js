'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const form = $('.deck');
  const dialog = $('dialog');
  const choices = $('#choices');
  const custom = window.StuntExCustomTrack;
  const grid = window.StuntExGrid;
  const driverList = $('#driver-list');
  const allDrivers = $('#all-drivers');
  const applyGrid = $('#apply-grid');
  const cars = window.StuntExCars;
  const gears = [
    { id: 'auto', name: 'Automatik', description: 'Der Wagen schaltet selbst.' },
    { id: 'manual', name: 'Handschaltung', description: 'A schaltet hoch, Z herunter. Auf Touchscreens mit + und −.' },
  ];
  const features = {
    hochofen: 'Looping, Schraube und zwei Schanzen',
    kupfergrat: 'Sprung und Steilkurve',
    sonnenpass: 'Viadukt und Passstraße',
    nordkap: 'Küstenviadukt und Felsgalerie',
    flugfeld: 'Doppelsprung und S-Kurve',
  };
  const practice = [
    { id: 'loop', photo: 'hochofen', description: '38 Meter hoch. Bleib bis zum Scheitelpunkt am Gas.' },
    { id: 'roll', photo: 'roll', description: 'Nimm die 360°-Drehung mittig und mit Schwung.' },
    { id: 'jump', photo: 'jump', description: 'Gib Gas und lande hinter der Schanze.' },
  ].map(item => ({ ...item, name: StuntExTracks.hochofen.practice[item.id].name }));
  const storageKey = 'stuntex:garage:v1';
  const selection = Object.fromEntries(new FormData(form));
  let showroom;
  let courses;
  try {
    showroom = window.StuntExShowroom($('#car-view'));
  } catch {
    $('.graphics-error').hidden = false;
  }

  function courseInfo(id, key, name, points, description) {
    const distance = points.reduce((sum, [x, z, h], i) => {
      const [nextX, nextZ, nextH] = points[(i + 1) % points.length];
      return sum + Math.hypot(nextX - x, nextZ - z, nextH - h);
    }, 0);
    const length = (distance / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' km';
    return { id, key, name, points, length, description };
  }
  function restore() {
    const library = custom.library();
    courses = Object.values(StuntExTracks).map(t =>
      courseInfo(t.id, t.id, t.name, t.path.map(([x, y, z]) => [x, z, y]), features[t.id]));
    for (const t of library.tracks) {
      courses.push(courseInfo('custom:' + t.key, custom.layoutId(t), t.name,
        custom.sample(t).map(p => [p.x, p.z, p.h]), 'Eigene Strecke'));
    }
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch { /* Local storage is optional. */ }
    if (saved.track === 'custom') saved.track = 'custom:' + library.selected;
    const validValue = (list, key) => list.find(item => item.id === saved[key])?.id;
    selection.car = validValue(cars, 'car') || selection.car;
    selection.gear = validValue(gears, 'gear') || selection.gear;
    const active = grid.parse(saved.grid, saved.rival);
    selection.grid = grid.encode(active);
    selection.rival = active[0].id;
    // Keep an inactive driver's last car for their next race. Only active
    // entries are submitted to the game, including in an old one-driver save.
    const assigned = new Map([...grid.parse(saved.assignments), ...active].map(d => [d.id, d.car]));
    selection.assignments = grid.encode(grid.parse().map(d => ({ id: d.id, car: assigned.get(d.id) ?? d.car })));
    selection.track = validValue(courses, 'track') || courses.find(t => t.id === selection.track)?.id || courses[0].id;
    if (['duel', 'time', 'free'].includes(saved.mode)) selection.mode = saved.mode;
    render();
  }

  function bestTime(t) {
    let best;
    try { best = Number(localStorage.getItem('stuntex:zeitfahren:' + t.key + ':' + selection.car)); }
    catch { return ''; }
    if (!Number.isFinite(best) || best <= 0) return '';
    const ticks = Math.round(best * 100);
    return ' · Rekord ' + Math.floor(ticks / 6000) + ':' +
      String(Math.floor(ticks / 100) % 60).padStart(2, '0') + ',' + String(ticks % 100).padStart(2, '0');
  }
  function drawCourse(canvas, points) {
    const ctx = canvas.getContext('2d');
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const scale = Math.min((canvas.width - 44) / (maxX - minX || 1), (canvas.height - 44) / (maxZ - minZ || 1));
    const u = x => canvas.width / 2 + (x - (minX + maxX) / 2) * scale;
    const v = z => canvas.height / 2 + (z - (minZ + maxZ) / 2) * scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(u(x), v(z));
    ctx.closePath();
    ctx.lineJoin = 'round';
    for (const [color, width] of [['#09121e', 19], ['#fff0ce', 11]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(u(xs[0]), v(zs[0]), 11, 0, 2 * Math.PI);
    ctx.fillStyle = '#ff532f';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  function render() {
    const car = cars.find(c => c.id === selection.car);
    const opponents = grid.parse(selection.grid, selection.rival);
    const course = courses.find(t => t.id === selection.track);
    const duel = selection.mode === 'duel';
    for (const input of form.querySelectorAll('input')) {
      input.value = selection[input.name];
      input.disabled = !duel && (input.name === 'grid' || input.name === 'rival');
    }
    for (const button of document.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', button.dataset.mode === selection.mode);
    }
    $('#car-name').textContent = car.name;
    const pack = $('#rival .driver-pack');
    pack.classList.toggle('inactive', !duel);
    pack.replaceChildren(...opponents.map(portrait));
    const solo = opponents.length === 1;
    $('#rival strong').textContent = !duel ? 'Solo' : solo ? opponents[0].name : opponents.length + ' KI-Fahrer';
    $('#rival .readout span').textContent = !duel ? 'Rennen wählen' : solo ? opponents[0].difficulty : 'Startfeld ändern';
    $('#gear strong').textContent = car.sequential && selection.gear === 'manual'
      ? 'Sequenziell' : gears.find(g => g.id === selection.gear).name;
    $('#gear .readout span').textContent = car.gears + ' Gänge';
    $('.shift-icon').dataset.pattern = selection.gear === 'auto' ? 'auto' :
      car.sequential ? 'formula' : car.gears === 4 ? 'sprint' : 'apex';
    $('#course-name').textContent = course.name;
    $('#course-length').textContent = course.length;
    drawCourse($('#preview-map'), course.points);
    const editorOptions = new URLSearchParams({ car: car.id, gear: selection.gear });
    if (course.id.startsWith('custom:')) editorOptions.set('course', course.id.slice(7));
    $('.edit-link').href = $('#editor').href = 'editor?' + editorOptions;
    showroom?.display(car.id);
  }

  function select(key, value) {
    selection[key] = value;
    render();
    try { localStorage.setItem(storageKey, JSON.stringify(selection)); }
    catch { /* The form still holds this session's selection. */ }
  }

  function element(tag, label, className) {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    if (className) node.className = className;
    return node;
  }
  function portrait(driver) {
    const image = element('span', null, 'portrait');
    image.dataset.driver = driver.id;
    image.setAttribute('aria-hidden', 'true');
    return image;
  }
  function showGrid(show) {
    dialog.classList.toggle('grid-picker', show);
    choices.hidden = show;
    $('#select-grid').hidden = driverList.hidden = $('.grid-actions').hidden = !show;
  }
  function updateGrid() {
    const total = driverList.children.length;
    const count = driverList.querySelectorAll('input:checked').length;
    allDrivers.checked = count === total;
    allDrivers.indeterminate = count > 0 && count < total;
    applyGrid.disabled = !count;
    $('#grid-status').textContent = count ? 'Du und ' + count + ' KI-Gegner' : 'Wähle mindestens einen Gegner.';
  }
  function showOpponentCar(canvas, id, driver) {
    if (!showroom) return;
    // Each slot needs its own bitmap. Several opponents may use the same car.
    const source = showroom.preview(id, driver);
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d').drawImage(source, 0, 0);
  }
  function chooseGrid() {
    showGrid(true);
    $('#picker-title').textContent = 'Gegner';
    $('.edit-link').hidden = true;
    dialog.classList.remove('four', 'five');
    const active = new Set(grid.parse(selection.grid).map(d => d.id));
    const previews = [];
    driverList.replaceChildren();
    for (const driver of grid.parse(selection.assignments)) {
      const card = element('div', null, 'driver-card');
      card.style.setProperty('--team', driver.color);
      const pick = element('label', null, 'driver-pick');
      const check = element('input');
      check.type = 'checkbox';
      check.value = driver.id;
      check.checked = active.has(driver.id);
      check.setAttribute('aria-label', driver.name);
      const photo = portrait(driver);
      if (driver.number) photo.dataset.number = driver.number;
      const info = element('span', null, 'driver-info');
      info.append(element('strong', driver.name), element('small', driver.difficulty), element('span', driver.style));
      pick.append(check, photo, info);
      const car = element('label', null, 'opponent-car');
      const canvas = element('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const select = element('select');
      select.setAttribute('aria-label', 'Fahrzeug für ' + driver.name);
      for (const model of cars) select.add(new Option(model.name, model.id));
      select.value = driver.car;
      if (showroom) car.append(canvas);
      car.append(select, element('i', null, 'chevron'));
      card.append(pick, car);
      driverList.append(card);
      const preview = () => showOpponentCar(canvas, driver.car, driver);
      previews.push(preview);
      select.addEventListener('change', () => {
        check.checked = true;
        driver.car = select.value;
        preview();
      });
    }
    updateGrid();
    dialog.showModal();
    driverList.scrollTop = 0;
    // Show the controls before generating the first set of WebGL thumbnails.
    if (showroom) requestAnimationFrame(() => {
      if (!dialog.open || driverList.hidden) return;
      for (const preview of previews) preview();
    });
  }
  allDrivers.onchange = () => {
    for (const input of driverList.querySelectorAll('input')) input.checked = allDrivers.checked;
    updateGrid();
  };
  driverList.onchange = updateGrid;
  applyGrid.onclick = () => {
    const draft = Array.from(driverList.children, card => {
      const { checked, value: id } = card.querySelector('input');
      return { id, car: card.querySelector('select').value, checked };
    });
    const active = draft.filter(d => d.checked);
    if (!active.length) return;
    selection.assignments = grid.encode(draft);
    selection.grid = grid.encode(active);
    selection.rival = active[0].id;
    select('mode', 'duel');
    dialog.close();
  };
  function picker(key, title, list) {
    showGrid(false);
    $('#picker-title').textContent = title;
    $('.edit-link').hidden = key !== 'track';
    dialog.classList.toggle('four', list.length >= 4);
    dialog.classList.toggle('five', key === 'track' && list.length >= 5);
    choices.replaceChildren();
    for (const item of list) {
      const button = element('button');
      button.type = 'button';
      button.value = item.id;
      button.setAttribute('aria-pressed', selection[key] === item.id);
      let hint, detail = item.description;
      if (key === 'stunt') {
        const scene = element('span', null, 'landscape');
        scene.style.backgroundImage = 'url(portal/' + item.photo + '.webp)';
        button.append(scene);
        hint = 'Hochofen · Freie Fahrt';
      } else if (key === 'track') {
        const map = element('canvas');
        map.width = 426;
        map.height = 256;
        drawCourse(map, item.points);
        if (Object.hasOwn(features, item.id)) {
          const scene = element('span', null, 'landscape');
          scene.style.backgroundImage = 'url(portal/' + item.id + '.webp)';
          scene.append(map);
          button.append(scene);
        } else {
          button.append(map);
        }
        hint = item.length + bestTime(item);
      } else if (key === 'car') {
        hint = item.type + ' · ' + item.gears + ' Gänge';
        if (showroom) button.append(showroom.preview(item.id));
      } else {
        hint = cars.find(c => c.id === selection.car).gears + ' Gänge';
      }
      const text = element('span', null, 'readout');
      const sequential = item.id === 'manual' && cars.find(c => c.id === selection.car).sequential;
      text.append(element('small', hint), element('strong', sequential ? 'Sequenziell' : item.name), element('span', detail));
      button.append(text);
      button.addEventListener('click', () => {
        if (key === 'stunt') {
          dialog.close();
          location.assign('fahren?' + new URLSearchParams({
            mode: 'free', track: 'hochofen', stunt: item.id, car: selection.car, gear: selection.gear,
          }));
          return;
        }
        select(key, item.id);
        dialog.close();
      });
      choices.append(button);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    choices.scrollTop = 0;
    if (key === 'car') choices.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }
  function cycle(step) {
    const index = cars.findIndex(c => c.id === selection.car);
    select('car', cars[(index + step + cars.length) % cars.length].id);
  }
  $('#prev').onclick = () => cycle(-1);
  $('#next').onclick = () => cycle(1);
  $('#car').onclick = () => picker('car', 'Fahrzeug', cars);
  $('#rival').onclick = chooseGrid;
  $('#course').onclick = () => picker('track', 'Strecke', courses);
  $('#stunts').onclick = () => picker('stunt', 'Stunts üben', practice);
  $('#gear').onclick = () => picker('gear', 'Getriebe', gears);
  $('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  });
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => select('mode', b.dataset.mode);
  const full = $('#fullscreen');
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { full.hidden = true; }
  };
  document.addEventListener('fullscreenchange', () => {
    full.title = document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild';
    full.setAttribute('aria-label', full.title);
  });
  document.addEventListener('keydown', e => {
    if (dialog.open || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); cycle(e.key === 'ArrowLeft' ? -1 : 1); }
    if (e.key === 'Enter' && e.target === document.body) form.requestSubmit();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', () => { dialog.close(); restore(); });
  restore();
})();
