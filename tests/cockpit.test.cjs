const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['math', 'physics', 'assets', 'free-assets', 'cars', 'cockpit']) {
  require('../stunts/' + name + '.js');
}

// Keep this test independent of the renderer. Collect the actual named SVG
// parts so missing selector components fail when the cockpit wires them up.
function instruments(vehicle, manual) {
  const { spec } = new StuntExAssets().loadCar(vehicle.id);
  const panel = Object.create(StuntExCockpit.prototype);
  const style = { setProperty() {} };
  panel.container = {
    dataset: {}, style,
    firstElementChild: {
      querySelector() {},
      querySelectorAll() {
        return Array.from(panel.container.innerHTML.matchAll(/data-part="([^"]+)"/g), ([, part]) => ({
          dataset: { part }, setAttribute(key, value) { this[key] = value; }
        }));
      }
    }
  };
  panel.overlay = { dataset: {}, style, setAttribute() {}, prepend() {} };
  panel.resize = () => {};
  panel.prefix = 'test-';
  panel.car = { spec, modelId: vehicle.id };
  panel.configure(vehicle.id, manual, spec.numGears);
  return panel;
}

test('race wheels use paddles, omit gloves and share the live wheel with the outside view', () => {
  for (const id of ['formula', 'prototype']) {
    const vehicle = StuntExCars.find(car => car.id === id);
    for (const manual of [true, false]) {
      const { parts, container, overlay } = instruments(vehicle, manual);
      assert.equal(parts.model.textContent, vehicle.name.toUpperCase());
      assert.equal(parts.transmission.textContent, manual ? 'SEQ' : 'AUTO');
      assert.ok(parts['up-paddle'] && parts['down-paddle']);
      assert.equal(Boolean(parts['prototype-dash']), id === 'prototype');
      assert.doesNotMatch(container.innerHTML, /-hand"|url\(#test-(suede|cloth)\)/);
      assert.ok(overlay.innerHTML.includes('#' + parts.wheel.id));
    }
  }
});

test('each road car has a distinct reverse slot, all forward gates and one lamp per automatic ratio', () => {
  for (const vehicle of StuntExCars.filter(car => !car.sequential)) {
    const panel = instruments(vehicle, true);
    assert.equal(panel.parts.model.textContent, vehicle.name.toUpperCase());
    assert.equal(panel.count, vehicle.gears);
    assert.ok(panel.parts['left-hand'] && panel.parts['right-hand']);
    const slots = new Set();
    for (let gear = -1; gear <= vehicle.gears; gear++) {
      const target = panel.positions[gear];
      assert.ok(target, vehicle.name + ' gear ' + gear);
      slots.add(target.join(','));
      panel.shift(target, 0);
      if (panel.plate.length) panel.moveLever(1000);
      assert.deepEqual(panel.knob, target);
      panel.gear = gear;
    }
    assert.equal(slots.size, vehicle.gears + 2);
    const auto = instruments(vehicle, false);
    const lamps = auto.container.innerHTML.match(/data-part="ratios">([\s\S]*?)<\/g>/)[1];
    assert.equal(lamps.match(/<rect /g).length, vehicle.gears);
  }
});
