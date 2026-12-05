'use strict';

(() => {
  const form = document.querySelector('.setup');
  const { car, gear, track } = form.elements;
  const editor = document.getElementById('editor');
  const map = document.getElementById('preview-map');
  const context = map.getContext('2d');
  const courseName = document.getElementById('course-name');
  const courseLength = document.getElementById('course-length');
  const courseRecord = document.getElementById('course-record');
  const storageKey = 'stuntex:garage:v1';
  const custom = window.StuntExCustomTrack;

  function setTracks() {
    const current = track.value;
    const library = custom.library();
    const savedTracks = new Map(library.tracks.map(course => ['custom:' + course.key, course]));
    const group = document.createElement('optgroup');
    group.label = 'Eigene Strecken';
    for (const [value, course] of savedTracks) group.append(new Option(course.name, value));
    track.querySelector('optgroup')?.remove();
    if (savedTracks.size) track.append(group);
    if (savedTracks.has(current)) track.value = current;
    return { selected: 'custom:' + library.selected, savedTracks };
  }

  let { selected, savedTracks } = setTracks();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
    const savedTrack = saved.track === 'custom' ? selected : saved.track;
    for (const [select, value] of [[car, saved.car], [gear, saved.gear], [track, savedTrack]]) {
      if (Array.from(select.options).some(option => option.value === value)) select.value = value;
    }
  } catch { /* Driving works with browser storage disabled. */ }

  function drawCourse(points) {
    if (!context) return;
    const xs = points.map(([x]) => x), zs = points.map(([, z]) => z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const scale = Math.min((map.width - 30) / Math.max(1, maxX - minX), (map.height - 24) / Math.max(1, maxZ - minZ));
    const mapX = x => map.width / 2 + (x - (minX + maxX) / 2) * scale;
    const mapY = z => map.height / 2 + (z - (minZ + maxZ) / 2) * scale;
    context.clearRect(0, 0, map.width, map.height);
    context.beginPath();
    points.forEach(([x, z], i) => {
      if (i === 0) context.moveTo(mapX(x), mapY(z));
      else context.lineTo(mapX(x), mapY(z));
    });
    context.closePath();
    context.lineWidth = 6;
    context.lineJoin = 'round';
    context.strokeStyle = '#aac2a9';
    context.stroke();
    context.fillStyle = '#ffad63';
    context.fillRect(mapX(xs[0]) - 5, mapY(zs[0]) - 5, 10, 10);
  }

  function renderSelection() {
    const savedCourse = savedTracks.get(track.value);
    const course = savedCourse
      ? { id: custom.layoutId(savedCourse), name: savedCourse.name, points: custom.sample(savedCourse).map(p => [p.x, p.z]) }
      : { id: StuntExTrack.id, name: StuntExTrack.name, points: StuntExTrack.path.map(([x, , z]) => [x, z]) };
    drawCourse(course.points);
    courseName.textContent = course.name;
    const distance = course.points.reduce((length, [x, z], i, points) => {
      const [nextX, nextZ] = points[(i + 1) % points.length];
      return length + Math.hypot(nextX - x, nextZ - z);
    }, 0);
    courseLength.textContent = (distance / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' km';
    let best;
    try { best = Number(localStorage.getItem('stuntex:zeitfahren:' + course.id + ':' + car.value)); }
    catch { /* Best times are stored locally. */ }
    if (Number.isFinite(best) && best > 0) {
      const hundredths = Math.round(best * 100);
      courseRecord.textContent = Math.floor(hundredths / 6000) + ':' +
        String(Math.floor(hundredths / 100) % 60).padStart(2, '0') + ',' + String(hundredths % 100).padStart(2, '0');
    } else {
      courseRecord.textContent = '–';
    }
    const editorOptions = new URLSearchParams({ car: car.value, gear: gear.value });
    if (savedCourse) editorOptions.set('course', savedCourse.key);
    editor.href = 'editor?' + editorOptions;
  }

  form.addEventListener('change', () => {
    renderSelection();
    try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(new FormData(form)))); }
    catch { /* This session keeps its current selection. */ }
  });
  window.addEventListener('pageshow', () => {
    ({ savedTracks } = setTracks());
    renderSelection();
  });
  window.addEventListener('storage', () => {
    ({ savedTracks } = setTracks());
    renderSelection();
  });
  renderSelection();
})();
