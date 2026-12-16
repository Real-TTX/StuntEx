const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['math', 'physics', 'assets', 'free-assets']) require('../stunts/' + name + '.js');

const dt = 1 / 240;
const assets = new StuntExAssets();

function drive(id, speed) {
  const world = new StuntsPhysics.CollisionWorld();
  world.groundSurf = StuntsPhysics.SURF_ROAD;
  const car = new StuntsPhysics.Car(assets.loadCar(id).spec, world);
  for (let i = 0; i < 240; i++) car.step(dt, { steer: 0, brake: 1, throttle: 0 });
  for (let i = 0; i < 20 * 240 && car.kmh < speed; i++) hold(car, 0, 1);
  assert.ok(car.kmh >= speed && Math.abs(car.pos[0]) < .001, 'straight launch');
  return car;
}

function hold(car, steer, ticks) {
  for (let i = 0; i < ticks; i++) car.step(dt, { steer, throttle: 1, brake: 0 });
}

function heading(car) {
  const forward = car.local([0, 0, -1]);
  return Math.atan2(forward[0], -forward[2]) * 180 / Math.PI;
}

for (const id of ['sprint', 'apex', 'formula']) {
  test(id + ' responds symmetrically to short digital taps without drifting after release', t => {
    function tap(direction, ticks) {
      const car = drive(id, 80);
      hold(car, direction, ticks);
      assert.equal(Math.sign(car.steer), direction);
      hold(car, 0, 72);
      assert.equal(car.steer, 0);
      const settled = heading(car);
      hold(car, 0, 168);
      assert.ok(Math.abs(heading(car) - settled) < .05);
      return settled;
    }
    const short = tap(1, 8), normal = tap(1, 24), left = tap(-1, 24);
    assert.ok(short > .1 && short < .85, '33 ms is a small but useful correction');
    assert.ok(normal > 1 && normal < 2.8 && normal > 2 * short);
    assert.ok(Math.abs(normal + left) < .01);
    t.diagnostic('80 km/h, 33 ms: ' + short.toFixed(2) + '°, 100 ms: ' + normal.toFixed(2) + '°');
  });

  test(id + ' crosses centre promptly and alternating keys do not accumulate lock', t => {
    const car = drive(id, 80);
    for (let i = 0; i < 10; i++) {
      const direction = i % 2 ? -1 : 1;
      hold(car, direction, 24);
      assert.equal(Math.sign(car.steer), direction);
      assert.equal(Math.sign(car.w[1]), -direction, 'the chassis follows each change of direction');
    }
    hold(car, 0, 240);
    assert.ok(Math.abs(heading(car)) < 1.5);
    t.diagnostic('ten alternating 100 ms pulses: ' + heading(car).toFixed(2) + '°');
  });

  test(id + ' turns at high speed without spinning and settles after release', () => {
    const car = drive(id, 160);
    let sideways = 0;
    for (let i = 0; i < 240; i++) {
      hold(car, 1, 1);
      sideways = Math.max(sideways, Math.abs(V.dot(car.vel, car.local([1, 0, 0]))));
    }
    assert.ok(heading(car) > 10 && heading(car) < 35);
    assert.ok(sideways < 1, 'lateral slip stays below 1 m/s on the flat');
    hold(car, 0, 60);
    assert.ok(Math.abs(car.w[1]) < .03 && !car.crashed);
    const settled = heading(car);
    hold(car, 0, 240);
    assert.ok(Math.abs(heading(car) - settled) < .1);
  });
}
