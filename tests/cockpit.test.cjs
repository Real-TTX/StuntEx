const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['math', 'physics', 'assets', 'free-assets', 'cars', 'cockpit']) {
  require('../stunts/' + name + '.js');
}

function vehicle(info, manual) {
  const { spec } = new StuntExAssets().loadCar(info.id);
  return { modelId: info.id, spec, manual, kmh: 124, rpm: 4350, gear: 1, steer: .12 };
}

test('manual selectors traverse neutral, use separate reverse slots and reset when a replay rewinds', () => {
  for (const info of StuntExCars.filter(v => !v.sequential)) {
    const panel = new StuntExCockpit(), car = vehicle(info, true);
    panel.update(car, 0);
    const slots = new Set();
    for (let gear = -1; gear <= info.gears; ++gear) {
      car.gear = gear;
      panel.update(car, gear + 2);
      assert.equal(panel.shifting, true);
      panel.update(car, gear + 2.4);
      assert.deepEqual(panel.knob, panel.positions[gear]);
      slots.add(panel.knob.join(','));
    }
    assert.equal(slots.size, info.gears + 2);
    // 2 to 3 crosses the H in both directions.
    car.gear = 2;
    panel.update(car, 0);
    assert.deepEqual(panel.knob, panel.positions[2]);
    assert.equal(panel.shifting, false);
    car.gear = 3;
    panel.update(car, 1);
    panel.update(car, 1.16);
    assert.ok(Math.abs(panel.knob[0] + 23) < .001);
    assert.equal(panel.knob[1], 0);
    panel.update(car, 2.5);
    assert.equal(panel.shifting, false);
  }
});

test('automatics keep the selector in drive between forward ratios and animate the ratio separately', () => {
  for (const info of StuntExCars.filter(v => !v.sequential)) {
    const panel = new StuntExCockpit(), car = vehicle(info, false);
    panel.update(car, 1);
    const drive = panel.knob;
    car.gear = 2;
    panel.update(car, 1.1);
    assert.equal(panel.pulse, 1);
    assert.deepEqual(panel.knob, drive);
    car.gear = -1;
    panel.update(car, 2);
    panel.update(car, 2.16);
    assert.ok(Math.abs(panel.knob[1]) < .001);
    panel.update(car, 2.5);
    assert.ok(panel.knob[1] < 0);
    assert.equal(panel.label, 'R');
    assert.equal(panel.pulse, 0);
  }
});

test('F6 and P1 use opposite paddles for upshifts and downshifts in either transmission mode', () => {
  for (const info of StuntExCars.filter(v => v.sequential)) for (const manual of [true, false]) {
    const panel = new StuntExCockpit(), car = vehicle(info, manual);
    panel.update(car, 0);
    assert.equal(panel.shifting, false);
    assert.equal(panel.positions, null);
    car.gear = 6;
    panel.update(car, 1);
    assert.equal(panel.paddle, 1);
    assert.equal(panel.shifting, true);
    car.gear = 5;
    panel.update(car, 2);
    assert.equal(panel.paddle, -1);
    panel.update(car, 4);
    assert.equal(panel.shifting, false);
  }
});

// Exercise every live canvas branch and verify that static surfaces are
// reused. No browser DOM elements are needed other than texture canvases.
function context() {
  const gradient = { addColorStop() {} };
  const labels = [];
  const c = { labels, depth: 0, save() { this.depth++; }, restore() { this.depth--; },
    createLinearGradient() { return gradient; }, fillText(label) { labels.push(label); } };
  for (const method of ['beginPath', 'closePath', 'arc', 'clip', 'rect', 'roundRect',
    'fillRect', 'fill', 'stroke', 'setLineDash', 'moveTo', 'lineTo', 'bezierCurveTo',
    'quadraticCurveTo', 'rotate', 'scale', 'translate', 'drawImage']) c[method] = () => {};
  return c;
}

test('all eight instrument clusters support small and wide engine surfaces, replay and resizes', t => {
  const textures = [];
  global.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    const surface = { getContext: () => context() };
    textures.push(surface);
    return surface;
  } };
  t.after(() => { delete global.document; });
  const panel = new StuntExCockpit();
  for (const info of StuntExCars) for (const manual of [true, false]) {
    const car = vehicle(info, manual);
    panel.update(car, 1);
    const shift = { x: 10, y: 40, w: 124, h: 90 };
    panel.drawShift(context(), shift, 2);
    for (const rect of [{ x: 0, y: 600, w: 320, h: 110 }, { x: 0, y: 510, w: 1680, h: 230 }]) {
      const c = context();
      panel.draw(c, rect, 2);
      assert.ok(c.labels.includes(car.kmh));
      assert.ok(c.labels.includes(car.gear));
      const count = textures.length;
      car.gear = car.gear === 1 ? 2 : 1;
      panel.update(car, 2, -.3);
      panel.draw(c, rect, 2);
      panel.drawShift(c, shift, 2);
      assert.equal(textures.length, count, 'animating the wheel and gears reuses cached textures');
      assert.equal(c.depth, 0);
    }
  }
  panel.destroy();
  assert.ok(textures.every(surface => surface.width === 1 && surface.height === 1));
});
