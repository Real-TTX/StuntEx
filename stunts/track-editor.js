'use strict';
(function () {
  const api = window.StuntExCustomTrack, byId = id => document.getElementById(id);
  const canvas = byId('plan'), ctx = canvas.getContext('2d');
  const nameInput = byId('track-name'), library = byId('library'), status = byId('status');
  const initial = api.library();
  const selection = new URLSearchParams(location.search);
  const course = selection.get('course') ?? initial.selected;
  let track = initial.tracks.find(t => t.key === course) || api.template();
  let key = track.key || null, point = 0, adding = false, dirty = false, drag = null;
  let samples, error;

  function draw() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(bounds.width * pixelRatio)), h = Math.max(1, Math.round(bounds.height * pixelRatio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / api.width, 0, 0, h / api.height, 0, 0);
    ctx.fillStyle = '#172831'; ctx.fillRect(0, 0, api.width, api.height);
    ctx.lineWidth = .65; ctx.strokeStyle = '#344650'; ctx.beginPath();
    for (let x = 20; x < api.width; x += 20) { ctx.moveTo(x, 0); ctx.lineTo(x, api.height); }
    for (let z = 20; z < api.height; z += 20) { ctx.moveTo(0, z); ctx.lineTo(api.width, z); }
    ctx.stroke();
    function trace(list) {
      ctx.beginPath();
      list.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.z); else ctx.moveTo(p.x, p.z); });
      ctx.closePath();
    }
    trace(track.points); ctx.strokeStyle = '#849294'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
    trace(samples); ctx.lineJoin = 'round'; ctx.strokeStyle = error ? '#e58a70' : '#a9b5b3'; ctx.lineWidth = 16; ctx.stroke();
    ctx.strokeStyle = '#4d5a63'; ctx.lineWidth = 12.5; ctx.stroke();
    ctx.strokeStyle = '#d7ceb1'; ctx.lineWidth = 1.2; ctx.setLineDash([7, 9]); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#ffae69'; ctx.lineWidth = 2.2;
    for (let i = 0; i < samples.length; i++) {
      const a = samples[i], b = samples[(i + 1) % samples.length];
      if (a.h > .15 && i % 2 === 0) {
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
        ctx.beginPath(); ctx.moveTo(a.x + dz / len * 5, a.z - dx / len * 5); ctx.lineTo(a.x - dz / len * 5, a.z + dx / len * 5); ctx.stroke();
      }
    }
    const a = samples[0], b = samples[1];
    ctx.save(); ctx.translate(a.x, a.z); ctx.rotate(Math.atan2(b.z - a.z, b.x - a.x));
    for (let row = 0; row < 2; row++) for (let col = 0; col < 6; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#f5ead2' : '#25282a'; ctx.fillRect(row * 2.7, -8 + col * 2.7, 2.8, 2.8);
    }
    ctx.fillStyle = '#ffda80'; ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(9, -4); ctx.lineTo(9, 4); ctx.closePath(); ctx.fill(); ctx.restore();
    const r = Math.max(6, Math.min(12, api.width / bounds.width * 6));
    track.points.forEach((p, i) => {
      const active = point === i;
      ctx.beginPath(); ctx.arc(p.x, p.z, r + (active ? 2 : 0), 0, 2 * Math.PI);
      ctx.fillStyle = active ? '#ffce75' : '#253944'; ctx.fill();
      ctx.lineWidth = active ? 2.5 : 1.7; ctx.strokeStyle = active ? '#283339' : '#dfe9e1'; ctx.stroke();
      if (active) {
        ctx.fillStyle = '#17232c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold ' + Math.round(r * 1.45) + 'px monospace'; ctx.fillText(String(i + 1), p.x, p.z);
      }
    });
  }
  function update() {
    samples = api.sample(track);
    error = api.issue(track);
    let length = 0;
    samples.forEach((p, i) => {
      const q = samples[(i + 1) % samples.length];
      length += Math.hypot(p.x - q.x, p.z - q.z, p.h - q.h);
    });
    byId('length').textContent = (length / 1000).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km';
    byId('plan-name').textContent = track.name.trim() || 'Unbenannte Strecke';
    byId('point').textContent = 'Punkt ' + (point + 1) + ' / ' + track.points.length;
    byId('ramp').checked = track.points[point].ramp;
    byId('add').setAttribute('aria-pressed', String(adding));
    byId('remove').disabled = track.points.length <= 3;
    byId('add').disabled = track.points.length >= api.maxPoints;
    byId('start').disabled = point === 0;
    byId('test').disabled = byId('save').disabled = !!error || !track.name.trim();
    byId('hint').textContent = error || (adding
      ? 'Klicke neben einen Abschnitt, um einen Punkt einzufügen. Enter teilt den gewählten Abschnitt.'
      : 'Ziehe einen Punkt oder verschiebe ihn mit den Pfeiltasten im Plan.');
    canvas.classList.toggle('add', adding);
    draw();
  }
  function changed() {
    dirty = true; status.textContent = 'Ungespeicherte Änderungen'; update();
  }
  function options() {
    library.replaceChildren(new Option('Strecke laden …', ''));
    for (const t of api.library().tracks) library.add(new Option(t.name, t.key));
    library.value = key || '';
    library.disabled = library.options.length < 2;
  }
  function save() {
    try {
      key = api.save(track, key); dirty = false;
      options();
      status.textContent = 'Auf diesem Gerät gespeichert.';
      return true;
    } catch (e) {
      status.textContent = e instanceof DOMException ? 'Speichern ist nicht möglich. Prüfe den lokalen Browserspeicher.' : e.message;
      return false;
    }
  }
  function changeTrack(next, nextKey) {
    if (dirty && !window.confirm('Ungespeicherte Änderungen verwerfen?')) { options(); return false; }
    track = next; key = nextKey; point = 0; adding = false; dirty = false;
    nameInput.value = track.name; options(); update(); return true;
  }
  function choose(i) {
    point = (i + track.points.length) % track.points.length; adding = false; update();
  }
  function position(event) {
    const bounds = canvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * api.width / bounds.width, z: (event.clientY - bounds.top) * api.height / bounds.height };
  }
  function insert(p, after) {
    if (track.points.length >= api.maxPoints) return;
    track.points.splice(after + 1, 0, { x: api.snap(p.x, api.width), z: api.snap(p.z, api.height), ramp: false });
    point = after + 1; adding = false; changed();
  }
  function remove() {
    if (track.points.length <= 3) return;
    track.points.splice(point, 1); point = Math.min(point, track.points.length - 1); adding = false; changed();
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  canvas.addEventListener('pointerdown', event => {
    if (drag !== null || event.button !== 0) return;
    const p = position(event);
    canvas.focus({ preventScroll: true });
    if (adding) {
      let closest = 0, min = Infinity;
      track.points.forEach((a, i) => {
        const b = track.points[(i + 1) % track.points.length];
        const d = distance(p, api.projection(p, a, b));
        if (d < min) { closest = i; min = d; }
      });
      insert(p, closest); return;
    }
    let nearest = 0;
    track.points.forEach((node, i) => { if (distance(p, node) < distance(p, track.points[nearest])) nearest = i; });
    if (distance(p, track.points[nearest]) > Math.max(12, 17 * api.width / canvas.clientWidth)) return;
    choose(nearest);
    drag = { id: event.pointerId, dx: track.points[point].x - p.x, dz: track.points[point].z - p.z };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const p = position(event), node = track.points[point];
    const x = api.snap(p.x + drag.dx, api.width), z = api.snap(p.z + drag.dz, api.height);
    if (node.x === x && node.z === z) return;
    Object.assign(node, { x, z }); changed();
  });
  function release(event) { if (drag?.id === event.pointerId) drag = null; }
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('keydown', event => {
    const p = track.points[point];
    if (event.key === 'Enter' && adding) {
      const next = track.points[(point + 1) % track.points.length];
      insert({ x: (p.x + next.x) / 2, z: (p.z + next.z) / 2 }, point);
    } else if (event.key === 'Escape') { adding = false; update(); }
    else if (event.key === 'Delete') remove();
    else {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!dir) return;
      const step = event.shiftKey ? 20 : api.grid;
      p.x = api.snap(p.x + dir[0] * step, api.width); p.z = api.snap(p.z + dir[1] * step, api.height); changed();
    }
    event.preventDefault();
  });
  nameInput.addEventListener('input', () => { track.name = nameInput.value; changed(); });
  library.addEventListener('change', () => {
    const picked = api.library().tracks.find(t => t.key === library.value);
    if (picked && changeTrack(picked, picked.key) && save()) status.textContent = 'Strecke geladen.';
    else options();
  });
  byId('new').addEventListener('click', () => {
    const next = api.template(); next.name = 'Neue Strecke';
    if (changeTrack(next, null)) { dirty = true; status.textContent = 'Neuer Entwurf'; nameInput.focus(); nameInput.select(); }
  });
  byId('save').addEventListener('click', save);
  byId('test').addEventListener('click', () => {
    if (!save()) return;
    const url = new URL('fahren', location.href);
    url.searchParams.set('track', 'custom');
    url.searchParams.set('mode', 'free');
    for (const [param, values] of [['car', ['apex', 'sprint', 'formula']], ['gear', ['auto', 'manual']]]) {
      const value = selection.get(param);
      if (values.includes(value)) url.searchParams.set(param, value);
    }
    location.assign(url);
  });
  byId('prev').addEventListener('click', () => choose(point - 1));
  byId('next').addEventListener('click', () => choose(point + 1));
  byId('add').addEventListener('click', () => { adding = !adding; update(); canvas.focus({ preventScroll: true }); });
  byId('remove').addEventListener('click', remove);
  byId('ramp').addEventListener('change', event => { track.points[point].ramp = event.target.checked; changed(); });
  byId('start').addEventListener('click', () => {
    track.points = track.points.slice(point).concat(track.points.slice(0, point)); point = 0; changed();
  });
  nameInput.value = track.name; options(); update();
  new ResizeObserver(draw).observe(canvas);
})();
