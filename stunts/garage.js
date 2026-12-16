'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const form = $('.deck');
  const dialog = $('dialog');
  const choices = $('#choices');
  const custom = window.StuntExCustomTrack;
  const drivers = window.StuntExRivals.drivers;
  const cars = [
    { id: 'apex', name: 'Apex GT', type: 'Sportcoupé', gears: 5, description: 'Schnell auf langen Geraden' },
    { id: 'formula', name: 'Vektor F6', type: 'Formelwagen', gears: 6, description: 'Offenes Cockpit · 10 800 U/min' },
    { id: 'sprint', name: 'Sprint RS', type: 'Kompaktsportler', gears: 4, description: 'Wendig in engen Kurven' },
  ];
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
    selection.rival = validValue(drivers, 'rival') || selection.rival;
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
    const rival = drivers.find(d => d.id === selection.rival);
    const course = courses.find(t => t.id === selection.track);
    const duel = selection.mode === 'duel';
    for (const input of form.querySelectorAll('input')) input.value = selection[input.name];
    for (const button of document.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', button.dataset.mode === selection.mode);
    }
    $('#car-name').textContent = car.name;
    $('#rival .portrait').dataset.driver = rival.id;
    $('#rival .portrait').classList.toggle('inactive', !duel);
    $('#rival strong').textContent = duel ? rival.name : 'Solo';
    $('#rival .readout span').textContent = duel ? rival.difficulty : 'Duell wählen';
    $('#gear strong').textContent = car.id === 'formula' && selection.gear === 'manual'
      ? 'Sequenziell' : gears.find(g => g.id === selection.gear).name;
    $('#gear .readout span').textContent = car.gears + ' Gänge';
    $('.shift-icon').dataset.pattern = selection.gear === 'auto' ? 'auto' : car.id;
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
    if (key === 'rival') selection.mode = 'duel';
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
  function picker(key, title, list) {
    $('#picker-title').textContent = title;
    $('.edit-link').hidden = key !== 'track';
    dialog.classList.toggle('four', list.length >= 4);
    dialog.classList.toggle('five', key === 'track' && list.length >= 5);
    choices.replaceChildren();
    for (const item of list) {
      const button = element('button');
      button.type = 'button';
      button.value = item.id;
      button.setAttribute('aria-pressed', selection[key] === item.id && (key !== 'rival' || selection.mode === 'duel'));
      let hint, detail = item.description;
      if (key === 'stunt') {
        const scene = element('span', null, 'landscape');
        scene.style.backgroundImage = 'url(portal/' + item.photo + '.webp)';
        button.append(scene);
        hint = 'Hochofen · Freie Fahrt';
      } else if (key === 'rival') {
        const portrait = element('span', null, 'portrait');
        portrait.dataset.driver = item.id;
        button.append(portrait);
        hint = item.difficulty + ' · ' + cars.find(c => c.id === item.car).name;
        detail = item.style;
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
      text.append(element('small', hint), element('strong', item.id === 'manual' && selection.car === 'formula' ? 'Sequenziell' : item.name), element('span', detail));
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
  }
  function cycle(step) {
    const index = cars.findIndex(c => c.id === selection.car);
    select('car', cars[(index + step + cars.length) % cars.length].id);
  }
  $('#prev').onclick = () => cycle(-1);
  $('#next').onclick = () => cycle(1);
  $('#car').onclick = () => picker('car', 'Fahrzeug', cars);
  $('#rival').onclick = () => picker('rival', 'Gegner', drivers);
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
