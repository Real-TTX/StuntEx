const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
require('../stunts/race-hud.js');
require('../stunts/math.js');
require('../stunts/physics.js');
require('../stunts/game.js');
const { layout } = StuntExHud;
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const zero = { left: 0, top: 0, right: 0, bottom: 0 };
const notch = { left: 44, top: 0, right: 44, bottom: 21 };

for (const [width, height, safe] of [
  [320, 568, zero], [390, 844, { ...zero, top: 47, bottom: 34 }], [430, 932, { ...zero, top: 59, bottom: 34 }],
  [568, 285, notch], [667, 375, zero], [844, 390, notch], [932, 430, notch], [1024, 768, zero],
]) {
  test('driving controls and instruments fit ' + width + '×' + height, () => {
    for (const inside of [false, true]) {
      for (const manual of [true, false]) for (const sequential of [false, true]) {
        const view = layout({ width, height, safe, touch: true, inside, manual, sequential,
          replay: false, reset: true, racers: 5 });
        const { buttons, deck, roster, times, mirror, map, meter, shift } = view;
        assert.equal(buttons.length, manual ? 10 : 8);
        for (const key of buttons) {
          assert.ok(key.w >= 44 && key.h >= 44, key.id);
          assert.ok(key.x >= safe.left && key.y >= safe.top, key.id);
          assert.ok(key.x + key.w <= width - safe.right && key.y + key.h <= height - safe.bottom, key.id);
        }
        const parts = [...buttons, times, roster, mirror, map, meter, shift].filter(Boolean);
        const grid = layout({ width, height, safe, touch: true, inside, manual, sequential,
          replay: false, reset: false, racers: 5 });
        assert.ok(grid.lights.w >= 110);
        for (const other of [grid.mirror, grid.times, grid.roster, grid.map, ...grid.buttons].filter(Boolean))
          assert.ok(!overlaps(grid.lights, other), JSON.stringify({ lights: grid.lights, other }));
        for (const [i, a] of parts.entries()) {
          for (const b of parts.slice(i + 1)) assert.ok(!overlaps(a, b), JSON.stringify({ a, b }));
        }
        if (deck) assert.ok(buttons.filter(key => ['left', 'right', 'brake', 'gas', 'up', 'down', 'handbrake'].includes(key.id))
          .every(key => key.y >= deck.y));
        assert.equal(!!meter, !inside);
        assert.equal(!!shift, !inside && !sequential);
        for (const part of [meter, shift].filter(Boolean)) {
          assert.ok(part.w > 0 && part.h > 0 && part.y > height * .54, 'leave chase view clear');
          assert.ok(part.x >= safe.left && part.x + part.w <= width - safe.right);
          assert.ok(part.y + part.h <= (deck?.y ?? height - safe.bottom));
        }
      }
    }
  });
}

test('a narrow window reserves room for the cluster below the car even without touch controls', () => {
  const narrow = layout({ width: 800, height: 500, safe: zero, touch: false, manual: false });
  assert.ok(narrow.chaseLift > 0);
  assert.ok(500 * .78 - narrow.chaseLift <= narrow.meter.y);
  const wide = layout({ width: 1920, height: 1080, safe: zero, touch: false, manual: true });
  assert.equal(wide.chaseLift, 0);
});

test('replays keep the camera and pause controls but disable the pedals', () => {
  const view = layout({ width: 844, height: 390, safe: notch, touch: true, manual: true, replay: true });
  assert.deepEqual(view.buttons.map(b => b.id), ['camera', 'pause']);
});

test('green and throttle unlock together and the start signal clears on the race clock', () => {
  let signal, throttle;
  const game = {
    mode: 'countdown', count: 3.2, time: 0, acc: 0, rec: [],
    hud: { msg: message => { signal = message; } },
    car: { pos: [0, 0, 0], tumble: true, step(dt, input) { throttle = input.throttle; } },
    input: () => ({ throttle: 1 }), snapshot() { return { t: this.time }; }
  };
  const advance = steps => {
    for (let i = 0; i < steps; i++) StuntsGame.Game.prototype.update.call(game, 1 / 60);
  };
  for (const [steps, message] of [[6, '3'], [72, '2'], [108, '1']]) {
    advance(steps);
    assert.equal(signal, message);
    assert.equal(throttle, 0);
    assert.equal(game.time, 0);
  }
  advance(8);
  assert.equal(signal, 'GO');
  assert.equal(throttle, 1);
  advance(24);
  assert.equal(signal, 'GO');
  advance(10);
  assert.equal(signal, '');
});

test('the game processes touch before reverse selection and preserves keyboard input', () => {
  const state = { throttle: 0, brake: 1, steer: -.4, handbrake: false };
  const game = { keys: new Set(), car: { manual: false, gear: 1, speed: 0 }, touch: { state: () => state } };
  const input = () => StuntsGame.Game.prototype.input.call(game);
  assert.deepEqual(input(), { steer: -.4, throttle: 1, brake: 0, reverse: true, handbrake: false });
  game.car.speed = 10;
  assert.deepEqual(input(), { steer: -.4, throttle: 0, brake: 1, reverse: false, handbrake: false });
  game.keys.add('ArrowUp');
  state.brake = 0;
  state.handbrake = true;
  assert.deepEqual(input(), { steer: -.4, throttle: 1, brake: 0, reverse: false, handbrake: true });
});
