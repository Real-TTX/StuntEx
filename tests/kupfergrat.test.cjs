const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
global.addEventListener = () => {};
global.ImageData = class {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
};
for (const name of ['math', 'physics', 'assets', 'game', 'free-scenery', 'stunt-course', 'free-track', 'track-editor-data', 'free-assets']) {
  require('../stunts/' + name + '.js');
}

async function loadRace(id, transmission = 'auto', track = StuntExTrack, practice = false) {
  const game = new StuntsGame.Game({
    assets: new StuntExAssets().load(track), transmission, practice, quickRecovery: true,
    world: { buildTrack: track => track.layout, carModel: () => ({}), scene: { add() {} } },
    hud: { msg() {}, flash() {} },
  });
  await game.load(track.id, id);
  return game;
}

test('free driving starts immediately and can pass the finish repeatedly without recording a time', async () => {
  const game = await loadRace('sprint', 'auto', StuntExTrack, true);
  assert.equal(game.mode, 'drive');
  for (let lap = 0; lap < 2; lap++) {
    for (const { x, z, dx, dz } of game.checkpoints) {
      game.checkGate([x - dx, 0, z - dz], [x + dx, 0, z + dz]);
    }
    game.update(1 / 60);
    assert.equal(game.nextCheckpoint, 0);
    assert.equal(game.mode, 'drive');
    assert.equal(game.rec.length, 0);
  }
  game.recover();
  assert.equal(game.penalty, 0);
});

for (const [id, track] of [
  ...[...Object.values(StuntExTracks), StuntExCustomTrack.build(StuntExCustomTrack.template()),
    StuntExCustomTrack.build(StuntExCustomTrack.stuntTemplate())]
    .flatMap(track => ['apex', 'sprint', 'formula', 'rally', 'muscle', 'turbo', 'roadster', 'prototype'].map(id => [id, track])),
]) test(id + ' finishes ' + track.name, async t => {
  const game = await loadRace(id, 'auto', track);
  const path = track.path;
  const endOfRunUp = path.findIndex(point => point[2] < path[0][2] - 165);
  let closest = 0, airTime = 0, timeOnBank = 0;
  const distance = point => Math.hypot(game.car.pos[0] - point[0], game.car.pos[2] - point[2]);
  // Follow the centreline using actual steering and pedals. Give the first straight
  // enough throttle for the crest and take the bends at a comfortable speed.
  game.input = () => {
    if (game.car.stunt) {
      closest = game.car.stunt.index;
      const { distance, section } = game.car.stunt;
      const climbing = distance < section.length * .55;
      return { steer: 0, throttle: climbing || game.car.speed < 26 ? 1 : 0, brake: 0 };
    }
    let best = closest;
    for (let k = 1; k <= 6; k++) {
      const i = (closest + k) % path.length;
      if (distance(path[i]) < distance(path[best])) best = i;
    }
    closest = best;
    const target = path[(closest + 3) % path.length];
    const delta = V.sub(target, game.car.pos);
    const angle = Math.atan2(V.dot(delta, game.car.local([1, 0, 0])), V.dot(delta, game.car.local([0, 0, -1])));
    // Use the last straight before an inversion for acceleration. A crawl
    // at normal cornering speed no longer holds the tyres against the deck.
    const runUp = track.stunts?.some(s => closest < s.startIndex && distance(path[s.startIndex]) < 135);
    const cruise = runUp ? 31 : closest < endOfRunUp ? 27 : 14;
    return { steer: Math.max(-1, Math.min(1, angle * 2.5)), throttle: game.car.speed < cruise ? 1 : 0,
      brake: game.car.speed > cruise + 0.5 ? 0.5 : 0 };
  };
  const firstGate = track.checkpoints[0];
  const gatePoint = (forward, side) => [
    firstGate.x + forward * firstGate.dx - side * firstGate.dz, 0,
    firstGate.z + forward * firstGate.dz + side * firstGate.dx,
  ];
  game.checkGate(gatePoint(1, 0), gatePoint(-1, 0));
  game.checkGate(gatePoint(-1, 30), gatePoint(1, 30));
  assert.equal(game.nextCheckpoint, 0, 'backward crossings and shortcuts must not count');
  for (let frame = 0; frame < 150 * 60 && game.mode !== 'finished'; frame++) {
    game.update(1 / 60);
    if (closest < endOfRunUp) airTime = Math.max(airTime, game.car.airTime);
    if (game.car.local([1, 0, 0])[1] < -Math.sin(18 * Math.PI / 180) && game.car.wheels.every(w => w.load > 0)) {
      timeOnBank += 1 / 60;
    }
    assert.equal(game.car.crashed, false, 'crash at centreline point ' + closest);
  }
  if (track === StuntExTrack) {
    assert.ok(airTime > 0.12, 'all four wheels should leave the crest');
    assert.ok(timeOnBank > 1, 'the car should lean into the bank with all four wheels in contact');
  }
  assert.equal(game.mode, 'finished');
  assert.equal(game.penalty, 0, 'a successful jump should never trigger a recovery');
  assert.equal(game.nextCheckpoint, track.checkpoints.length);
  t.diagnostic(game.nextCheckpoint + ' gates in ' + game.time.toFixed(2) + ' s; ' + airTime.toFixed(2) +
    ' s airborne; ' + timeOnBank.toFixed(2) + ' s on the banking');
});

for (const [name, start] of Object.entries(StuntExTracks.hochofen.practice)) {
  test('Hochofen practice replays the approach to ' + name + ' on reset', async () => {
    const game = await loadRace('apex', 'auto', StuntExTracks.hochofen, true);
    game.practiceStart = start;
    game.restart();
    const grid = game.car.pos.slice();
    game.keys.add('ArrowUp');
    let active = false, completed = false;
    for (let i = 0; i < 17 * 60; i++) {
      game.update(1 / 60);
      if (name === 'jump') {
        if (game.car.airTime > .6) active = true;
        if (active && game.car.wheels.every(w => w.load > 0)) completed = true;
      } else {
        if (game.car.stunt?.section.kind === name && game.car.local([0,1,0])[1] < -.99) active = true;
        if (active && !game.car.stunt) completed = true;
      }
      if (completed) break;
    }
    assert.equal(completed, true);
    assert.equal(game.recoveredAt, -Infinity);
    assert.equal(game.rec.length, 0);
    game.recover();
    assert.deepEqual(game.car.pos, grid);
    assert.equal(game.car.stunt, null);
    assert.equal(game.penalty, 0);
  });
}

test('coasting with too little kinetic energy rolls back down the loop without an entry boost', async () => {
  const game = await loadRace('apex', 'auto', StuntExTracks.hochofen, true);
  const car = game.car;
  game.keys.add('ArrowUp');
  let entered = false, reversed = false, top = 0, previous = Infinity;
  for (let frame = 0; frame < 20 * 60; frame++) {
    if (car.kmh > 65) game.keys.clear();
    game.update(1 / 60);
    if (car.stunt) {
      entered = true;
      if (car.speed < 0) reversed = true;
      if (!reversed) assert.ok(car.speed <= previous, 'no acceleration on a coasting ascent');
      previous = car.speed;
      top = Math.max(top, car.pos[1]);
    } else if (entered) break;
  }
  assert.ok(reversed && car.speed < 0 && top > 3 && top < 19);
  assert.equal(car.stunt, null);
  assert.equal(car.stuntFall, null);
  assert.equal(game.recoveredAt, -Infinity);
});

for (const kind of ['loop', 'roll']) {
  test('braking on the ' + kind + ' preserves momentum through free flight, impact and rollover', async () => {
    const game = await loadRace('apex', 'auto', StuntExTracks.hochofen);
    game.practiceStart = StuntExTracks.hochofen.practice[kind];
    game.restart();
    game.keys.add('ArrowUp');
    let release, drop = 0, airborne = 0, spinAfter = 0, rebound = 0, firstHit, impacts = 0;
    for (let i = 0; i < 31 * 240; i++) {
      const car = game.car;
      if (car.stunt?.distance > (kind === 'loop' ? 32 : 40)) {
        game.keys.delete('ArrowUp');
        game.keys.add('ArrowDown');
      }
      const before = car.vel.slice(), spin = car.w.slice();
      game.update(1 / 240);
      if (car.tumble) {
        firstHit ??= game.time;
        game.keys.clear();
        spinAfter += V.len(car.w) / 240;
        impacts = Math.max(impacts, car.tumble.impacts);
        rebound = Math.max(rebound, car.vel[1]);
      }
      if (firstHit && game.time - firstHit >= 15) break;
      if (!car.stuntFall) continue;
      assert.equal(car.stunt, null);
      assert.ok(car.wheels.every(w => w.load === 0));
      if (!release) {
        release = car.pos.slice();
        assert.ok(V.len(V.sub(before, car.vel)) < .1, 'release does not kick or stop the car');
        assert.deepEqual(car.w, spin);
        assert.ok(V.len(spin) > .1, 'chassis retains pitch or roll velocity');
      }
      const gravity = (car.vel[1] - before[1]) * 240;
      assert.ok(gravity < -9 && gravity > -11, 'only gravity and aerodynamic drag act in free flight');
      drop = Math.max(drop, release[1] - car.pos[1]);
      airborne = car.stuntFall.time;
    }
    assert.ok(drop > 8 && airborne > 1);
    assert.ok(impacts >= 2 && rebound > .5, 'multiple contacts and a positive rebound');
    assert.ok(spinAfter > Math.PI, 'non-central impact produces a tumble');
    assert.ok(game.time - firstHit >= 15);
    assert.equal(game.recoveredAt, -Infinity);
    assert.equal(game.penalty, 0);
    assert.ok(V.len(V.sub(game.car.pos, game.startPos)) > 10);
    if (game.car.tumble) {
      assert.equal(game.car.tumble.resting, true);
      assert.equal(game.car.kmh, 0);
    } else {
      assert.ok(game.car.wheels.some(w => w.load > 0));
    }
    game.onKey({ code: 'KeyR', preventDefault() {} }, true);
    assert.equal(game.penalty, 3);
    assert.deepEqual(game.car.pos, game.startPos);
    assert.equal(game.car.stuntFall, null);
    assert.equal(game.car.tumble, null);
    game.update(.05);
    const sample = game.rec.find(s => s.stuntFall?.time > .5);
    assert.ok(sample);
    game.hud.replay = () => {};
    game.startReplay();
    game.updateReplay(sample.t);
    assert.equal(game.car.stuntFall.section.kind, kind);
    assert.ok(Math.abs(game.car.kmh - sample.kmh) < .001);
    assert.deepEqual(game.car.pos, sample.pos);
    const bounce = game.rec.find(s => s.tumble?.impacts >= 2);
    game.updateReplay(bounce.t - sample.t);
    assert.equal(game.car.tumble.impacts, bounce.tumble.impacts);
    assert.ok(V.len(V.sub(game.car.pos, bounce.pos)) < .001);
    const [last, reset] = game.rec.slice(-2);
    game.replay.t = (last.t + reset.t) / 2;
    game.updateReplay(0);
    assert.deepEqual(game.car.pos, last.pos, 'R must not interpolate across the map');
  });
}

test('Hochofen gates require the loop and the replay preserves the inverted pose', async () => {
  const game = await loadRace('sprint', 'auto', StuntExTracks.hochofen);
  const gateIndex = game.checkpoints.findIndex(g => g.section?.kind === 'loop');
  game.nextCheckpoint = gateIndex;
  game.checkGate([380, 0, -435], [380, 0, -521]);
  assert.equal(game.nextCheckpoint, gateIndex);
  game.restart();
  game.keys.add('ArrowUp');
  for (let i = 0; i < 20 * 60; i++) {
    game.update(1 / 60);
    if (game.nextCheckpoint > gateIndex && !game.car.stunt) break;
  }
  const top = game.rec.find(s => s.stunt && Q.rotate(s.q, [0,1,0])[1] < -.999);
  assert.ok(top);
  game.hud.replay = () => {};
  game.startReplay();
  game.updateReplay(top.t);
  assert.equal(game.car.stunt.section.kind, 'loop');
  assert.ok(game.car.local([0,1,0])[1] < -.999);
  assert.ok(Math.abs(game.car.stunt.distance - top.stunt.distance) < .001);
});

test('Kupfergrat has a smooth 25-degree bank in its collision surface', async () => {
  const game = await loadRace('apex');
  const angles = StuntExTrack.path.map((a, i, path) => {
    const b = path[(i + 1) % path.length], mid = V.lerp(a, b, .5);
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    const road = side => game.collision.raycast([mid[0] - side * dz / len, mid[1] + 12, mid[2] + side * dx / len], [0, -1, 0], 24);
    const outer = road(-6), inner = road(6);
    assert.equal(outer.surf, StuntsPhysics.SURF_ROAD);
    assert.equal(inner.surf, StuntsPhysics.SURF_ROAD);
    return Math.atan2(outer.p[1] - inner.p[1], 12) * 180 / Math.PI;
  });
  assert.ok(Math.max(...angles) > 24.9 && Math.max(...angles) < 25.1);
  for (let i = 1; i < angles.length; i++) {
    assert.ok(Math.abs(angles[i] - angles[i - 1]) < 4, 'banking should change gradually between road sections');
  }
});

test('A/Z shift a manual gearbox through neutral and reverse without steering; automatic keeps its shift points', async () => {
  const game = await loadRace('sprint', 'manual');
  const key = (code, repeat = false) => game.onKey({code, repeat, preventDefault() {}}, true);
  assert.equal(game.car.gear, 1);
  key('KeyA');
  key('KeyA', true);
  assert.equal(game.car.gear, 2);
  assert.equal(game.input().steer, 0);
  for (let i = 0; i < 80; i++) game.update(1 / 60);
  assert.equal(game.car.gear, 2, 'the selected gear holds at low RPM');
  key('ArrowLeft');
  assert.equal(game.input().steer, -1);
  game.keys.clear();
  key('KeyZ'); key('KeyZ'); key('KeyZ');
  assert.equal(game.car.gear, -1);
  game.mode = 'drive';
  game.keys.add('ArrowUp');
  for (let i = 0; i < 60; i++) game.update(1 / 60);
  assert.ok(game.car.speed < -0.5);
  const auto = await loadRace('apex');
  auto.mode = 'drive';
  auto.keys.add('ArrowUp');
  for (let i = 0; i < 360; i++) auto.update(1 / 60);
  assert.ok(auto.car.gear > 1, 'automatic upshift');
});

test('only R returns a finite overturned or off-course car to the last safe checkpoint', async () => {
  const game = await loadRace('apex');
  const gate = StuntExTrack.checkpoints[0];
  game.mode = 'drive';
  game.checkGate([gate.x - gate.dx, 0, gate.z - gate.dz], [gate.x + gate.dx, 0, gate.z + gate.dz]);
  assert.equal(game.nextCheckpoint, 1);
  const safe = game.safe.pos.slice();
  assert.equal(safe[2], gate.z);
  for (const accident of ['inverted', 'offCourse']) {
    game.keys.clear();
    game.car.pos[0] += 850;
    if (accident === 'inverted') {
      game.car.pos[1] = 2.7;
      game.car.q = Q.axisAngle([0, 0, 1], Math.PI);
    }
    const penalty = game.penalty;
    const previous = game.recoveredAt;
    for (let i = 0; i < 600; i++) game.update(1 / 60);
    assert.equal(game.penalty, penalty);
    assert.equal(game.recoveredAt, previous);
    assert.ok(V.len(V.sub(game.car.pos, safe)) > 800);
    if (accident === 'inverted') assert.equal(game.car.tumble?.resting, true);
    game.onKey({code:'KeyR', preventDefault() {}}, true);
    assert.deepEqual(game.car.pos, safe);
    assert.equal(game.car.crashed, false);
    assert.equal(game.mode, 'drive');
    assert.equal(game.nextCheckpoint, 1);
    game.keys.add('ArrowUp');
    for (let i = 0; i < 90; i++) game.update(1 / 60);
    assert.ok(game.car.speed > 2);
    assert.equal(game.penalty, penalty + 3, 'one intervention per incident');
  }
  game.car.pos[2] = NaN;
  game.update(1 / 60);
  assert.deepEqual(game.car.pos, safe, 'invalid numerical state remains recoverable');
});
