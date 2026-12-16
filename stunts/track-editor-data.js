'use strict';
(function (root) {
  const width = 720, height = 440, grid = 5, maxPoints = 40, halfRoad = 7;
  const storageKey = 'stuntex:editor:tracks:v1';
  const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const snap = (value, max) => clamp(Math.round(value / grid) * grid, 15, max - 15);
  function template() {
    const points = [[145, 275], [145, 155], [255, 75], [415, 85], [470, 160],
      [585, 130], [630, 260], [555, 355], [415, 310], [305, 370]];
    return { name: 'Höhenring', points: points.map(([x, z], i) => ({ x, z, ramp: i === 0 })) };
  }
  const minimum = { loop: 210, roll: 370, jump: 135 };
  const stuntNames = { loop: 'Looping', roll: 'Schraube', jump: 'Sprungschanze' };
  function stuntTemplate() {
    const points = [[95,70,'loop'], [625,70,'jump'], [625,370,'roll'], [95,370,'jump']];
    return { name: 'Stuntpark', points: points.map(([x,z,stunt]) => ({ x, z, stunt, ramp:false })) };
  }
  function trimAt(nodes, i) {
    const n = nodes.length, p = nodes[i];
    return Math.min(42,distance(p,nodes[(i+n-1)%n])*.27,distance(p,nodes[(i+1)%n])*.27);
  }
  function span(track,index) {
    const nodes = track.points, next = (index+1)%nodes.length;
    return distance(nodes[index],nodes[next])-trimAt(nodes,index)-trimAt(nodes,next);
  }
  function validData(track) {
    return track && typeof track.name === 'string' && Array.isArray(track.points)
      && track.points.length >= 3 && track.points.length <= maxPoints
      && track.points.every(p => p && Number.isInteger(p.x) && p.x >= 15 && p.x <= width - 15
        && Number.isInteger(p.z) && p.z >= 15 && p.z <= height - 15 && typeof p.ramp === 'boolean'
        && (!p.stunt || (!p.ramp && Object.hasOwn(minimum, p.stunt))));
  }
  function projection(p, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    return mix(a, b, len2 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len2, 0, 1) : 0);
  }
  const side = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  function issue(track) {
    if (!validData(track)) return 'Eine Strecke braucht 3 bis ' + maxPoints + ' Punkte auf dem Plan.';
    const points = track.points, n = points.length;
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n], prev = points[(i + n - 1) % n];
      const ab = distance(a, b), pa = distance(prev, a);
      if (ab < 35) return 'Zwei Streckenpunkte liegen zu dicht zusammen (mindestens 35 m).';
      if (a.stunt && span(track,i) < minimum[a.stunt]) {
        return stuntNames[a.stunt] + ' ab Punkt ' + (i+1) + ' braucht ' + minimum[a.stunt] + ' m freie Gerade.';
      }
      const dot = ((prev.x - a.x) * (b.x - a.x) + (prev.z - a.z) * (b.z - a.z)) / (pa * ab);
      if (dot > 0.7) return 'Diese Kurve ist zu eng. Verschiebe einen der benachbarten Punkte.';
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const c = points[j], d = points[(j + 1) % n];
        const cross = side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
        const gap = Math.min(distance(a, projection(a, c, d)), distance(b, projection(b, c, d)),
          distance(c, projection(c, a, b)), distance(d, projection(d, a, b)));
        const clearance = 18 + (a.stunt === 'loop' ? 12 : 0) + (c.stunt === 'loop' ? 12 : 0);
        if (cross || gap < clearance) return 'Zwei Abschnitte kreuzen oder berühren sich. Ziehe sie weiter auseinander.';
      }
    }
    return '';
  }
  // Cut back each vertex, round its corner and join the corners with straight road.
  // A ramp belongs to the straight leading away from its selected vertex.
  function sample(track) {
    const nodes = track.points, n = nodes.length;
    const corners = nodes.map((p, i) => {
      const a = nodes[(i + n - 1) % n], b = nodes[(i + 1) % n];
      const lenA = distance(p, a), lenB = distance(p, b), trim = trimAt(nodes, i);
      return { enter: mix(p, a, trim / (lenA || 1)), exit: mix(p, b, trim / (lenB || 1)) };
    });
    const points = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = corners[i].exit, b = corners[j].enter, c = corners[j].exit;
      const len = distance(a, b), steps = Math.max(1, Math.ceil(len / 2.8));
      const rampLength = Math.min(38, len * .9);
      if (nodes[i].stunt && len >= minimum[nodes[i].stunt] && root.StuntExStunts) {
        root.StuntExStunts.editorSection(points, i, nodes[i].stunt, a, b, height);
      } else for (let k = 0; k < steps; k++) {
        const t = k / steps, profile = rampLength ? (t * len - (len - rampLength) / 2) / rampLength : 0;
        const h = nodes[i].ramp && profile > 0 && profile < 1 ? Math.min(3.8, rampLength * .1) * Math.sin(Math.PI * profile) ** 2 : 0;
        points.push({ ...mix(a, b, t), h, segment: i, curve: false });
      }
      const bends = Math.max(2, Math.ceil((distance(b, nodes[j]) + distance(nodes[j], c)) / 2.8));
      for (let k = 0; k < bends; k++) {
        const t = k / bends;
        points.push({ ...mix(mix(b, nodes[j], t), mix(nodes[j], c, t), t), h: 0, segment: i, curve: true });
      }
    }
    return points;
  }
  function library() {
    try {
      const data = JSON.parse(root.localStorage.getItem(storageKey));
      if (data && Array.isArray(data.tracks)) {
        return { selected: data.selected, tracks: data.tracks.filter(t => typeof t?.key === 'string' && validData(t) && !issue(t)) };
      }
    } catch { /* Older, damaged or unavailable storage starts with the editable template. */ }
    return { selected: null, tracks: [] };
  }
  function save(track, key) {
    const error = issue(track);
    if (error) throw new Error(error);
    const name = track.name.trim();
    if (!name) throw new Error('Gib der Strecke einen Namen.');
    const data = library();
    let slot = data.tracks.findIndex(t => t.key === key);
    if (slot < 0) {
      key = Array.from(root.crypto.getRandomValues(new Uint32Array(2)), v => v.toString(36)).join('-');
      slot = data.tracks.length;
    }
    data.tracks[slot] = { key, name: name.slice(0, 50), points: track.points };
    data.selected = key;
    root.localStorage.setItem(storageKey, JSON.stringify(data));
    return key;
  }
  function build(track) {
    const error = issue(track);
    if (error) throw new Error(error);
    const samples = sample(track), n = samples.length, scale = 1 / root.StuntsPhysics.SCALE;
    const path = samples.map(p => [p.x, p.h, p.z - height]);
    const frames = path.map(([x, y, z], i) => {
      const prev = path[(i + n - 1) % n], next = path[(i + 1) % n];
      const dx = next[0] - prev[0], dz = next[2] - prev[2], len = Math.hypot(dx, dz) || 1;
      return { x, y, z, dx: dx / len, dz: dz / len, halfWidth: halfRoad + 2 };
    });
    if (track.points.some(p => p.stunt)) {
      const road = samples.map((p,i) => ({
        ...p, z:height-p.z, dx:frames[i].dx, dz:-frames[i].dz, bank:0
      }));
      const stunts = Array.from(new Set(road.filter(p => p.section).map(p => p.section)));
      const { shapes, place } = root.StuntExBuildRoad(road, 'stuntpark');
      root.StuntExStunts.decorate(shapes, place, road, stunts);
      const checkpoints = root.StuntExStunts.checkpoints(road, halfRoad);
      return finish(shapes, place, checkpoints, stunts, root.StuntExStunts.jumps(road));
    }
    const shapes = Object.create(null), place = [];
    let shape, origin;
    function vertex(p, offset, y = p.y) {
      return [(p.x - p.dz * offset - origin.x) * scale, y * scale, -(p.z + p.dx * offset - origin.z) * scale];
    }
    function quad(points, color) {
      const idx = points.map(v => shape.verts.push(v) - 1);
      shape.prims.push({ type: 4, idx, materials: [color] });
    }
    frames.forEach((p, i) => {
      if (i % 12 === 0) {
        origin = p;
        const id = 'road-' + i;
        shape = shapes[id] = { verts: [], prims: [] };
        place.push({ shape: id, x: p.x * scale, y: 0, z: -p.z * scale, rot: 0, paint: 0, kind: 'track' });
      }
      const q = frames[(i + 1) % n];
      const band = (a, b, color) => quad([vertex(p, a), vertex(p, b), vertex(q, b), vertex(q, a)], color);
      if (i === 0) {
        for (let j = 0; j < 12; j++) band(-halfRoad + j * 14 / 12, -halfRoad + (j + 1) * 14 / 12, j % 2 ? '#20272f' : '#f7eedc');
      } else {
        const kerb = samples[i].curve || p.y > .05 ? (i % 4 < 2 ? '#f0d7b4' : '#c7693a') : '#9d866d';
        band(-7, -6.5, kerb); band(-6.5, -.11, '#454e59');
        band(-.11, .11, i % 4 === 1 ? '#f5e8c8' : '#454e59');
        band(.11, 6.5, '#454e59'); band(6.5, 7, kerb);
      }
      if (p.y > 0 || q.y > 0) {
        for (const edge of [-halfRoad, halfRoad]) quad([vertex(p, edge, 0), vertex(p, edge), vertex(q, edge), vertex(q, edge, 0)], '#ae7853');
      }
    });
    const checkpoints = [];
    let spacing = 0;
    for (let i = 1; i < n; i++) {
      spacing += distance(frames[i - 1], frames[i]);
      if (spacing >= 38 && i < n - 6) { checkpoints.push(frames[i]); spacing = 0; }
    }
    return finish(shapes, place, checkpoints, []);
    function finish(shapes, place, checkpoints, stunts, jumps = []) {
      const first = frames[0];
      checkpoints.push(first);
      const x = (first.x + first.dx * 1.5) * scale, z = -(first.z + first.dz * 1.5) * scale;
      const start = { x, z, y: first.y * scale, rot: Math.atan2(first.dx, -first.dz) * 1024 / (2 * Math.PI),
        tile: [Math.floor(x / 1024), Math.floor(z / 1024)] };
      return { id: layoutId(track), name: track.name, path, checkpoints, shapes, stunts,
        horizon: 0, items: [], layout: { place, start, stunts, jumps } };
    }
  }
  // Coordinates and ramp flags are bounded integers, so different designs have different keys.
  function layoutId(track) {
    return 'custom-' + track.points.map(p => ((p.x * (height + 1) + p.z) * 2 + Number(p.ramp)).toString(36)
      + (p.stunt ? '.' + p.stunt : '')).join('-');
  }
  function load(key) {
    const data = library();
    const track = data.tracks.find(t => t.key === (key ?? data.selected));
    if (track) return build(track);
    return key == null ? build(template()) : null;
  }
  root.StuntExCustomTrack = { width, height, grid, maxPoints, projection, snap, template, stuntTemplate, minimum, span,
    issue, sample, library, save, build, load, layoutId };
})(globalThis);
