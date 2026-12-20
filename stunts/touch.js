'use strict';

(function (root) {
  const steering = id => id === 'left' || id === 'right';
  const pedal = id => id === 'gas' || id === 'brake';
  const shift = id => id === 'up' || id === 'down';
  const contains = (b, x, y, margin = 0) => x >= b.x - margin && x <= b.x + b.w + margin &&
    y >= b.y - margin && y <= b.y + b.h + margin;
  const prevent = event => { if (event.cancelable) event.preventDefault(); };
  const clamp = value => Math.max(-1, Math.min(1, value));

  // The HUD and pointer hit boxes share CSS pixels, independent of WebGL resolution.
  class StuntExTouch {
    constructor(element, onShift, onAction, onSteer) {
      this.element = element;
      this.buttons = [];
      this.contacts = new Map();
      this.onSteer = onSteer;
      this.listeners = [];
      const listen = (target, type, fn) => {
        target.addEventListener(type, fn, { passive: false });
        this.listeners.push(() => target.removeEventListener(type, fn));
      };
      const doc = element.ownerDocument;
      const win = doc.defaultView;
      listen(element, 'pointerdown', event => {
        if (event.button !== 0 || !this.buttons.length) return;
        prevent(event);
        const { x, y } = this.point(event);
        let button = this.buttons.find(b => contains(b, x, y));
        if (!button) {
          // The space between the arrows is also a neutral starting point.
          const left = this.buttons.find(b => b.id === 'left');
          const right = this.buttons.find(b => b.id === 'right');
          if (left && right && x > left.x + left.w && x < right.x &&
              y >= left.y && y <= left.y + left.h) button = left;
        }
        if (!button) return;
        const { id } = button;
        const finger = { start: id, id, turn: 0, type: event.pointerType };
        if (steering(id)) this.slide(finger, x, y);
        this.contacts.set(event.pointerId, finger);
        if (steering(id)) onSteer?.(event.timeStamp);
        // A system gesture may have taken capture already. The window-level
        // release handler below still lets the player lift outside the canvas.
        try { element.setPointerCapture(event.pointerId); } catch { /* capture unavailable */ }
        if (shift(id)) onShift(id === 'up' ? 1 : -1);
      });
      const cancel = event => {
        const finger = this.contacts.get(event.pointerId);
        if (!finger) return;
        this.contacts.delete(event.pointerId);
        if (steering(finger.start)) onSteer?.(event.timeStamp);
      };
      listen(element, 'pointermove', event => {
        const finger = this.contacts.get(event.pointerId);
        if (!finger) return;
        if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
          cancel(event);
          return;
        }
        const { x, y } = this.point(event);
        this.slide(finger, x, y);
        if (steering(finger.start)) onSteer?.(event.timeStamp);
      });
      const release = event => {
        const finger = this.contacts.get(event.pointerId);
        if (!finger) return;
        cancel(event);
        const id = finger.start;
        if (steering(id) || pedal(id) || id === 'handbrake' || shift(id)) return;
        const { x, y } = this.point(event);
        if (this.buttons.some(b => b.id === id && contains(b, x, y))) onAction(id);
      };
      listen(element, 'pointerup', release);
      listen(element, 'pointercancel', cancel);
      listen(win, 'pointerup', release);
      listen(win, 'pointercancel', cancel);
      listen(element, 'lostpointercapture', cancel);
      const clear = () => this.clear();
      for (const type of ['blur', 'pagehide', 'orientationchange']) listen(win, type, clear);
      listen(doc, 'visibilitychange', () => { if (doc.hidden) clear(); });

      // Suppress iOS pinch, double-tap zoom and long-press selection only on
      // the game surface. Browser gestures elsewhere still belong to Safari.
      for (const type of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange',
        'dblclick', 'selectstart', 'contextmenu', 'dragstart']) listen(element, type, prevent);
      // WebKit can interrupt a gesture without delivering every pointerup.
      const touchEnd = event => {
        prevent(event);
        if (!event.touches.length) {
          for (const [pointer, finger] of this.contacts) {
            if (finger.type === 'touch') this.contacts.delete(pointer);
          }
          onSteer?.(event.timeStamp);
        }
      };
      listen(element, 'touchend', touchEnd);
      listen(element, 'touchcancel', touchEnd);
    }

    point(event) {
      const bounds = this.element.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    layout(buttons) {
      this.buttons = buttons;
      if (!buttons.length) this.clear();
      for (const [pointer, finger] of this.contacts) {
        if (!buttons.some(b => b.id === finger.start)) this.contacts.delete(pointer);
      }
    }

    // Keep each thumb in the group it started on. A steering swipe can
    // cross neutral, but never activate the brake, shifter or pause menu.
    slide(finger, x, y) {
      const start = this.buttons.find(b => b.id === finger.start);
      if (steering(finger.start)) {
        const left = this.buttons.find(b => b.id === 'left');
        const right = this.buttons.find(b => b.id === 'right');
        // Use the same curve on contact and during a swipe. This also
        // makes gentle corrections possible without moving the thumb first.
        if (left && right) {
          const middle = (left.x + left.w + right.x) / 2;
          const delta = x - middle;
          const span = delta < 0 ? middle - left.x - left.w / 2 : right.x + right.w / 2 - middle;
          const dead = Math.max(4, (right.x - left.x - left.w) / 2);
          const amount = Math.max(0, Math.abs(delta) - dead) / Math.max(1, span - dead - 1);
          finger.turn = contains(left, x, y, 24) || contains(right, x, y, 24)
            ? clamp(Math.sign(delta) * amount) : 0;
        } else finger.turn = 0;
        finger.id = finger.turn < 0 ? 'left' : finger.turn > 0 ? 'right' : null;
      } else if (pedal(finger.start)) {
        // Ignore small movements into the gutter between the two pedals.
        const hit = this.buttons.find(b => pedal(b.id) && contains(b, x, y));
        if (hit) finger.id = hit.id;
        else if (!this.buttons.some(b => b.id === finger.id && contains(b, x, y, 12))) finger.id = null;
      } else finger.id = contains(start, x, y, 8) ? start.id : null;
    }

    active(id) {
      for (const finger of this.contacts.values()) if (finger.id === id) return true;
      return false;
    }

    state() {
      let steer = 0, throttle = 0, brake = 0, handbrake = false;
      for (const finger of this.contacts.values()) {
        steer += finger.turn;
        if (finger.id === 'gas') throttle = 1;
        if (finger.id === 'brake') brake = 1;
        if (finger.id === 'handbrake') handbrake = true;
      }
      return { steer: clamp(steer), throttle, brake, handbrake };
    }

    clear() {
      for (const pointer of this.contacts.keys()) {
        if (this.element.hasPointerCapture?.(pointer)) this.element.releasePointerCapture(pointer);
      }
      this.contacts.clear();
      this.onSteer?.(performance.now());
    }

    destroy() {
      this.clear();
      for (const remove of this.listeners) remove();
      this.listeners.length = 0;
    }
  }

  root.StuntExTouch = StuntExTouch;
})(globalThis);
