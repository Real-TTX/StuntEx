const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
global.ImageData = class {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
};
for (const name of ['math', 'physics', 'assets', 'game', 'stunt-course', 'free-track', 'free-assets', 'contacts', 'rivals']) {
  require('../stunts/' + name + '.js');
}
const { resolve, overlap, clearSpawn } = StuntExContacts;
const dt = 1 / 240;
const level = new StuntsPhysics.CollisionWorld();
level.groundSurf = StuntsPhysics.SURF_ROAD;
const assets = new StuntExAssets().load(StuntExTracks.hochofen);
const circuit = StuntsGame.buildCollision(assets, StuntExTracks.hochofen.layout);
const gas = { throttle: 1, brake: 0, steer: 0 };

function car(id, position, velocity = [0, 0, 0], world = level) {
  const c = new StuntsPhysics.Car(assets.loadCar(id).spec, world);
  c.modelId = id;
  c.reset(position, 0);
  c.vel = velocity;
  return c;
}

function momentum(a, b) { return V.add(V.scale(a.vel, a.mass), V.scale(b.vel, b.mass)); }

test('body axes and height distinguish a real crossing from a flyover', () => {
  const a = car('apex', [0, 0, 0]), b = car('formula', [2.4, 0, 0]);
  assert.equal(overlap(a, b), null, 'parallel cars with a clear lane');
  b.q = Q.axisAngle([0, 1, 0], Math.PI / 2);
  assert.ok(overlap(a, b), 'the front wing reaches the side after a quarter turn');
  b.pos = [0, 2.4, 0];
  assert.equal(resolve(a, b), null, 'a jump clears the roof');
  b.q = Q.axisAngle([1, 0, 0], Math.PI / 2);
  assert.ok(overlap(a, b), 'the vertical car extends down to the road');
  b.pos = [0, 4.5, 0];
  assert.equal(resolve(a, b), null);
});

test('rear impact separates bodies, conserves momentum and permits continued driving', () => {
  const a = car('formula', [0, .06, 0], [0, 0, -26]);
  const b = car('apex', [0, .06, -4.6], [0, 0, -11]);
  const initial = momentum(a, b);
  const hit = resolve(a, b);
  assert.ok(Math.abs(hit.speed - 15) < .001);
  assert.equal(overlap(a, b), null);
  assert.ok(V.len(V.sub(momentum(a, b), initial)) < 1e-8);
  assert.ok(a.speed < b.speed && b.speed > 11 && a.speed > 0);
  assert.ok(26 - a.speed > b.speed - 11, 'the lighter car experiences greater speed change');
  const after = a.speed;
  for (let i = 0; i < 240; i++) {
    a.step(dt, gas);
    b.step(dt, gas);
    resolve(a, b);
  }
  assert.ok(!a.crashed && !b.crashed && a.speed > after && b.speed > 11);
});

test('off-centre rub produces yaw without repeated kicks while separating', () => {
  const a = car('sprint', [0, .05, 0], [5, 0, -20]);
  const b = car('apex', [1.86, .05, -1.6], [0, 0, -19]);
  const initial = momentum(a, b);
  const hit = resolve(a, b);
  assert.ok(hit.side > .95 && hit.speed > 4);
  assert.ok(Math.abs(a.w[1]) > .05 && Math.abs(b.w[1]) > .05);
  assert.ok(V.len(V.sub(momentum(a, b), initial)) < 1e-8);
  assert.equal(resolve(a, b), null);
  a.pos = [0, .05, 0];
  b.pos = [1.86, .05, 0];
  a.vel = [-4, 0, -20];
  b.vel = [4, 0, -20];
  assert.equal(resolve(a, b).speed, 0);
  assert.deepEqual(a.vel, [-4, 0, -20]);
  assert.deepEqual(b.vel, [4, 0, -20]);
});

test('recovery gives an occupied checkpoint a free starting lane', () => {
  const a = car('apex', [4, .2, 5]);
  const b = car('formula', [4, .05, 5], [0, 0, -18]);
  clearSpawn(a, b);
  assert.equal(overlap(a, b), null);
  assert.deepEqual(b.pos, [4, .05, 5]);
  assert.deepEqual(b.vel, [0, 0, -18]);
  assert.deepEqual(a.vel, [0, 0, 0]);
});

for (const section of StuntExTracks.hochofen.stunts) {
  test('side contact remains in the local lane through an inverted ' + section.kind, () => {
    const i = Math.floor(section.frames.length / 2), frame = section.frames[i];
    function guided(offset, lateral) {
      const c = car('apex', frame.centre.slice(), V.scale(frame.forward, 30), circuit);
      c.stunt = { section, index: section.startIndex + i, initial: frame.q,
        distance: frame.distance, offset, speed: 30, lateral };
      c.step(dt, gas);
      return c;
    }
    const a = guided(-.94, 1.5), b = guided(.94, -1.5);
    assert.ok(a.local([0, 1, 0])[1] < -.95);
    const below = car('formula', [a.pos[0], 0, a.pos[2]]);
    assert.equal(resolve(a, below), null);
    const hit = resolve(a, b);
    assert.ok(hit.speed > 2.5);
    assert.ok(a.stunt.lateral < 0 && b.stunt.lateral > 0);
    assert.ok(a.stunt.offset < -.94 && b.stunt.offset > .94);
    for (let j = 0; j < 20; j++) {
      a.step(dt, gas);
      b.step(dt, gas);
    }
    assert.ok(a.stunt && b.stunt && a.stunt.speed > 20 && b.stunt.speed > 20);
    assert.equal(overlap(a, b), null);
  });
}

test('a rival responds within the physics tick, then its recorded poses stay immutable across restart', () => {
  const driver = StuntExRivals.getDriver('nico');
  const rival = new StuntExRivals.Rival(StuntExTracks.hochofen, driver, assets.loadCar(driver.car), circuit);
  const a = car('formula', V.add(rival.car.pos, [0, 0, 9.5]), [0, 0, -16], circuit);
  let contact = null;
  for (let i = 0; i < 240 && !contact; i++) {
    a.step(dt, gas);
    contact = rival.advanceStep(dt, a);
  }
  assert.ok(contact && contact.speed > 5);
  assert.equal(overlap(a, rival.car), null);
  const frame = rival.snapshot(), impactPosition = frame.pos.slice();
  for (let i = 0; i < 240; i++) {
    a.step(dt, gas);
    rival.advanceStep(dt, a);
  }
  assert.ok(rival.car.speed > 4 && !rival.car.crashed);
  rival.restart();
  assert.deepEqual(frame.pos, impactPosition);
  assert.equal(rival.time, 0);
  assert.equal(rival.recoveries, 0);
});
