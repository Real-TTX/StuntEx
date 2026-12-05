// Kupfergrat is an original closed circuit. Design distances are metres, with positive
// z in the starting direction. The renderer and simulation both use the same road mesh.
'use strict';
(function (root) {
  const scale = 1 / root.StuntsPhysics.SCALE;
  const halfWidth = 8;
  const points = [];
  let x = 380, z = 320, heading = 0;
  const origin = { x, z };

  function straight(length, profile = () => [0, 0]) {
    const steps = Math.ceil(length / 3);
    for (let i = 0; i < steps; i++) {
      const d = length * i / steps;
      const [side, h] = profile(d);
      points.push({ x: x + d * Math.sin(heading) + side * Math.cos(heading),
        z: z + d * Math.cos(heading) - side * Math.sin(heading), h, curve: false });
    }
    x += length * Math.sin(heading);
    z += length * Math.cos(heading);
  }

  function rightTurn(radius, bankDegrees = 0) {
    const arc = Math.PI / 2;
    const steps = Math.ceil(radius * arc / 3);
    const cx = x + radius * Math.cos(heading), cz = z - radius * Math.sin(heading);
    for (let i = 0; i < steps; i++) {
      const t = i / steps, a = heading + arc * t;
      // Thirty-metre transitions ease both the banking angle and its rate to zero at the joints.
      const blend = Math.min(1, radius * arc * Math.min(t, 1 - t) / 30);
      const bank = Math.tan(bankDegrees * Math.PI / 180) * blend * blend * (3 - 2 * blend);
      points.push({ x: cx - radius * Math.cos(a), z: cz + radius * Math.sin(a),
        h: halfWidth * bank, bank, curve: true });
    }
    heading += arc;
    x = cx - radius * Math.cos(heading);
    z = cz + radius * Math.sin(heading);
  }

  function hump(distance, start, span) {
    const t = (distance - start) / span;
    return t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
  }

  straight(216, d => [0, 3.4 * hump(d, 90, 42)]);
  rightTurn(48, 25);
  straight(120);
  rightTurn(48);
  straight(216, d => [18 * hump(d, 50, 124), 0]);
  rightTurn(48);
  straight(120);
  rightTurn(48);

  points.forEach((p, i) => {
    const prev = points[(i + points.length - 1) % points.length], next = points[(i + 1) % points.length];
    const dx = next.x - prev.x, dz = next.z - prev.z, len = Math.hypot(dx, dz);
    p.dx = dx / len;
    p.dz = dz / len;
  });

  const shapes = Object.create(null), place = [];
  function section(name, at, kind) {
    const shape = { verts: [], prims: [] };
    shapes[name] = shape;
    place.push({ shape: name, x: at.x * scale, y: 0, z: at.z * scale, rot: 0, paint: 0, kind });
    return function quad(a, b, c, d, color) {
      const first = shape.verts.length;
      for (const [px, py, pz] of [a, b, c, d]) shape.verts.push([(px - at.x) * scale, py * scale, (pz - at.z) * scale]);
      shape.prims.push({ type: 4, idx: [first, first + 1, first + 2, first + 3], materials: [color] });
    };
  }

  const roadHeight = (p, side) => p.h - side * (p.bank || 0);
  const surface = (p, side, h = roadHeight(p, side)) => [p.x + side * p.dz, h, p.z - side * p.dx];
  // Split at intervals for the geometry cache and trackside TV camera positions.
  let quad;
  points.forEach((p, i) => {
    if (i % 12 === 0) quad = section('asphalt-' + i, p, 'track');
    const next = points[(i + 1) % points.length];
    const band = (left, right, color) =>
      quad(surface(p, left), surface(p, right), surface(next, right), surface(next, left), color);
    if (i === 0) {
      for (let j = 0; j < 12; j++) band(-halfWidth + j * 16 / 12, -halfWidth + (j + 1) * 16 / 12, j % 2 ? '#20272f' : '#f6efdb');
    } else {
      const kerb = p.curve ? (i % 4 < 2 ? '#e5d6ba' : '#b95537') : '#9a795d';
      band(-8, -7, kerb);
      band(-7, -6.8, '#f2e7d4');
      band(-6.8, -0.10, '#434c59');
      band(-0.10, 0.10, i % 4 === 0 ? '#e3d8b8' : '#434c59');
      band(0.10, 6.8, '#434c59');
      band(6.8, 7, '#f2e7d4');
      band(7, 8, kerb);
    }
    if (p.bank || next.bank) {
      // The bank rises from its inside edge. A capped retaining wall follows the outside curb.
      const outer = -halfWidth;
      const h0 = roadHeight(p, outer), h1 = roadHeight(next, outer);
      const cap0 = h0 + 1.4 * (p.bank || 0), cap1 = h1 + 1.4 * (next.bank || 0);
      quad(surface(p, outer - .65, 0), surface(p, outer - .45, cap0),
        surface(next, outer - .45, cap1), surface(next, outer - .65, 0), '#99735f');
      quad(surface(p, outer, h0), surface(p, outer, cap0),
        surface(next, outer, cap1), surface(next, outer, h1), '#e2c29f');
      quad(surface(p, outer - .45, cap0), surface(p, outer, cap0),
        surface(next, outer, cap1), surface(next, outer - .45, cap1), '#efdbc1');
    } else if (p.h > 0.01 || next.h > 0.01) {
      for (const side of [-halfWidth, halfWidth]) {
        quad(surface(p, side, 0), surface(p, side), surface(next, side), surface(next, side, 0), '#ad6c4f');
      }
    }
  });

  // Outside posts mark the curves; amber posts mark the ramp approach.
  points.forEach((p, i) => {
    if (!(p.curve && i % 8 === 0) && i !== 27 && i !== 29) return;
    const side = p.bank ? -halfWidth - .22 : -11, height = p.curve ? 1.3 : 2.3;
    const foot = p.bank ? roadHeight(p, -halfWidth) + 1.4 * p.bank : 0;
    const mark = section('post-' + i, p, 'scenery');
    const board = (y0, y1, color, width) => mark(
      surface(p, side - width, foot + y0), surface(p, side + width, foot + y0),
      surface(p, side + width, foot + y1), surface(p, side - width, foot + y1), color);
    board(0, height, '#443e41', 0.12);
    board(height * .53, height, p.curve ? '#fff0c1' : '#ffa230', 0.45);
  });

  const path = points.map(p => [p.x, p.h, -p.z]);
  root.StuntExScenery?.(shapes, place, path);
  const checkpoints = [];
  const gate = p => ({ x: p.x, y: p.h, z: -p.z, dx: p.dx, dz: -p.dz, halfWidth: halfWidth + 2 });
  for (let i = 12; i < points.length - 6; i += 12) checkpoints.push(gate(points[i]));
  checkpoints.push(gate(points[0]));
  const start = { x: origin.x * scale, y: 0, z: (origin.z + 1.5) * scale, rot: 0,
    tile: [Math.floor(origin.x * scale / 1024), Math.floor(origin.z * scale / 1024)] };
  root.StuntExTrack = { id: 'kupfergrat', name: 'Kupfergrat', shapes, path, checkpoints, horizon: 0,
    items: [], layout: { place, start } };
})(globalThis);
