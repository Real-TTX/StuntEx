const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
global.addEventListener = () => {};
global.ImageData = class {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
};
for (const name of ['math', 'physics', 'assets', 'game', 'free-scenery', 'free-track', 'free-assets']) {
  require('../stunts/' + name + '.js');
}

test('Apex GT jumps the Kupfergrat crest and completes its checkpoints in order', async t => {
  const game = new StuntsGame.Game({
    assets: new StuntExAssets().load(),
    world: { buildTrack: track => track.layout, carModel: () => ({}), scene: { add() {} } },
    hud: { msg() {}, flash() {} },
  });
  await game.load('kupfergrat', 'apex');
  const path = StuntExTrack.path;
  const endOfRunUp = path.findIndex(point => point[2] < path[0][2] - 165);
  let closest = 0, airTime = 0;
  const distance = point => Math.hypot(game.car.pos[0] - point[0], game.car.pos[2] - point[2]);
  // Follow the centreline using actual steering and pedals. Give the first straight
  // enough throttle for the crest and take the bends at a comfortable speed.
  game.input = () => {
    let best = closest;
    for (let k = 1; k <= 6; k++) {
      const i = (closest + k) % path.length;
      if (distance(path[i]) < distance(path[best])) best = i;
    }
    closest = best;
    const target = path[(closest + 3) % path.length];
    const delta = V.sub(target, game.car.pos);
    const angle = Math.atan2(V.dot(delta, game.car.local([1, 0, 0])), V.dot(delta, game.car.local([0, 0, -1])));
    const cruise = closest < endOfRunUp ? 27 : 14;
    return { steer: Math.max(-1, Math.min(1, angle * 2.5)), throttle: game.car.speed < cruise ? 1 : 0,
      brake: game.car.speed > cruise + 0.5 ? 0.5 : 0 };
  };
  const firstGate = StuntExTrack.checkpoints[0];
  const gatePoint = (forward, side) => [
    firstGate.x + forward * firstGate.dx - side * firstGate.dz, 0,
    firstGate.z + forward * firstGate.dz + side * firstGate.dx,
  ];
  game.checkGate(gatePoint(1, 0), gatePoint(-1, 0));
  game.checkGate(gatePoint(-1, 30), gatePoint(1, 30));
  assert.equal(game.nextCheckpoint, 0, 'backward crossings and shortcuts must not count');
  for (let frame = 0; frame < 110 * 60 && game.mode !== 'finished'; frame++) {
    game.update(1 / 60);
    if (closest < endOfRunUp) airTime = Math.max(airTime, game.car.airTime);
    assert.equal(game.car.crashed, false, 'crash at centreline point ' + closest);
  }
  assert.ok(airTime > 0.12, 'all four wheels should leave the crest');
  assert.equal(game.mode, 'finished');
  assert.equal(game.nextCheckpoint, StuntExTrack.checkpoints.length);
  t.diagnostic(game.nextCheckpoint + ' gates in ' + game.time.toFixed(2) + ' s; ' + airTime.toFixed(2) + ' s airborne');
});
