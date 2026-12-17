const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
global.ImageData = class {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
};
for (const name of ['math', 'physics', 'assets', 'game', 'stunt-course', 'free-track', 'track-editor-data',
  'free-assets', 'cars', 'contacts', 'rivals', 'grid']) require('../stunts/' + name + '.js');

const { Rival, drivers, advanceField, clearSpawn } = StuntExRivals;
const dt = 1 / 240;
const stop = { throttle: 0, brake: 1, steer: 0 };
const track = StuntExTracks.hochofen;
const tight = StuntExCustomTrack.build({
  name: 'Kurzdreieck',
  points: [[100, 100], [140, 100], [120, 135]].map(([x, z]) => ({ x, z, ramp: true })),
});

function grid(course, entrants = StuntExGrid.parse()) {
  const assets = new StuntExAssets().load(course);
  const collision = StuntsGame.buildCollision(assets, course.layout);
  const rivals = entrants.map((d, i) => new Rival(course, d, assets.loadCar(d.car), collision, i, entrants.length));
  const player = new StuntsPhysics.Car(assets.loadCar('apex').spec, collision);
  const { start } = course.layout;
  player.modelId = 'apex';
  player.reset([start.x * .04, start.y * .04 + .5, -start.z * .04], -start.rot * Math.PI / 512);
  return { player, rivals };
}

function run(course, entrants) {
  const { player, rivals } = grid(course, entrants);
  const inverted = rivals.map(() => new Set());
  const gates = rivals.map(() => new Set());
  // A real car on the grid forces the returning field to find a way past.
  for (let i = 0; i < 180 / dt && rivals.some(r => r.finishTime === null); ++i) {
    player.step(dt, stop);
    advanceField(rivals, dt, player);
    for (let j = 0; j < rivals.length; j++) {
      const { car, nextCheckpoint } = rivals[j];
      gates[j].add(nextCheckpoint);
      if (car.stunt && car.local([0, 1, 0])[1] < -.95) inverted[j].add(car.stunt.section.kind);
    }
  }
  for (const [j, r] of rivals.entries()) {
    const name = r.driver.name + ' (' + r.car.modelId + ')';
    assert.ok(r.finishTime > 0 && r.finishTime <= r.time, name + ' must finish');
    assert.equal(r.nextCheckpoint, course.checkpoints.length, name);
    assert.equal(gates[j].size, course.checkpoints.length + 1, name + ' passes every gate in order');
    assert.deepEqual(inverted[j], new Set(course.stunts.map(s => s.kind)), name);
  }
  return rivals;
}

test('default field passes the parked player and completes both inversions without recovery', () => {
  const rivals = run(track);
  const result = rivals.map(r => r.finishTime);
  assert.deepEqual(result, result.slice().sort((a, b) => b - a));
  assert.ok(rivals.every(r => !r.recoveries));
});

// Rotate the full catalogue through all four seats, including slower drivers
// in the fastest cars. A spin is legal, missing a gate after recovery is not.
for (const [i, first] of StuntExCars.entries()) {
  test('mixed Hochofen grid with ' + first.name + ' in the first slot', () => {
    run(track, drivers.map((d, j) => ({ ...d, car: StuntExCars[(i + j) % StuntExCars.length].id })));
  });
}

test('short ramp start fits five cars and restarts in the same slots', () => {
  const { rivals, player } = grid(tight);
  const cars = [player, ...rivals.map(r => r.car)];
  const start = rivals.map(r => r.snapshot());
  for (let i = 0; i < cars.length; ++i) {
    for (let j = i + 1; j < cars.length; ++j) assert.equal(StuntExContacts.overlap(cars[i], cars[j]), null);
  }
  for (let i = 0; i < 720; i++) advanceField(rivals, dt, player);
  rivals.forEach(r => r.restart());
  assert.deepEqual(rivals.map(r => r.snapshot()), start);
  run(tight);
});

test('recovery checks every lane and leaves all four occupants untouched', () => {
  const { rivals, player } = grid(track);
  const cars = rivals.map(r => r.car);
  cars.forEach((car, i) => car.reset([[0, -2.8, 2.8, 0][i], .05, i === 3 ? 5.8 : 0], 0));
  const before = rivals.map(r => r.snapshot());
  player.reset([0, .22, 0], 0);
  clearSpawn(player, cars);
  for (const car of cars) assert.equal(StuntExContacts.overlap(car, player), null);
  assert.deepEqual(rivals.map(r => r.snapshot()), before);
  assert.ok(player.pos[2] > 0, 'use a space behind the blocked gate');
});

test('a rival rear-ends another rival without triggering player impact feedback', () => {
  const { rivals, player } = grid(track);
  const [a, b] = rivals.map(r => r.car);
  a.reset([0, .05, 0], 0);
  b.reset([0, .05, -4.1], 0);
  a.vel[2] = -12;
  assert.equal(advanceField(rivals, dt, player), null);
  assert.ok(a.speed < b.speed && b.speed > 0);
  assert.equal(StuntExContacts.overlap(a, b), null);
});

test('a faster car uses the free centre lane to pass before the loop', () => {
  const cars = ['formula', 'prototype', 'roadster', 'rally'];
  const { player, rivals } = grid(track, drivers.map((d, i) => ({ ...d, car: cars[i] })));
  const [a, , b] = rivals;
  const gap = () => b.car.pos[2] - a.car.pos[2];
  assert.ok(gap() < -6);
  for (let i = 0; i < 6 / dt; i++) {
    player.step(dt, stop);
    advanceField(rivals, dt, player);
    if (Math.abs(gap()) < 2) assert.ok(Math.abs(a.car.pos[0] - b.car.pos[0]) > 2.4);
  }
  assert.ok(gap() > 5 && a.recoveries === 0 && b.recoveries === 0);
});

test('field replays keep each car, number and gate count separate, including the finish time', () => {
  const { rivals } = grid(track);
  const rec = [0, 1].map(t => ({ t, rivals: rivals.map((r, i) => ({
    ...r.snapshot(), nextCheckpoint: i + t, finishTime: t && i === 3 ? .8 : null,
    stunt: { section: track.stunts[0], distance: 5 + i + t },
  })) }));
  const game = { mode: 'replay', replay: { i: 0, t: .5 }, rec };
  for (const [index, r] of rivals.entries()) {
    const model = { position: { set() {}, distanceTo: () => 10 }, quaternion: { set() {} }, wheels: [] };
    const data = {};
    r.addModel({ carModel: () => model, scene: { add() {} } }, data);
    assert.equal(data.number, 11 * (index + 1));
    const pose = r.present(game, {}, index);
    assert.deepEqual(pose.pos, r.car.pos);
    assert.equal(pose.nextCheckpoint, index);
    assert.equal(pose.stunt.distance, 5.5 + index);
    assert.equal(pose.finishTime, null);
  }
  game.replay.t = .85;
  assert.equal(rivals[3].present(game, {}, 3).finishTime, .8);
  assert.equal(rivals[3].finishTime, null);
});
