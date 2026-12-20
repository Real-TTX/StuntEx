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

test('upshift cues use each engine’s actual shift point and only appear with a higher manual gear available', () => {
  for (const info of StuntExCars) {
    const panel = new StuntExCockpit(), car = vehicle(info, true);
    const point = car.spec.upshiftRpm;
    for (const [manual, gear, rpm, expected] of [
      [true, 1, point - 1, false], [true, 1, point, true], [true, 1, point - 1, false],
      [true, info.gears - 1, point, true], [true, info.gears, point, false],
      [true, -1, point, false], [true, 0, point, false], [false, 1, point, false]
    ]) {
      panel.update(Object.assign(car, { manual, gear, rpm }), 1);
      assert.equal(panel.upshift, expected, info.id + ' ' + gear + ' at ' + rpm);
    }
  }
});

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
    createLinearGradient() { return gradient; }, createRadialGradient() { return gradient; },
    fillText(label) { labels.push(label); } };
  for (const method of ['beginPath', 'closePath', 'arc', 'clip', 'rect', 'roundRect',
    'clearRect', 'fillRect', 'fill', 'stroke', 'setLineDash', 'moveTo', 'lineTo', 'bezierCurveTo',
    'quadraticCurveTo', 'transform', 'rotate', 'scale', 'translate', 'drawImage']) c[method] = () => {};
  return c;
}

global.THREE = require('../vendor/three/three.min.js');
require('../stunts/race-hud.js');
for (const name of ['windshield', 'bonnet', 'driver-controls', 'road-dash', 'race-dash', 'cabin']) require('../stunts/' + name + '.js');

function renderFixture(t) {
  const textures = [];
  global.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    const c = context();
    const surface = { getContext: () => c };
    textures.push(surface);
    return surface;
  } };
  t.after(() => { delete global.document; });
  const world = { scene: new THREE.Scene(), sun: new THREE.DirectionalLight() };
  const views = [], camera = new THREE.PerspectiveCamera();
  const renderer = {
    shadowMap: { autoUpdate: true }, autoClear: true, target: null,
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    clearDepth() { assert.equal(this.target, null); },
    render(scene, eye) {
      assert.equal(this.shadowMap.autoUpdate, false);
      assert.equal(this.autoClear, scene === world.scene);
      scene.updateMatrixWorld(true);
      eye.updateMatrixWorld(true);
      views.push(this.target);
    }
  };
  return { textures, views, camera, world, renderer };
}

const wide = { width: 1280, height: 720, slots: {} };
const tall = { width: 390, height: 844, slots: { deck: { h: 168 } } };

test('all eight interiors have clear mirror sightlines, working instruments and reusable 3D controls', t => {
  const { textures, camera, world, renderer } = renderFixture(t);
  const panel = new StuntExCockpit();
  const profiles = new Set();
  for (const info of StuntExCars) for (const manual of [true, false]) {
    const car = { ...vehicle(info, manual), q: [0, 0, 0, 1], local: v => v };
    panel.update(car, 1);
    const cabin = new StuntExCabin(panel);
    cabin.render(renderer, world, camera, 1, wide);
    const { scene, controls, eye } = cabin;
    const bonnet = scene.getObjectByName('Bonnet, wings and wipers');
    assert.equal(!!bonnet, info.id !== 'formula');
    if (bonnet) profiles.add(new THREE.Box3().setFromObject(bonnet).min.toArray().join());
    assert.equal(cabin.frame.children.length === 0, info.id === 'formula');
    assert.equal(!!controls.shifter, !info.sequential);
    assert.ok(controls.wheel.getObjectByName('Steering'));
    const count = textures.length;
    const direction = controls.wheel.getObjectByName('Steering').rotation.z;
    for (const size of [tall, wide]) {
      car.gear = 2;
      panel.update(car, 2, -.3);
      cabin.render(renderer, world, camera, 100, size);
      assert.notEqual(controls.wheel.getObjectByName('Steering').rotation.z, direction);
      assert.equal(textures.length, count);
      assert.equal(cabin.scene, scene);
      for (const side of ['Left', 'Right']) {
        const glass = scene.getObjectByName(side + ' mirror glass');
        const point = new THREE.Box3().setFromObject(glass).getCenter(new THREE.Vector3()).project(eye);
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(point, eye);
        assert.equal(ray.intersectObjects(scene.children, true).find(h => !h.object.material.transparent)?.object.name,
          glass.name, info.id);
        assert.equal(glass.material.map.repeat.x, -1);
      }
      const lcd = scene.getObjectByName('readout');
      if (!info.sequential) {
        const labels = lcd.material.map.image.getContext('2d').labels;
        assert.ok(labels.includes(car.kmh) && labels.includes(car.gear));
        const ray = new THREE.Raycaster();
        ray.setFromCamera(lcd.getWorldPosition(new THREE.Vector3()).project(eye), eye);
        assert.equal(ray.intersectObjects(scene.children, true)[0]?.object.name, 'readout', info.id);
      }
    }
    let disposed = 0;
    for (const v of cabin.views) v.target.addEventListener('dispose', () => ++disposed);
    cabin.destroy();
    assert.equal(disposed, 2);
  }
  assert.equal(profiles.size, 7);
  panel.destroy();
  assert.ok(textures.every(surface => surface.getContext().depth === 0));
});

function exterior(width, height, panel) {
  const safe = { left: 0, top: 0, right: 0, bottom: 0 };
  const slots = StuntExHud.layout({ width, height, safe, touch: width < 900,
    inside: false, manual: panel.manual, sequential: panel.sequential, racers: 5 });
  return { width, height, slots };
}

function assertInSlot(assembly, { camera, scene }, { width, height }, slot) {
  const { x, y, w, h } = slot;
  assert.equal(assembly.parent, scene);
  const point = new THREE.Vector3(), pixel = new THREE.Vector2();
  const bounds = new THREE.Box2();
  assembly.traverse(mesh => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).project(camera);
      bounds.expandByPoint(pixel.set((1 + point.x) * width / 2, (1 - point.y) * height / 2));
    }
  });
  const message = assembly.name + ' ' + JSON.stringify({ bounds, slot });
  assert.ok(!bounds.isEmpty() && bounds.min.x >= x && bounds.min.y >= y &&
    bounds.max.x <= x + w && bounds.max.y <= y + h, message);
}

test('exterior cameras share the 3D instruments and shifter through shifts, resizing and camera changes', t => {
  const { textures, views, camera, world, renderer } = renderFixture(t);
  for (const info of StuntExCars) for (const manual of [true, false]) {
    const panel = new StuntExCockpit(), cabin = new StuntExCabin(panel);
    const car = { ...vehicle(info, manual), gear: 2, q: [0, 0, 0, 1], local: v => v };
    panel.update(car, 1);
    cabin.render(renderer, world, camera, 1, wide);
    const { selector } = cabin.controls, mount = selector.parent;
    const { cluster } = cabin.dash;
    const gauges = info.sequential ? selector : cluster;
    const part = selector.getObjectByName(info.sequential ? 'Upshift' : 'Selector');
    const start = part.matrix.clone(), count = textures.length;
    const desktop = exterior(1280, 720, panel), phone = exterior(390, 844, panel);
    car.gear = manual || info.sequential ? 3 : -1;
    panel.update(car, 2);
    panel.update(car, 2.12, -.5);
    for (const display of [desktop, phone, exterior(568, 285, panel)]) {
      views.length = 0;
      cabin.renderInstruments(renderer, display);
      assert.deepEqual(views, info.sequential ? [null] : [null, null]); // No mirror passes.
      assertInSlot(gauges, cabin.meterView, display, display.slots.meter);
      if (!info.sequential) assertInSlot(selector, cabin.gateView, display, display.slots.shift);
    }
    const midway = part.matrix.clone();
    assert.ok(!midway.equals(start));
    cabin.render(renderer, world, camera, 100, wide);
    assert.equal(selector.parent, mount);
    assert.equal(cluster.parent, cabin.dash.mount);
    assert.ok(part.matrix.equals(midway));
    panel.update(car, 2.5, .5);
    cabin.renderInstruments(renderer, phone);
    assert.ok(!part.matrix.equals(midway));
    assertInSlot(gauges, cabin.meterView, phone, phone.slots.meter);
    if (!info.sequential) assertInSlot(selector, cabin.gateView, phone, phone.slots.shift);
    assert.equal(textures.length, count);
    // Speed and revs remain live when the shift animation ends.
    car.kmh = 173;
    car.rpm = 5550;
    panel.update(car, 3.5);
    views.length = 0;
    cabin.renderInstruments(renderer, phone);
    assert.deepEqual(views, [null]);
    assert.equal(gauges.parent, cabin.meterView.scene);
    const labels = [];
    gauges.traverse(obj => {
      const canvas = obj.material?.map?.image;
      if (canvas) labels.push(...canvas.getContext('2d').labels);
    });
    assert.ok(labels.includes(car.kmh), info.id);
    if (info.sequential) assert.ok(labels.includes(car.rpm), info.id);
    views.length = 0;
    cabin.renderInstruments(renderer, desktop);
    assert.equal(views.length, manual && !info.sequential ? 2 : 1);
    if (manual) {
      // The RPM display rounds to steps of 25. Check that the shift light
      // still repaints as the raw engine speed crosses the threshold.
      car.rpm = car.spec.upshiftRpm - 1;
      panel.update(car, 4);
      cabin.renderInstruments(renderer, desktop);
      const rounded = panel.rpm;
      let lcd;
      gauges.traverse(obj => {
        const map = obj.material?.map;
        if (map?.image.getContext('2d').labels.includes(car.kmh)) lcd = map;
      });
      const version = lcd.version;
      car.rpm++;
      panel.update(car, 4.01);
      cabin.renderInstruments(renderer, desktop);
      assert.equal(panel.rpm, rounded);
      assert.ok(lcd.version > version, info.id);
    }
    let disposed = 0;
    const viewsWithShadow = [cabin.meterView, cabin.gateView].filter(Boolean);
    for (const view of viewsWithShadow) {
      const shadow = view.scene.getObjectByName('Instrument shadow');
      shadow.geometry.addEventListener('dispose', () => ++disposed);
      shadow.material.addEventListener('dispose', () => ++disposed);
    }
    part.getObjectByProperty('isMesh', true).geometry.addEventListener('dispose', () => ++disposed);
    cabin.destroy();
    assert.equal(disposed, 1 + viewsWithShadow.length * 2);
    panel.destroy();
  }
});

test('exterior needles follow the car, including a replay rewind, without redrawing static dials', t => {
  const { renderer, world, camera } = renderFixture(t);
  for (const info of StuntExCars.filter(v => !v.sequential)) {
    const panel = new StuntExCockpit(), cabin = new StuntExCabin(panel);
    const car = { ...vehicle(info, false), q: [0, 0, 0, 1], local: v => v };
    panel.update(car, 0);
    const screen = exterior(844, 390, panel);
    cabin.renderInstruments(renderer, screen);
    const { cluster } = cabin.dash;
    const lcd = cluster.getObjectByName('readout').material.map;
    const hands = cluster.children.filter(child => child.isGroup);
    const dials = ['speed', 'rpm'].map(name => cluster.getObjectByName(name)).filter(Boolean);
    const versions = dials.map(dial => dial.material.map.version);
    assert.equal(hands.length, dials.length);
    for (const [time, speed, rpm] of [[4, 201, 5800], [1, 41, 2375], [0, 0, 950]]) {
      car.kmh = speed;
      car.rpm = rpm;
      panel.update(car, time);
      cabin.renderInstruments(renderer, screen);
      const version = lcd.version;
      assert.ok(lcd.image.getContext('2d').labels.includes(speed));
      for (const [i, dial] of dials.entries()) {
        const ratio = dial.name === 'speed' ? speed / 320 : rpm / (Math.ceil(panel.limit / 1000) * 1000);
        assert.equal(hands[i].rotation.z, -StuntExDialAngle(ratio));
        assert.equal(dial.material.map.version, versions[i]);
      }
      cabin.render(renderer, world, camera, time * 1000, wide);
      assert.equal(cabin.scene.getObjectByName('readout').material.map, lcd);
      assert.equal(lcd.version, version);
    }
    let disposed = 0;
    lcd.addEventListener('dispose', () => ++disposed);
    cabin.renderInstruments(renderer, screen);
    cabin.destroy();
    assert.equal(disposed, 1);
    panel.destroy();
  }
});

test('a failed instrument or shifter pass restores WebGL state', t => {
  const { renderer } = renderFixture(t);
  const panel = new StuntExCockpit(), cabin = new StuntExCabin(panel);
  panel.update(vehicle(StuntExCars[0], true), 1);
  for (const failAt of [1, 2]) {
    let pass = 0;
    renderer.render = () => { if (++pass === failAt) throw Error('interrupted'); };
    assert.throws(() => cabin.renderInstruments(renderer, exterior(1280, 720, panel)), /interrupted/);
    assert.equal(renderer.autoClear, true);
    assert.equal(renderer.shadowMap.autoUpdate, true);
  }
  cabin.destroy();
});

test('mirrors look back to opposite sides, stagger renders and restore WebGL state even on failure', t => {
  const { views, camera, world, renderer } = renderFixture(t);
  const panel = new StuntExCockpit();
  panel.update({ ...vehicle(StuntExCars[0], true), q: [0, 0, 0, 1], local: v => v }, 0);
  const cabin = new StuntExCabin(panel);
  for (const now of [1, 16, 48, 96]) cabin.render(renderer, world, camera, now, wide);
  const [left, right] = cabin.views;
  assert.notEqual(left.target, right.target);
  assert.deepEqual(views, [left.target, right.target, null, null, right.target, null, left.target, null]);
  for (const { side, rear } of cabin.views) {
    assert.ok(side * rear.position.x > 0);
    const direction = rear.getWorldDirection(new THREE.Vector3());
    assert.ok(side * direction.x > 0 && direction.z > .8);
  }
  renderer.render = () => { throw Error('interrupted'); };
  assert.throws(() => cabin.render(renderer, world, camera, 167, wide), /interrupted/);
  assert.equal(renderer.target, null);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.equal(renderer.autoClear, true);
  cabin.destroy();
});

test('road cars keep the complete selector low on the centre tunnel through every gear and resize', t => {
  const { camera, world, renderer } = renderFixture(t);
  const landscape = { width: 844, height: 390, safe: { left: 44, right: 44 }, slots: {} };
  const layouts = new Set();
  for (const info of StuntExCars.filter(v => !v.sequential)) {
    for (const manual of [true, false]) {
      const panel = new StuntExCockpit();
      const car = { ...vehicle(info, manual), q: [0, 0, 0, 1], local: v => v };
      panel.update(car, 0);
      const cabin = new StuntExCabin(panel);
      cabin.render(renderer, world, camera, 1, wide);
      const { shifter } = cabin.controls;
      const screen = cabin.scene.getObjectByName('readout');
      layouts.add([screen.position.x, screen.position.y, screen.geometry.parameters.width,
        screen.geometry.parameters.height].join('/'));
      const stick = shifter.getObjectByName('Selector');
      const selector = shifter.getObjectByName('Console');
      let now = 1;
      for (const size of [wide, landscape, tall]) {
        const height = size.height - (size.slots.deck?.h || 0);
        const project = point => {
          const v = point.project(cabin.eye);
          return { x: (1 + v.x) / 2, y: (1 - v.y) * size.height / (2 * height) };
        };
        const slots = new Set();
        for (let gear = -1; gear <= info.gears; ++gear) {
          car.gear = gear;
          panel.update(car, ++now);
          panel.update(car, now + .45, gear % 2 ? -.5 : .5);
          cabin.render(renderer, world, camera, now * 1000, size);
          const center = project(shifter.getWorldPosition(new THREE.Vector3()));
          assert.ok(center.y > .9 && center.y < .97 && center.x > .58 && center.x < .8, info.id);
          const lever = project(stick.getWorldPosition(new THREE.Vector3()));
          assert.ok(lever.y > .84 && lever.y < 1 && lever.x > .57 && lever.x < .89, info.id);
          slots.add(stick.position.toArray().join());
          // Bottom corners of the gear readout and top row of the H gate.
          for (const x of [-32, 32]) for (const y of [-69, 57]) {
            const corner = project(selector.localToWorld(new THREE.Vector3(x, y, 7)));
            assert.ok(corner.y > .8 && corner.y < 1, info.id + ' ' + JSON.stringify(corner));
          }
        }
        assert.equal(slots.size, manual ? info.gears + 2 : 3);
      }
      cabin.destroy();
      panel.destroy();
    }
  }
  assert.equal(layouts.size, 6);
});
