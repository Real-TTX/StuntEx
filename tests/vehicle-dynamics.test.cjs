const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three/three.min.js');
global.window = global;
for (const name of ['math', 'cars', 'physics', 'assets', 'game', 'stunt-course', 'free-track', 'free-assets']) {
  require('../stunts/' + name + '.js');
}

const dt = 1 / 240;
const coast = { throttle: 0, steer: 0, brake: 0 };
const full = { ...coast, throttle: 1 };
const assets = new StuntExAssets();
function vehicle(id, world = new StuntsPhysics.CollisionWorld()) {
  const car = new StuntsPhysics.Car(assets.loadCar(id).spec, world);
  car.modelId = id;
  return car;
}

test('a hard landing dissipates energy and returns control on the spot', () => {
  const car = vehicle('apex');
  car.reset([32, 20, -8], 0);
  const hits = [];
  for (let i = 0; i < 6 * 240; i++) {
    car.step(dt, coast);
    if (car.bodyImpact > 1) hits.push(car.bodyImpact);
  }
  assert.ok(hits.length >= 2 && hits[0] > 18 && hits[1] < hits[0] * .6);
  assert.equal(car.tumble, null);
  assert.ok(Math.hypot(car.pos[0] - 32, car.pos[2] + 8) < .1);
  for (let i = 0; i < 240; i++) car.step(dt, full);
  assert.ok(car.pos[2] < -9 && car.kmh > 8);
});

test('a head-on impact reverses motion away from a wall without tunnelling', () => {
  const world = new StuntsPhysics.CollisionWorld();
  world.add([-10,-5,-5], [10,-5,-5], [10,5,-5], 0);
  world.add([-10,-5,-5], [10,5,-5], [-10,5,-5], 0);
  for (const { id } of StuntExCars) {
    const car = vehicle(id, world);
    car.reset([0, .05, 0], 0);
    car.vel = [0, 0, -25];
    let impact = 0;
    for (let i = 0; i < 120; i++) {
      car.step(dt, coast);
      impact = Math.max(impact, car.bodyImpact);
      assert.ok(car.pos[2] > -5, id);
    }
    assert.ok(impact > 20 && car.vel[2] > 1 && car.vel[2] < 20, id);
  }
});

test('every showroom model has matching gearing and can clear the practice jump', () => {
  const track = StuntExTracks.hochofen;
  const world = StuntsGame.buildCollision({ shapes: track.shapes }, track.layout);
  const start = track.practice.jump;
  assert.equal(new Set(StuntExCars.map(c => c.id)).size, 8);
  for (const entry of StuntExCars) {
    const car = vehicle(entry.id, world);
    assert.equal(assets.loadCar(entry.id).name, entry.name);
    assert.equal(car.spec.numGears, entry.gears);
    assert.equal(!!car.spec.sequential, !!entry.sequential);
    car.reset([start.x * .04, .5, -start.z * .04], -start.rot * Math.PI / 512);
    let flew = false, landed = false, minPitch = 0;
    for (let i = 0; i < 15 * 240; i++) {
      car.step(dt, full);
      assert.ok(!car.tumble, entry.id);
      if (car.airTime > .6) {
        flew = true;
        minPitch = Math.min(minPitch, Math.asin(car.local([0,0,-1])[1]));
      }
      if (flew && car.wheels.every(w => w.load > 0)) { landed = true; break; }
    }
    assert.ok(landed, entry.id);
    if (entry.id === 'formula') assert.ok(minPitch < -.03 && minPitch > -.2, 'controlled nose-down landing');
  }
});

test('a steering correction cannot pan the cockpit independently of the chassis', () => {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, .1, 6000);
  for (const { id } of StuntExCars) {
    const car = vehicle(id);
    const game = Object.assign(Object.create(StuntsGame.Game.prototype), {
      view: 'cockpit', car, model: Object.assign(new THREE.Group(), { wheels: [] }), time: 0, hud: { update() {} }
    });
    car.speed = 35 / 3.6;
    car.q = Q.axisAngle([0,1,0], .6);
    game.present(camera, 1 / 60);
    const baseline = camera.quaternion.clone();
    for (const steer of [.25, -.1, 0]) {
      car.steer = steer;
      game.present(camera, 1 / 60);
      assert.ok(baseline.angleTo(camera.quaternion) < 1e-6, id);
    }
  }
});

test('F6 cockpit keeps the nose fixed relative to the wheel as the chassis pitches', () => {
  const car = vehicle('formula');
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, .1, 6000);
  const model = Object.assign(new THREE.Group(), { wheels: [] });
  const game = Object.assign(Object.create(StuntsGame.Game.prototype), {
    view: 'cockpit', car, model, time: 0, hud: { update() {} },
  });
  let baseline;
  for (const pitch of [0, .13, -.15, -.4]) {
    car.q = Q.axisAngle([1,0,0], pitch);
    game.present(camera, 1 / 60);
    camera.updateMatrixWorld();
    const nose = new THREE.Vector3(...V.add(car.pos, car.local([0,.33,-2.14]))).project(camera);
    baseline ??= nose;
    assert.ok(nose.distanceTo(baseline) < 1e-6);
  }
});
