const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['math', 'physics', 'assets', 'game', 'free-assets']) {
  require('../stunts/' + name + '.js');
}

const dt = 1 / 240;
const full = { throttle: 1, brake: 0, steer: 0 };
const stopped = { throttle: 0, brake: 1, steer: 0 };

function onTarmac(id = 'formula') {
  const world = new StuntsPhysics.CollisionWorld();
  world.groundSurf = StuntsPhysics.SURF_ROAD;
  const { spec } = new StuntExAssets().loadCar(id);
  const car = new StuntsPhysics.Car(spec, world);
  for (let frame = 0; frame < 240; frame++) car.step(dt, stopped);
  return car;
}

test('F6 uses all six ratios, settles at speed and brakes with front load transfer', t => {
  const car = onTarmac();
  const gears = new Set();
  let to100 = null, to200 = null;
  for (let i = 1; i <= 45 * 240; i++) {
    car.step(dt, full);
    gears.add(car.gear);
    if (car.kmh >= 100 && !to100) to100 = i * dt;
    if (car.kmh >= 200 && !to200) to200 = i * dt;
  }
  assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6]);
  assert.ok(to100 > 2.4 && to100 < 3.2);
  assert.ok(to200 > 6 && to200 < 8);
  assert.ok(car.kmh > 270 && car.kmh < 280);
  assert.ok(car.rpm < car.spec.maxRpm);
  t.diagnostic('0–100 ' + to100.toFixed(2) + ' s, 0–200 ' + to200.toFixed(2) + ' s, ' + car.kmh.toFixed(1) + ' km/h');
  for (let i = 0; i < 80; i++) car.step(dt, stopped);
  const load = front => car.wheels.filter(w => w.front === front).reduce((sum, w) => sum + w.load, 0);
  assert.ok(load(true) > load(false), 'braking must transfer load to the front axle');
  for (let i = 0; i < 5 * 240; i++) car.step(dt, stopped);
  assert.ok(car.kmh < 1 && !car.crashed);
});

test('sequential downshifts protect the engine and replay restores all six gear readings', () => {
  const car = onTarmac();
  const game = Object.create(StuntsGame.Game.prototype);
  Object.assign(game, { car, rec: [], hud: { msg() {}, replay() {} } });
  car.manual = true;
  for (let gear = 1; gear <= 6; gear++) {
    game.time = gear;
    assert.equal(car.gear, gear);
    game.rec.push(game.snapshot());
    car.shift(1);
  }
  assert.equal(car.gear, 6);
  game.time = 7;
  game.rec.push(game.snapshot());
  car.speed = 75;
  car.shift(-1);
  assert.equal(car.gear, 6, 'a downshift at 270 km/h would exceed redline');
  car.speed = 55;
  car.shift(-1);
  assert.equal(car.gear, 5);
  assert.equal(car.shiftTimer, .075);
  game.startReplay();
  for (let gear = 1; gear <= 6; gear++) {
    game.replay.t = gear + .01;
    game.updateReplay(0);
    assert.equal(car.gear, gear);
  }
});

test('F6 stays controllable during a fast lane change and recovers after braking', () => {
  const car = onTarmac();
  for (let i = 0; i < 10 * 240 && car.kmh < 200; i++) car.step(dt, full);
  assert.ok(car.kmh >= 200);
  let maxLateralSlip = 0;
  for (let i = 0; i < 4 * 240; i++) {
    const steer = i < 100 ? 1 : i < 200 ? -1 : i < 360 ? .85 : 0;
    car.step(dt, { steer, throttle: i < 360 ? 1 : 0, brake: i >= 360 && i < 500 ? 1 : 0 });
    maxLateralSlip = Math.max(maxLateralSlip, Math.abs(V.dot(car.local([1, 0, 0]), car.vel)));
    assert.ok(!car.crashed && car.local([0, 1, 0])[1] > .96);
  }
  assert.ok(maxLateralSlip < 4);
  assert.ok(car.kmh > 130 && Math.abs(car.w[1]) < .02);
});
