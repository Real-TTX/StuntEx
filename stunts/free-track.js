// Track coordinates are metres. Positive z points along the grid, mirrored once for Three.js.
'use strict';
(function (root) {
  const scale = 1 / root.StuntsPhysics.SCALE;
  const halfWidth = 8;
  const origin = { x: 380, z: 320 };

  function hump(distance, start, span) {
    const t = (distance - start) / span;
    return t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
  }

  function ease(t) {
    t = Math.min(1, Math.max(0, t));
    return t * t * (3 - 2 * t);
  }

  function course(id, name, design) {
    const points = [], stunts = [];
    let { x, z } = origin;
    let heading = 0, height = 0;

    function straight(length, profile = () => [0, height]) {
      const steps = Math.ceil(length / 3);
      for (let i = 0; i < steps; i++) {
        const d = length * i / steps;
        const [side, h] = profile(d);
        points.push({ x: x + d * Math.sin(heading) + side * Math.cos(heading),
          z: z + d * Math.cos(heading) - side * Math.sin(heading), h, curve: 0, bank: 0 });
      }
      x += length * Math.sin(heading);
      z += length * Math.cos(heading);
      height = profile(length)[1];
    }

    function turn(radius, bankDegrees = 0, degrees = 90) {
      const arc = degrees * Math.PI / 180, sign = Math.sign(arc);
      const length = Math.abs(radius * arc);
      const steps = Math.ceil(length / 3);
      const cx = x + sign * radius * Math.cos(heading), cz = z - sign * radius * Math.sin(heading);
      for (let i = 0; i < steps; i++) {
        const t = i / steps, a = heading + arc * t;
        // The inner kerb stays on the terrain while the outer kerb rises into the banking.
        const blend = ease(length * Math.min(t, 1 - t) / 30);
        const bank = Math.tan(bankDegrees * Math.PI / 180) * blend;
        points.push({ x: cx - sign * radius * Math.cos(a), z: cz + sign * radius * Math.sin(a),
          h: height + halfWidth * bank, bank: sign * bank, curve: sign });
      }
      heading += arc;
      x = cx - sign * radius * Math.cos(heading);
      z = cz + sign * radius * Math.sin(heading);
    }

    function stunt(kind) {
      const section = root.StuntExStunts.append(kind, points, x, z, height, heading);
      stunts.push(section);
      const end = section.frames.at(-1).centre;
      x = end[0];
      z = -end[2];
    }

    function skiJump() {
      const first = points.length;
      // Round the foot of the ramp, then hold a straight launch angle.
      // The steep back catches slow cars. At speed the landing is ballistic.
      straight(54, d => [0, root.StuntExStunts.rampHeight(d)]);
      points.slice(first).forEach((p,i) => { p.jump = i+1; });
    }
    design(straight, turn, stunt, skiJump);
    points.forEach((p, i) => {
      const prev = points[(i + points.length - 1) % points.length], next = points[(i + 1) % points.length];
      const dx = next.x - prev.x, dz = next.z - prev.z, len = Math.hypot(dx, dz);
      p.dx = dx / (len || 1);
      p.dz = dz / (len || 1);
    });
    const path = points.map(p => [p.x, p.h, -p.z]);
    const checkpoints = root.StuntExStunts.checkpoints(points, halfWidth);
    const first = points[0];
    checkpoints.push({ x: first.x, y: first.h, z: -first.z, dx: first.dx, dz: -first.dz, halfWidth: halfWidth + 2 });
    const start = { x: origin.x * scale, y: 0, z: (origin.z + 1.5) * scale, rot: 0,
      tile: [Math.floor(origin.x * scale / 1024), Math.floor(origin.z * scale / 1024)] };

    // The menu needs all the route lines. Build scenery and collision faces only for the chosen track.
    let model;
    function geometry() {
      if (!model) {
        const { shapes, place } = buildRoad(points, id);
        if (stunts.length) root.StuntExStunts.decorate(shapes, place, points, stunts);
        root.StuntExScenery?.(shapes, place, path, id, points);
        model = { shapes, layout: { place, start, stunts, jumps: root.StuntExStunts.jumps(points) } };
      }
      return model;
    }
    return { id, name, path, checkpoints, stunts, horizon: 0, items: [],
      get shapes() { return geometry().shapes; },
      get layout() { return geometry().layout; } };
  }

  function buildRoad(points, id) {
    const shapes = Object.create(null), place = [];
    function section(name, at, kind) {
      const shape = { verts: [], prims: [], roadUV: [] };
      shapes[name] = shape;
      place.push({ shape: name, x: at.x * scale, y: 0, z: at.z * scale, rot: 0, paint: 0, kind });
      return function quad(a, b, c, d, color, strip) {
        const first = shape.verts.length;
        for (const [px, py, pz] of [a, b, c, d]) shape.verts.push([(px - at.x) * scale, py * scale, (pz - at.z) * scale]);
        shape.prims.push({ type: 4, idx: [first, first + 1, first + 2, first + 3], materials: [color] });
        // Match the two triangles emitted for a quad by StuntsAssets.geometry.
        const [u0, u1, v0, v1] = strip || [0, 0, 0, 0];
        shape.roadUV.push(u0,v0, u1,v0, u1,v1, u0,v0, u1,v1, u0,v1);
      };
    }

    const roadHeight = (p, side) => p.h - side * p.bank;
    const surface = (p, side, h = roadHeight(p, side)) => {
      if (p.frame) {
        const { right, up } = p.frame;
        const lift = h-p.h;
        return [p.x + side*right[0] + lift*up[0], p.h + side*right[1] + lift*up[1],
          p.z - side*right[2] - lift*up[2]];
      }
      return [p.x + side * p.dz, h, p.z - side * p.dx];
    };
    const runway = id === 'flugfeld', pass = id === 'sonnenpass', coast = id === 'nordkap';
    const stuntPark = id === 'hochofen' || id === 'stuntpark';
    const viaduct = pass || coast || stuntPark;
    const asphalt = runway ? '#515963' : pass ? '#4a5361' : coast ? '#484e59' : '#485260';
    const shoulder = runway ? '#bcbba7' : pass ? '#8b9484' : coast ? '#99b1bc' : '#bfa17e';
    const paint = runway ? '#f2b633' : '#f7ecdb';
    let quad, metres = 0;
    points.forEach((p, i) => {
      // Split at intervals for the geometry cache and trackside TV camera positions.
      if (i % 12 === 0) quad = section('asphalt-' + i, p, 'track');
      const next = points[(i + 1) % points.length];
      // Stunt samples are much closer together than ordinary straights.
      // Unwrap by distance to keep the size of the tread and joints constant.
      const end = metres + Math.hypot(next.x - p.x, next.h - p.h, next.z - p.z);
      const deck = p.frame || p.jump;
      const u = offset => ((deck ? 1 : 0) + .5 + offset / 16) / (stuntPark ? 2 : 1);
      const v0 = metres / 24, v1 = end / 24;
      metres = end;
      const band = (left, right, color) =>
        quad(surface(p, left), surface(p, right), surface(next, right), surface(next, left), color,
          [u(left), u(right), v0, v1]);
      if (i === 0) {
        for (let j = 0; j < 12; j++) band(-halfWidth + j * 16 / 12, -halfWidth + (j + 1) * 16 / 12, j % 2 ? '#20272f' : '#f6efdb');
      } else {
        const accent = p.section?.kind === 'roll' ? '#3ad5f0' : '#ffb315';
        const kerb = deck ? (i % 6 < 3 ? accent : '#1c2028') :
          p.curve ? (i % 4 < 2 ? '#f6ead3' : '#e24531') : shoulder;
        band(-8, -7, kerb);
        band(-7, -6.8, deck ? accent : '#f2e7d4');
        band(-6.8, -.10, asphalt);
        band(-.10, .10, i % 4 === 0 ? paint : asphalt);
        band(.10, 6.8, asphalt);
        band(6.8, 7, deck ? accent : '#f2e7d4');
        band(7, 8, kerb);
      }
      if (p.frame || next.frame) {
        for (const edge of [-8,8]) {
          quad(surface(p,edge,p.h-.62),surface(p,edge),surface(next,edge),surface(next,edge,next.h-.62),'#ac4426');
        }
      } else if (p.h > .01 || next.h > .01) {
        for (const side of [-halfWidth, halfWidth]) {
          const y0 = roadHeight(p, side), y1 = roadHeight(next, side);
          const base = h => viaduct ? Math.max(0, h - 1.05) : 0;
          if (y0 < .001 && y1 < .001) continue;
          quad(surface(p, side, base(y0)), surface(p, side), surface(next, side), surface(next, side, base(y1)),
            viaduct ? '#8e8782' : '#ab765c');
        }
      }
    });
    return { shapes, place };
  }

  const kupfergrat = course('kupfergrat', 'Kupfergrat', (straight, turn) => {
    straight(216, d => [0, 3.4 * hump(d, 90, 42)]);
    turn(48, 25);
    straight(120);
    turn(48);
    straight(216, d => [18 * hump(d, 50, 124), 0]);
    turn(48);
    straight(120);
    turn(48);
  });

  const sonnenpass = course('sonnenpass', 'Sonnenpass', (straight, turn) => {
    straight(305, d => [0, 22 * ease((d - 58) / 184)]);
    turn(58, 14);
    straight(70);
    turn(40);
    straight(80, d => [0, 22 - 8 * ease(d / 80)]);
    turn(40, 8, -90);
    straight(85, d => [0, 14 * (1 - ease(d / 85))]);
    turn(58, 18);
    straight(145);
    turn(58);
    straight(235, d => [0, 2.8 * hump(d, 54, 46)]);
    turn(58);
  });

  const flugfeld = course('flugfeld', 'Flugfeld', (straight, turn) => {
    const bend = 46, diagonal = 60, sweep = Math.PI / 4;
    const inset = 2 * bend * (1 - Math.cos(sweep)) + diagonal * Math.sin(sweep);
    const depth = 2 * bend * Math.sin(sweep) + diagonal * Math.cos(sweep);
    straight(380, d => [0, 3.5 * hump(d, 96, 48) + 4.5 * hump(d, 223, 64)]);
    turn(99, 22, 180);
    straight(110);
    turn(bend, 9, 45);
    straight(diagonal);
    turn(bend, 9, -45);
    straight(270 - depth);
    turn((198 - inset) / 2, 15, 180);
  });

  const nordkap = course('nordkap', 'Nordkap', (straight, turn) => {
    // Both diagonals of the inlet have the same length, so their lateral offsets cancel.
    const coast = 404, bend = 53, diagonal = 115;
    const south = coast + 80 - bend - Math.SQRT2 * (2 * bend + diagonal);
    straight(coast, d => [0, 12 * ease((d - 72) / 116)]);
    turn(80, 16);
    straight(130);
    turn(bend, 19, 135);
    straight(diagonal, d => [0, 12 - 6 * ease(d / diagonal)]);
    turn(bend, 13, -90);
    straight(diagonal, d => [0, 6 - 6 * ease(d / diagonal)]);
    turn(bend, 7, 45);
    straight(south);
    turn(65);
    straight(133, d => [0, 3.2 * hump(d, 40, 54)]);
    turn(65, 12);
  });

  const hochofen = course('hochofen', 'Hochofen', (straight, turn, stunt, jump) => {
    straight(142);
    stunt('loop');
    straight(212);
    turn(60, 20);
    straight(100);
    jump();
    straight(166);
    turn(60, 15);
    straight(106, d => [0, 13 * ease(d / 106)]);
    stunt('roll');
    straight(106, d => [0, 13 * (1-ease(d / 106))]);
    turn(60, 17);
    straight(155);
    jump();
    straight(133);
    turn(60, 16);
  });

  // Place practice starts on the three approaches, in the same units as layout.start.
  hochofen.practice = {
    loop: { name: 'Looping', x: 380 * scale, y: 0, z: 345 * scale, rot: 0 },
    jump: { name: 'Sprungschanze', x: 470 * scale, y: 0, z: 770 * scale, rot: 256 },
    roll: { name: 'Schraube', x: 842 * scale, y: 0, z: 709 * scale, rot: 512 },
  };
  root.StuntExBuildRoad = buildRoad;
  root.StuntExTracks = { hochofen, kupfergrat, sonnenpass, flugfeld, nordkap };
  root.StuntExTrack = kupfergrat;
})(globalThis);
