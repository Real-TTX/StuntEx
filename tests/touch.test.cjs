const test = require('node:test');
const assert = require('node:assert/strict');
require('../stunts/touch.js');

const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false };
const buttons = [
  ['left', 10, 200], ['right', 70, 200], ['brake', 240, 200], ['gas', 300, 200],
  ['handbrake', 240, 140], ['down', 300, 140], ['up', 300, 80],
  ['reset', 170, 10], ['camera', 240, 10], ['pause', 300, 10],
].map(([id, x, y]) => ({ id, x, y, w: 50, h: 50 }));

function controller() {
  const win = new EventTarget(), doc = new EventTarget(), canvas = new EventTarget();
  const captures = new Set(), actions = [];
  doc.defaultView = win;
  canvas.ownerDocument = doc;
  canvas.getBoundingClientRect = () => ({ left: 40, top: 20 });
  canvas.setPointerCapture = id => captures.add(id);
  canvas.hasPointerCapture = id => captures.has(id);
  canvas.releasePointerCapture = id => captures.delete(id);
  const touch = new StuntExTouch(canvas, n => actions.push(n), id => actions.push(id));
  touch.layout(buttons);
  function send(type, pointerId, x, y = 225, target = canvas, pointerType = 'touch') {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId, pointerType, button: 0, buttons: 1, clientX: x + 40, clientY: y + 20,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { win, doc, canvas, touch, captures, send, actions };
}

test('independent thumbs slide through neutral and switch pedals without lifting', () => {
  const { touch, send } = controller();
  assert.ok(send('pointerdown', 7, 35));
  send('pointerdown', 3, 325);
  assert.deepEqual(touch.state(), { ...idle, steer: -1, throttle: 1 });
  send('pointermove', 7, 49);
  assert.ok(touch.state().steer < 0 && touch.state().steer > -1);
  send('pointermove', 7, 65);
  assert.deepEqual(touch.state(), { ...idle, throttle: 1 });
  send('pointermove', 7, 95);
  send('pointermove', 3, 265);
  send('pointerdown', 5, 265, 165);
  assert.deepEqual(touch.state(), { ...idle, steer: 1, brake: 1, handbrake: true });
  assert.ok(touch.active('right') && !touch.active('left') && !touch.active('gas'));
  send('pointercancel', 3);
  send('lostpointercapture', 5);
  assert.deepEqual(touch.state(), { ...idle, steer: 1 });
  send('pointerup', 7, 95);
  assert.deepEqual(touch.state(), idle);
});

test('touching near the inner edge starts gently and the centre gap accepts swipes', () => {
  const { touch, send } = controller();
  send('pointerdown', 1, 58);
  const partial = touch.state().steer;
  assert.ok(partial < 0 && partial > -.2);
  send('pointermove', 1, 52);
  assert.ok(Math.abs(touch.state().steer - partial) < .3);
  send('pointermove', 1, 58);
  assert.equal(touch.state().steer, partial);
  send('pointerup', 1, 58);
  send('pointerdown', 1, 65);
  assert.deepEqual(touch.state(), idle);
  send('pointermove', 1, 72);
  assert.equal(touch.state().steer, -partial);
  send('pointermove', 1, 95);
  assert.equal(touch.state().steer, 1);
  send('pointerup', 1, 95);
  assert.deepEqual(touch.state(), idle);
});

test('two fingers on one pedal remain independent even if a contact is interrupted', () => {
  const { send, touch, win } = controller();
  send('pointerdown', 1, 320);
  send('pointerdown', 2, 330);
  send('pointercancel', 1);
  assert.equal(touch.state().throttle, 1);
  send('pointerup', 2, 900, 600, win);
  assert.deepEqual(touch.state(), idle);
});

test('shifts fire immediately, other actions require releasing over the same button', () => {
  const { send, touch, actions } = controller();
  send('pointerdown', 1, 325);
  send('pointerdown', 2, 325, 105);
  assert.deepEqual(actions, [1]);
  send('pointermove', 2, 325, 165);
  send('pointerup', 2, 325, 165);
  send('pointerdown', 2, 325, 165);
  send('pointerup', 2, 325, 165);
  send('pointerdown', 2, 195, 35);
  send('pointerup', 2, 265, 35);
  send('pointerdown', 2, 265, 35);
  assert.deepEqual(actions, [1, -1]);
  send('pointerup', 2, 265, 35);
  assert.equal(touch.state().throttle, 1);
  send('pointermove', 1, 325, 35);
  send('pointerup', 1, 325, 35);
  assert.deepEqual(actions, [1, -1, 'camera']);
  assert.deepEqual(touch.state(), idle);
});

test('a changing HUD preserves held controls and disabling the layout releases them', () => {
  const { touch, send, captures } = controller();
  send('pointerdown', 1, 325);
  touch.layout(buttons.filter(b => b.id !== 'reset'));
  assert.equal(touch.state().throttle, 1);
  touch.layout([]);
  assert.equal(captures.size, 0);
  assert.deepEqual(touch.state(), idle);
  send('pointerdown', 2, 35);
  touch.layout(buttons);
  send('pointermove', 2, 35);
  assert.deepEqual(touch.state(), idle);
});

test('interruptions and WebKit gesture cancellation cannot leave a pedal latched', () => {
  const { canvas, send, win, doc, touch } = controller();
  for (const type of ['pagehide', 'blur', 'orientationchange', 'visibilitychange', 'touchcancel']) {
    send('pointerdown', 1, 325);
    doc.hidden = true;
    if (type === 'visibilitychange') doc.dispatchEvent(new Event(type));
    else if (type === 'touchcancel') canvas.dispatchEvent(Object.assign(new Event(type), { touches: [] }));
    else win.dispatchEvent(new Event(type));
    assert.deepEqual(touch.state(), idle, type);
  }
});

test('zoom and selection protection stays on the game canvas and is removed on teardown', () => {
  const { send, touch, doc, canvas } = controller();
  for (const type of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'dblclick', 'selectstart', 'contextmenu']) {
    assert.ok(send(type));
    assert.ok(!send(type, 0, 0, 0, doc));
  }
  send('pointerdown', 4, 35, 225, canvas, 'mouse');
  assert.equal(touch.state().steer, -1);
  touch.destroy();
  assert.ok(!send('gesturestart'));
  send('pointerdown', 1, 325);
  assert.deepEqual(touch.state(), idle);
});
