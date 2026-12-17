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
    'clearRect', 'fillRect', 'fill', 'stroke', 'setLineDash', 'moveTo', 'lineTo', 'bezierCurveTo',
    'quadraticCurveTo', 'transform', 'rotate', 'scale', 'translate', 'drawImage']) c[method] = () => {};
  return c;
}

global.THREE = require('../vendor/three/three.min.js');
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
    const shift = { x: 10, y: 40, w: 124, h: 90 };
    panel.drawShift(context(), shift, 2);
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
      panel.drawShift(context(), shift, 2);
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
