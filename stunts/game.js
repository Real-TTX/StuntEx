// Alpha game loop: drive the original track in the original car, with Stunts-style cameras,
// lap timing, crashes and replays.
'use strict';
(function (root) {
  const { V, Q } = root;
  const P = root.StuntsPhysics, S = P.SCALE, ANG = 2 * Math.PI / 1024;
  const DT = 1 / 240;

  // The original loop is 12 flat segments; at speed each 30-degree joint acts like a kerb and flips the car.
  // The game gives loops their own physical model, so collision uses a smooth surface fitted to the
  // loop shape's own dimensions (circle r=449 centred at y=524, 31-degree run-in ramps, width 400,
  // centre line drifting from x=-200 to x=+200), in Stunts shape-local units.
  function loopSurface() {
    const R = 449, CY = 524, W = 200, quads = [];
    const ramp = 31 * Math.PI / 180, fil = 250, tl = fil * Math.tan(ramp / 2);
    // profile for the climbing half, as (y, z) points from the ground run-in up to the top
    const prof = [];
    for (let i = 0; i <= 8; i++) { const a = ramp * i / 8; prof.push([fil - fil * Math.cos(a), -tl + fil * Math.sin(a)]); }
    const a0 = Math.atan2(224, 524 - 135);               // where the ramp meets the circle
    for (let i = 0; i <= 64; i++) { const a = a0 + (Math.PI - a0) * i / 64; prof.push([CY - R * Math.cos(a), R * Math.sin(a)]); }
    const half = prof.length;
    // descending half mirrors z; the centre line drifts across the full width over the whole loop
    const path = prof.concat(prof.slice(0, -1).reverse().map(([y, z]) => [y, -z]));
    let len = 0; const cum = [0];
    for (let i = 1; i < path.length; i++) { len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); cum.push(len); }
    for (let i = 1; i < path.length; i++) {
      const x0 = -W + 2 * W * cum[i - 1] / len, x1 = -W + 2 * W * cum[i] / len;
      const [y0, z0] = path[i - 1], [y1, z1] = path[i];
      quads.push([[x0 - W, y0, z0], [x0 + W, y0, z0], [x1 + W, y1, z1], [x1 - W, y1, z1]]);
      quads[quads.length - 1].centre = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    }
    return quads;
  }
  const LOOP_QUADS = loopSurface();

  // Shape polygons placed in the world, converted to metres in Three.js axes
  function buildCollision(assets, layout) {
    const W = new P.CollisionWorld(6);
    W.stunts = layout.stunts || [];
    // The guardrails must still be solid when a car is no longer following
    // the ribbon. Trace the same edges as the rendered guardrails.
    for (const { frames } of W.stunts) {
      for (const offset of [-7.9, 7.9]) {
        let last, top;
        for (const f of frames) {
          const base = V.madd(f.centre, f.right, offset);
          const edge = V.madd(base, f.up, .75);
          if (last) {
            W.add(last, base, edge, P.SURF_ROAD);
            W.add(last, edge, top, P.SURF_ROAD);
          }
          last = base;
          top = edge;
        }
      }
    }
    for (const p of layout.place) {
      const sh = assets.shapes[p.shape]; if (!sh) continue;
      if (p.kind === 'fence') continue;
      const a = -p.rot * ANG, c = Math.cos(a), s = Math.sin(a);
      const tv = sh.verts.map(v => {
        const x = v[0], y = v[1], z = -v[2];
        return [(x * c + z * s + p.x) * S, (y + p.y) * S, (-x * s + z * c - p.z) * S];
      });
      const surf = p.kind === 'terrain' || p.kind === 'scenery' ? P.SURF_GRASS : [P.SURF_ROAD, P.SURF_DIRT, P.SURF_ICE][p.paint] ?? P.SURF_ROAD;
      if (p.shape === 'loop') {
        const tf = v => { const x = v[0], y = v[1], z = -v[2]; return [(x * c + z * s + p.x) * S, (y + p.y) * S, (-x * s + z * c - p.z) * S]; };
        const ax = V.norm(V.sub(tf([1, 0, 0]), tf([0, 0, 0])));
        for (const q of LOOP_QUADS) {
          const t = q.map(tf), guide = { point: tf(q.centre), axis: ax };
          W.add(t[0], t[1], t[2], surf, guide); W.add(t[0], t[2], t[3], surf, guide);
        }
        continue;
      }
      for (const pr of sh.prims) {
        if (pr.type < 3 || pr.type > 10) continue;
        const pts = pr.idx.map(i => tv[i]);
        for (let i = 1; i < pts.length - 1; i++) { W.add(pts[0], pts[i], pts[i + 1], surf); W.tris[W.tris.length - 1].src = p.shape; }
      }
    }
    return W;
  }

  function keySteer(keys, transmission) {
    const wasd = transmission !== 'manual';
    const right = keys.has('ArrowRight') || (wasd && keys.has('KeyD'));
    const left = keys.has('ArrowLeft') || (wasd && keys.has('KeyA'));
    return Number(right) - Number(left);
  }

  class Game {
    constructor(opts) {
      Object.assign(this, opts); // assets, world, renderer, camera, hud
      this.keys = new Set();
      this.view = 'chase';
      this.mode = 'drive';
      this.replay = null;
      this.turns = [];
      this.liveSteer = 0;
      const key = (e, down) => {
        // The release can arrive over a menu, or with a modifier held.
        // Neither the focused element nor a shortcut may latch a control.
        if (!down) this.keys.delete(e.code);
        this.onKey(e, down);
        this.recordSteer(e.timeStamp);
      };
      addEventListener('keydown', e => key(e, true));
      addEventListener('keyup', e => key(e, false));
      addEventListener('blur', () => this.clearKeys());
    }
    clearKeys() {
      this.keys.clear();
      this.turns.length = 0;
      this.liveSteer = 0;
    }
    recordSteer(at) {
      const value = this.touch?.state().steer || keySteer(this.keys, this.transmission);
      if (value === this.liveSteer) return;
      if (at > 1e12) at -= performance.timeOrigin;
      if (this.mode === 'drive' && Number.isFinite(at)) this.turns.push({ at, before: this.liveSteer });
      this.liveSteer = value;
    }
    onKey(e, down) {
      if (e.target && /INPUT|SELECT/.test(e.target.tagName)) return;
      const k = e.code;
      if (this.transmission === 'manual' && (k === 'KeyA' || k === 'KeyZ')) {
        e.preventDefault();
        if (down && !e.repeat && (this.mode === 'drive' || this.mode === 'countdown')) this.car?.shift(k === 'KeyA' ? 1 : -1);
        return;
      }
      if (down) this.keys.add(k); else this.keys.delete(k);
      if (/^Arrow|Space/.test(k)) e.preventDefault();
      if (!down) return;
      if (k === 'F1' || k === 'Digit1') { this.view = 'cockpit'; e.preventDefault(); }
      if (k === 'F2' || k === 'Digit2') { this.view = 'chase'; e.preventDefault(); }
      if (k === 'F3' || k === 'Digit3') { this.view = 'tv'; e.preventDefault(); }
      if (k === 'F4' || k === 'Digit4') { this.view = 'orbit'; e.preventDefault(); }
      if (k === 'KeyR' && this.mode === 'drive') this.recover();
      if (k === 'Enter' && this.mode === 'finished') this.startReplay();
      else if (k === 'Enter' && this.mode === 'replay') this.restart();
      if (k === 'KeyP' && this.mode === 'replay') this.replay.playing = !this.replay.playing;
      if (k === 'Escape') this.restart();
    }
    async load(trackName, carId) {
      const trk = await this.assets.loadTrack(trackName);
      this.world.horizon = await this.assets.loadHorizon(trk.horizon);
      this.layout = this.world.buildTrack(trk);
      this.collision = buildCollision(this.assets, this.layout);
      this.carData = await this.assets.loadCar(carId);
      try { this.dash = await this.assets.loadDash(carId); } catch (e) { this.dash = null; }
      if (this.model) this.world.scene.remove(this.model);
      this.model = this.world.carModel(this.carData, 0);
      this.wheelMap = null;
      this.world.scene.add(this.model);
      this.car = new P.Car(this.carData.spec, this.collision);
      this.car.manual = this.transmission === 'manual';
      this.car.modelId = this.carData.id;
      this.course = trk.path;
      this.checkpoints = trk.checkpoints;
      // track tiles for lap validation
      this.roadTiles = new Set();
      trk.items.forEach((row, r) => row.forEach((e, c) => { if (e && e < 0x97 || (e >= 0xB3 && e <= 0xC5)) this.roadTiles.add(c + ',' + r); }));
      // TV cameras: beside every other track piece, raised above elevated road, offset to alternating sides
      this.tvCams = this.layout.place.filter(p => p.kind === 'track').filter((_, i) => i % 2 === 0)
        .map((p, i) => [p.x * S + (i & 1 ? 16 : -16), p.y * S + 9, -p.z * S + (i & 2 ? 16 : -16)]);
      this.tvCam = null;
      this.restart();
    }
    restart() {
      const st = this.practiceStart || this.layout.start || { x: 15360, y: 0, z: 15360, rot: 0 };
      this.startPos = [st.x * S, st.y * S + 0.5, -st.z * S];
      this.startYaw = -st.rot * ANG;
      this.car.reset(this.startPos, this.startYaw);
      this.safe = { pos: this.startPos.slice(), yaw: this.startYaw, t: 0 };
      this.time = 0; this.acc = 0; this.mode = this.practice ? 'drive' : 'countdown'; this.count = 3.2;
      if (this.turns) this.turns.length = 0;
      this.visited = new Set(); this.leftStart = false;
      this.nextCheckpoint = 0;
      this.recoveredAt = -Infinity;
      this.rec = []; this.replay = null; this.penalty = 0;
      this.hud.msg('');
    }
    recover(automatic = false) {
      // Fall back to the grid if a recovery point itself prevents driving away.
      if (this.quickRecovery && automatic && this.time - this.recoveredAt < 1) {
        this.safe = { pos: this.startPos.slice(), yaw: this.startYaw, t: this.time };
      }
      if (this.quickRecovery) this.nextCheckpoint = this.safe.nextCheckpoint || 0;
      this.recoveredAt = this.time;
      this.car.reset(this.safe.pos, this.safe.yaw);
      this.chase = this.chaseDir = this.tvCam = null;
      if (!this.practice) this.penalty += 3;
      this.hud.flash(this.practice ? 'Zurückgesetzt' : '+3 s recovery');
    }
    input() {
      const k = this.keys, has = (...c) => c.some(x => k.has(x));
      let steer = keySteer(k, this.transmission);
      let throttle = has('ArrowUp', 'KeyW') ? 1 : 0, brake = has('ArrowDown', 'KeyS') ? 1 : 0;
      const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(p => p);
      if (pad) {
        // Keep the stick continuous through its dead zone. A resting pad
        // with drift must not override the keyboard during a correction.
        const x = pad.axes[0] || 0;
        if (!steer && Math.abs(x) > .12)
          steer = Math.sign(x) * Math.min(1, (Math.abs(x) - .12) / .88);
        throttle = Math.max(throttle, pad.buttons[7] ? pad.buttons[7].value : 0, pad.buttons[0] && pad.buttons[0].pressed ? 1 : 0);
        brake = Math.max(brake, pad.buttons[6] ? pad.buttons[6].value : 0, pad.buttons[1] && pad.buttons[1].pressed ? 1 : 0);
      }
      const touch = this.touch?.state();
      if (touch) {
        if (touch.steer) steer = touch.steer;
        throttle = Math.max(throttle, touch.throttle);
        brake = Math.max(brake, touch.brake);
      }
      // Holding brake at a standstill selects reverse.
      const reverse = brake > 0 && Math.abs(this.car.speed) < 1.5 && !throttle ? true : (this.car.gear === -1 && brake > 0);
      if (reverse && !this.car.manual) { const t = brake; brake = throttle; throttle = t; }
      return { steer, throttle, brake, handbrake: has('Space') || !!touch?.handbrake, reverse };
    }
    tile() { return [Math.floor(this.car.pos[0] / S / 1024), Math.floor(-this.car.pos[2] / S / 1024)]; }
    checkGate(before, after) {
      if (this.practiceStart) return; // R always repeats the chosen stunt.
      const g = this.checkpoints[this.nextCheckpoint];
      if (g.section) {
        // The loop doubles back above its entrance. Validating arc length
        // prevents a ground-level shortcut from triggering an overhead gate.
        if (this.car.stunt?.section !== g.section || this.car.stunt.distance < g.distance) return;
        this.nextCheckpoint++;
        return;
      }
      const distance = p => (p[0] - g.x) * g.dx + (p[2] - g.z) * g.dz;
      const from = distance(before), to = distance(after);
      if (from >= 0 || to < 0) return;
      const t = -from / (to - from);
      const x = before[0] + (after[0] - before[0]) * t - g.x;
      const z = before[2] + (after[2] - before[2]) * t - g.z;
      if (Math.abs(x * g.dz - z * g.dx) > g.halfWidth) return;
      this.nextCheckpoint++;
      if (this.nextCheckpoint === this.checkpoints.length) {
        if (!this.practice) { this.finish(); return; }
        this.nextCheckpoint = 0;
      }
      const road = this.collision.raycast([g.x, g.y + 1, g.z], [0, -1, 0], 2);
      if (!g.runUp && road && road.surf !== P.SURF_GRASS && road.n[1] > 0.985) {
        this.safe = { pos: [g.x, road.p[1] + 0.22, g.z], yaw: Math.atan2(-g.dx, -g.dz), t: this.time,
          nextCheckpoint: this.nextCheckpoint };
      }
    }
    farFromCourse() {
      const [x, y, z] = this.car.pos;
      // Project onto segments so long straights and elevated roads get the same margin.
      return this.course.every((a, i) => {
        const b = this.course[(i + 1) % this.course.length];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
        const height = y - (a[1] + t * (b[1] - a[1]));
        return (x - a[0] - t * dx) ** 2 + (z - a[2] - t * dz) ** 2 > 32 ** 2 || height < -6 || height > 35;
      });
    }
    update(dt, now) {
      if (this.mode === 'replay') { this.updateReplay(dt); return; }
      if (this.mode === 'countdown') {
        this.count -= dt;
        if (this.count <= 0) {
          this.mode = 'drive';
          this.hud.msg('GO');
        } else this.hud.msg(String(Math.min(3, Math.ceil(this.count))));
      }
      const driving = this.mode === 'drive';
      const inp = driving ? this.input() : { steer: 0, throttle: 0, brake: 1, reverse: false };
      // Only a corrupt simulation state needs automatic recovery. Leaving
      // the road or coming to rest upside down is part of the race.
      if (this.quickRecovery && driving && (!this.car.pos.every(Number.isFinite) || !this.car.q.every(Number.isFinite) ||
          !this.car.vel.every(Number.isFinite) || !this.car.w.every(Number.isFinite))) {
        this.recover(true); return;
      }
      const before = this.car.pos;
      // Sample timestamped changes at each 240 Hz physics step. A brief tap
      // can start and end between two rendered frames on a busy circuit.
      const turns = this.turns, current = inp.steer;
      if (turns && (!driving || !Number.isFinite(now))) turns.length = 0;
      this.acc += dt;
      while (this.acc >= DT) {
        if (turns?.length) {
          const midpoint = now - (this.acc - DT / 2) * 1000;
          while (turns.length && turns[0].at <= midpoint) turns.shift();
          inp.steer = turns.length ? turns[0].before : current;
        }
        this.car.step(DT, inp);
        if (driving) this.afterPhysicsStep?.(DT);
        this.acc -= DT;
      }
      if (driving) {
        // Keep green visible briefly on the race clock so pausing freezes it.
        if (this.count <= 0 && this.time < .55 && this.time + dt >= .55) this.hud.msg('');
        this.time += dt;
      }
      // record at 30 Hz for replays
      if (!this.practice && this.mode !== 'countdown' &&
          (this.rec.length === 0 || this.time - this.rec[this.rec.length - 1].t >= 1 / 30)) this.rec.push(this.snapshot());
      if (this.car.stuntFall || this.car.tumble) return;
      if (driving) {
        if (this.checkpoints?.length) { this.checkGate(before, this.car.pos); return; }
        const [c, r] = this.tile(), key = c + ',' + r;
        if (this.roadTiles.has(key)) this.visited.add(key);
        const up = Q.rotate(this.car.q, [0, 1, 0]);
        if (up[1] > 0.95 && this.car.wheels.every(w => w.load > 0) && this.time - this.safe.t > 1) {
          const f = Q.rotate(this.car.q, [0, 0, -1]);
          this.safe = { pos: V.add(this.car.pos, [0, 0.3, 0]), yaw: Math.atan2(-f[0], -f[2]), t: this.time };
        }
        const st = this.layout.start;
        const onStart = st && c === st.tile[0] && r === st.tile[1];
        if (!onStart && this.time > 3) this.leftStart = true;
        if (onStart && this.leftStart) {
          const need = Math.floor(this.roadTiles.size * 0.85);
          if (this.visited.size >= need) this.finish();
          else if (!this.warned) { this.warned = true; this.hud.flash('Missed part of the track: ' + (need - this.visited.size) + ' tiles to go'); setTimeout(() => this.warned = false, 3000); }
        }
      }
    }
    finish() {
      this.mode = 'finished';
      const total = this.time + this.penalty;
      let best = null;
      try { best = parseFloat(localStorage.getItem('restunts-best') || ''); } catch (e) { /* storage unavailable */ }
      const isBest = !best || total < best;
      if (isBest) try { localStorage.setItem('restunts-best', String(total)); } catch (e) { /* storage unavailable */ }
      this.hud.msg('FINISH  ' + fmt(total) + (isBest ? '  NEW BEST' : '') + '\nEnter: watch replay · Esc: race again');
    }
    snapshot() {
      const { stuntFall: fall, tumble } = this.car;
      return { t: this.time, pos: this.car.pos.slice(), q: this.car.q.slice(), steer: this.car.steer, spin: this.car.wheels.map(w => w.spin), kmh: this.car.kmh, rpm: this.car.rpm, gear: this.car.gear, crashed: !!this.car.crashed,
        recoveredAt: this.recoveredAt,
        tumble: tumble ? { time: tumble.time, impacts: tumble.impacts, resting: tumble.resting } : null,
        stunt: this.car.stunt ? { section: this.car.stunt.section, distance: this.car.stunt.distance } : null,
        stuntFall: fall ? { section: fall.section, distance: fall.distance, time: fall.time } : null };
    }
    startReplay() {
      this.mode = 'replay'; this.replay = { i: 0, t: 0, playing: true, speed: 1 };
      this.view = 'tv';
      this.hud.msg('');
    }
    updateReplay(dt) {
      const R = this.replay, rec = this.rec;
      if (R.playing) R.t += dt * R.speed;
      if (R.t > rec[rec.length - 1].t) R.t = 0;
      while (R.i < rec.length - 1 && rec[R.i + 1].t <= R.t) R.i++;
      while (R.i > 0 && rec[R.i].t > R.t) R.i--;
      const a = rec[R.i], b = rec[Math.min(R.i + 1, rec.length - 1)];
      // Only a return to a checkpoint breaks the trajectory. First contact,
      // subsequent impacts and settling back on the wheels are continuous.
      const reset = a.recoveredAt !== b.recoveredAt;
      const k = !reset && b.t > a.t ? Math.max(0, Math.min(1, (R.t - a.t) / (b.t - a.t))) : 0;
      this.car.pos = V.lerp(a.pos, b.pos, k); this.car.q = Q.slerp(a.q, b.q, k); this.car.steer = a.steer;
      // Both loss of contact and first impact can occur between samples.
      const phase = (from, to) => {
        if (from) return { ...from, time: from.time + (to ? to.time - from.time : b.t - a.t) * k };
        if (!to || reset) return null;
        const time = R.t - (b.t - to.time);
        return time >= 0 ? { ...to, time } : null;
      };
      this.car.tumble = phase(a.tumble, b.tumble);
      this.car.stuntFall = this.car.tumble ? null : phase(a.stuntFall, b.stuntFall);
      const guide = b.stunt || b.stuntFall;
      this.car.stunt = !this.car.tumble && !this.car.stuntFall && a.stunt ? { section: a.stunt.section,
        distance: a.stunt.distance + ((guide?.distance ?? a.stunt.distance) - a.stunt.distance)*k } : null;
      this.car.wheels.forEach((w, i) => w.spin = a.spin[i] + (b.spin[i] - a.spin[i]) * k);
      this.car.speed = (a.kmh + (b.kmh - a.kmh) * k) / 3.6;
      if (this.car.stuntFall || this.car.tumble) {
        // The airborne speedometer reads the magnitude of world velocity.
        // Its direction follows the trajectory even while the car tumbles.
        const path = V.sub(b.pos, a.pos);
        const direction = !reset && V.len(path) > 1e-6 ? V.norm(path) : Q.rotate(this.car.q, [0, 0, -1]);
        this.car.vel = V.scale(direction, this.car.speed);
      }
      this.car.rpm = a.rpm; this.car.gear = a.gear;
      this.hud.replay(R.t, rec[rec.length - 1].t);
    }
    // Sync the car model and camera
    present(camera, dt) {
      const car = this.car, m = this.model;
      const tumble = car.tumble, replay = this.mode === 'replay' ? this.replay : null;
      const now = replay ? replay.t : this.time;
      const recoveredAt = replay ? this.rec[replay.i].recoveredAt : this.recoveredAt;
      if (this.cameraRecovery !== recoveredAt || this.cameraReplay !== replay ||
          (replay && Math.abs(now - this.cameraTime) > .2)) {
        this.chase = this.chaseDir = this.tvCam = this.tumbleView = this.resumeView = this.lastFlight = this.lastPose = null;
      }
      this.cameraTime = now;
      this.cameraReplay = replay;
      this.cameraRecovery = recoveredAt;
      const body = V.add(car.pos, Q.rotate(car.q, car.cog));
      if (this.resumeView && (this.resumeView.view !== this.view || now - this.resumeView.at >= .75 ||
          now < this.resumeView.at || car.stunt || car.stuntFall || tumble)) this.resumeView = null;
      if (!tumble) {
        if (this.tumbleView && !car.stuntFall && !car.stunt && this.tumbleView.view === this.view) {
          const arm = V.sub(camera.position.toArray(), body);
          const q = camera.quaternion.toArray();
          this.resumeView = { at: now, view: this.view, distance: V.len(arm), fov: camera.fov,
            q: this.view === 'cockpit' ? Q.mul(Q.conj(car.q), q) : q };
          if (this.view === 'orbit') this.orbitA = Math.atan2(arm[2], arm[0]);
        }
        this.tumbleView = null;
        this.lastFlight = car.stuntFall;
        this.lastPose = car.q;
      } else if (!this.tumbleView) {
        // Keep the approach direction after first contact. On replay seeks
        // recover it from the last pre-impact pose, not the current spin.
        if (replay) {
          let i = replay.i;
          while (i >= 0 && this.rec[i].tumble) i--;
          const before = this.rec[i];
          this.lastFlight = before?.recoveredAt === recoveredAt ? before?.stuntFall : null;
          this.lastPose = before?.recoveredAt === recoveredAt ? before?.q : null;
        }
        const f = Q.rotate(this.lastPose ?? car.q, [0, 0, -1]);
        const yaw = Math.atan2(f[0], -f[2]);
        this.tumbleView = { fall: this.lastFlight, heading: [Math.sin(yaw), 0, -Math.cos(yaw)] };
      }
      const fall = car.stuntFall ?? this.tumbleView?.fall;
      this.stuntSection = fall?.section ?? car.stunt?.section;
      this.stuntView = fall ? 1 : car.stunt ? Math.min(1, car.stunt.distance/16, (this.stuntSection.length-car.stunt.distance)/16) : 0;
      m.position.set(...car.pos);
      m.quaternion.set(...car.q);
      const formula = car.modelId === 'formula';
      m.visible = this.view !== 'cockpit' || formula;
      if (m.driver) m.driver.visible = this.view !== 'cockpit';
      if (formula && !this.wheelMap) {
        // The rear-view camera uses the default layer. Keep the driver's
        // airbox and rear wing out of the reflection.
        m.traverse(part => part.layers.set(1));
        camera.layers.enable(1);
      }
      if (!this.wheelMap) this.wheelMap = m.wheels.map(w => {
        let bi = 0, bd = Infinity;
        car.wheels.forEach((pw, i) => { const d = Math.hypot(pw.mount[0] - w.position.x * S, pw.mount[2] - w.position.z * S); if (d < bd) { bd = d; bi = i; } });
        return bi;
      });
      // Replays store the steering angle at the sample rate. Interpolate it
      // together with wheel spin for the front wheels and dashboard.
      this.visualSteer = car.steer;
      if (this.mode === 'replay') {
        const { i, t } = this.replay;
        const a = this.rec[i], b = this.rec[i + 1];
        if (b && b.t > a.t && a.recoveredAt === b.recoveredAt) {
          this.visualSteer = a.steer + (b.steer - a.steer) * Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
        }
      }
      for (const [i, w] of m.wheels.entries()) {
        const pw = car.wheels[this.wheelMap[i]];
        w.rotation.y = w.front ? -this.visualSteer : 0;
        if (w.spin) w.spin.rotation.x = -(pw ? pw.spin : 0);
      }
      const f = Q.rotate(car.q, [0, 0, -1]), up = Q.rotate(car.q, [0, 1, 0]);
      const section = this.stuntSection;
      const follow = this.stuntView ** 2 * (3 - 2 * this.stuntView);
      const worldUp = [0, 1, 0];
      const twistRadius = section?.kind === 'roll'
        ? (section.frames[Math.floor(section.frames.length / 2)].centre[1] - section.frames[0].centre[1]) / 2 : 0;
      const seconds = fall ? fall.time + (tumble?.time ?? 0) : 0;
      const ease = t => t * t * (3 - 2 * t);
      const airborne = ease(Math.min(1, Math.max(0, (seconds - .16) / 1.1)));
      const impact = tumble ? ease(Math.min(1, tumble.time / .45)) : 0;
      // Check from inside the body towards the lens. A driver ducking under
      // the roof must stay inside the car even on an elevated upside-down road.
      const safeEye = (eye, inside = false) => {
        // After rolling upright the car can still be alongside a rail.
        if (!tumble && !fall && !this.resumeView && this.view !== 'chase') return eye;
        eye = eye.slice();
        eye[1] = Math.max(inside ? .16 : .7, eye[1]);
        const beam = V.sub(eye, body), length = V.len(beam);
        if (length < .01) return eye;
        const dir = V.scale(beam, 1 / length), pad = inside ? .16 : .4;
        const hit = this.collision.raycast(body, dir, length + pad);
        if (!hit) return eye;
        if (!inside && hit.t < 4) {
          // A rail beside the car would force a very close shot. Slide the
          // arm along its surface first, maintaining a view of the whole car.
          const alt = V.madd(eye, hit.n, pad - V.dot(V.sub(eye, hit.p), hit.n));
          const arm = V.sub(alt, body);
          if (alt[1] >= .7 && V.len(arm) > 4 &&
              !this.collision.raycast(body, V.norm(arm), V.len(arm) + .1)) return alt;
        }
        return V.madd(body, dir, Math.max(0, hit.t - pad));
      };
      // When the car leaves its guide, keep the moving cameras on the
      // inside of the road. Project only the obstructed part of their arm.
      const clearDeck = eye => {
        if (!fall) return eye;
        const frames = section.frames, start = frames[0];
        if (section.kind === 'loop') {
          const top = frames[Math.floor(frames.length / 2)].centre;
          const radius = (top[1] - start.centre[1]) / 2;
          const delta = V.sub(eye, V.madd(top, worldUp, -radius));
          const radial = V.madd(delta, start.right, -V.dot(delta, start.right));
          return V.madd(eye, radial, Math.min(0, (radius - 1.6) / V.len(radial) - 1));
        }
        const along = frame => V.dot(V.sub(frame.centre, eye), start.forward);
        const i = frames.findIndex(frame => along(frame) >= 0);
        if (i <= 0) return eye;
        const a = frames[i-1], b = frames[i];
        const t = along(a) / (along(a) - along(b));
        const normal = V.norm(V.lerp(a.up, b.up, t));
        const height = V.dot(normal, V.sub(eye, V.lerp(a.centre, b.centre, t)));
        return V.madd(eye, normal, Math.max(0, 1.8 - height));
      };
      let mountQ = car.q;
      if (fall && (this.view === 'chase' || this.view === 'orbit')) {
        // Let the car tumble independently of the trailing camera. Rebuild
        // the departure frame from arc length so seeking a replay is stable.
        const frames = section.frames;
        const next = frames.findIndex(frame => frame.distance >= fall.distance);
        const i = next < 0 ? frames.length - 1 : Math.max(1, next);
        const a = frames[i - 1], b = frames[i];
        const t = Math.max(0, Math.min(1, (fall.distance - a.distance) / (b.distance - a.distance)));
        const departure = Q.slerp(a.q, b.q, t);
        // Look diagonally down the open space between the two approach
        // rails instead of filming across either rail at ground level.
        const forward = section.kind === 'loop'
          ? V.norm(V.madd(frames[0].forward, frames[0].right, -.5))
          : frames[0].forward;
        const level = Q.fromAxes(V.cross(forward, worldUp), worldUp, V.scale(forward, -1));
        // An orbit around a twisting deck must not roll a second time
        // towards the horizon and pass directly over the driver's head.
        const hold = this.view === 'orbit' && section.kind === 'roll';
        mountQ = seconds < .16 ? Q.slerp(car.q, departure, ease(seconds / .16))
          : hold ? departure : Q.slerp(departure, level, airborne);
      }
      // The blending zones are straight. Inside the figure, including the
      // vertical parts, use the complete recorded frame without extracting yaw.
      const rideUp = mountQ !== car.q ? Q.rotate(mountQ, worldUp) : follow === 1 ? up : V.norm(V.lerp(worldUp, up, follow));
      if (this.view !== 'chase') this.chase = this.chaseDir = null;
      const jump = this.view === 'tv' && !section && this.layout.jumps?.find(({ start, forward }) => {
        const delta = V.sub(car.pos, start);
        const along = V.dot(delta, forward);
        return along >= -8 && along < 105 && Math.abs(V.dot(delta, V.cross(forward, worldUp))) < 10;
      });
      let fov = 55;
      if (this.view === 'cockpit') {
        // Frame the road through the exposed glass. The open car also needs
        // horizontal room for the front wheels when the phone is upright.
        const portrait = Math.max(0, Math.min(1, (1.45 - camera.aspect) / .95));
        const wide = Math.max(0, Math.min(1, (camera.aspect - 1.8) / .7));
        fov = formula ? 59 + 38 * portrait - 6 * wide : 60 + 24 * portrait - 7 * wide;
        const horizon = formula ? .33 + .083 * portrait : .31 + .062 * portrait - .015 * wide;
        const dip = (1 - 2 * horizon) * Math.tan(fov * Math.PI / 360);
        const loop = section?.kind === 'loop' ? follow : 0;
        fov += Math.min(110 - fov, 9 + 14 * portrait) * loop;
        const seat = formula ? [0, 1.23, .02] : [car.modelId === 'prototype' ? 0 : -.23,
          car.spec.body ? car.spec.body[3] + .16 : car.modelId === 'sprint' ? 1.5 : 1.38, .12];
        const eye = safeEye(V.add(car.pos, Q.rotate(car.q, seat)), true);
        // The F6 nose and front axle are part of the 3D model. Keep the
        // eye fixed relative to them and the wheel through takeoff and landing.
        const fixed = formula || tumble;
        const tilt = Math.max(-.19, Math.min(.19, f[1] * .64));
        const headUp = fixed ? up : V.norm(V.lerp(rideUp, up, .75));
        const heading = fixed ? f : V.norm([f[0], tilt + (f[1] - tilt) * follow, f[2]]);
        // The cockpit follows body yaw. Looking along the steering rack
        // made the horizon snap back on release while the car still turned.
        // Look further along the rising road in a loop. A barrel roll keeps
        // the usual sight line down the asphalt while the world turns around it.
        const pitch = dip * (1 - loop * .55) * (formula ? 1 : 1 - airborne * .45);
        camera.position.set(...eye);
        camera.up.set(...headUp);
        camera.lookAt(...V.add(eye, V.madd(heading, headUp, -pitch)));
      } else if (this.view === 'chase') {
        // Remove the normal heading lag before rotating over the top. A
        // trailing camera in world coordinates would cut through the road.
        const yaw = section ? section.frames[0].forward : this.tumbleView?.heading ?? V.norm([f[0], 0, f[2]]);
        this.chaseDir = this.chaseDir ? V.norm(V.lerp(this.chaseDir, yaw, 1 - Math.exp(-dt * 8))) : yaw;
        // A car landing between the two rails can drive out underneath the
        // loop. Raise the arm before the curved approach obscures the car.
        let underLoop = 0;
        if (!section) for (const stunt of this.collision.stunts ?? []) {
          if (stunt.kind !== 'loop') continue;
          const top = stunt.frames[Math.floor(stunt.frames.length / 2)];
          const delta = V.sub(body, top.centre), start = stunt.frames[0];
          const edge = Math.max(Math.abs(V.dot(delta, start.forward)), Math.abs(V.dot(delta, start.right)) - 3);
          underLoop = Math.max(underLoop, ease(Math.max(0, Math.min(1, (18 - edge) / 8))));
        }
        const height = 2.4 + Math.max(impact * 1.6, underLoop * 4.8);
        const want = V.madd(V.madd(V.lerp(car.pos, body, impact), this.chaseDir, -7.5), worldUp, height);
        if (!this.chase || V.len(V.sub(this.chase, want)) > 30) this.chase = want;
        this.chase = V.lerp(this.chase, want, 1 - Math.exp(-dt * 14));
        let eye = this.chase;
        const forward = fall ? Q.rotate(mountQ, [0, 0, -1]) : f;
        if (section) {
          // Lift over the exit rail as the falling chassis reaches the ground.
          const lift = section.kind === 'loop' ? airborne * Math.max(0, 3 - car.pos[1] * .6) : 0;
          let mount = V.madd(V.madd(V.lerp(car.pos, body, impact), forward, -7.7), rideUp, 3.8 + lift);
          if (section.kind === 'roll') {
            // Move towards the twist axis so the rotating edge of the road
            // cannot sweep through the camera when driving near either rail.
            const start = section.frames[0];
            const along = V.dot(V.sub(car.pos, start.centre), start.forward);
            const axis = V.madd(V.madd(start.centre, start.forward, along - 7.7), worldUp, twistRadius);
            mount = V.lerp(mount, axis, .5 * (1 - airborne));
          }
          eye = V.lerp(eye, mount, follow);
        }
        eye = safeEye(clearDeck(eye));
        if (tumble && fall) {
          this.chase = eye;
          this.chaseDir = V.norm([forward[0], 0, forward[2]]);
        }
        camera.position.set(...eye);
        camera.up.set(...rideUp);
        const target = V.madd(V.madd(car.pos, V.lerp(this.chaseDir, forward, follow), 3 - follow - 2*underLoop), rideUp, .9);
        camera.lookAt(...V.lerp(V.lerp(target, car.pos, airborne), body, impact));
      } else if (jump) {
        // Film from inside the line of flags. Hold the camera's height as
        // the car takes off, so the gap to the landing is visible.
        const along = V.dot(V.sub(car.pos, jump.start), jump.forward);
        const right = V.cross(jump.forward, worldUp);
        const eye = V.madd(V.madd(V.madd(jump.start, jump.forward, along + 13), right, 6), worldUp, 5.4);
        this.tvCam = null;
        camera.position.set(...safeEye(eye));
        camera.up.set(...worldUp);
        camera.lookAt(...V.lerp(V.madd(car.pos, worldUp, 1), body, impact));
        fov = camera.aspect < .85 ? 48 : 36;
      } else if (this.view === 'tv' && section) {
        // A fixed side camera can see the inside of the entire loop. The
        // screw is filmed facing backwards along its axis, horizon level.
        const frames = section.frames, start = frames[0];
        let target = V.madd(car.pos, up, formula ? .46 : .68);
        let eye, halfHeight;
        if (section.kind === 'loop') {
          const base = V.lerp(start.centre, frames.at(-1).centre, .5);
          const center = V.lerp(base, frames[Math.floor(frames.length / 2)].centre, .5);
          eye = V.madd(V.madd(V.madd(center, start.right, 38), start.forward, 14), worldUp, 13);
          target = V.lerp(target, center, .25 * (1 - airborne));
          halfHeight = Math.max(12, 9 / camera.aspect);
        } else {
          const along = V.dot(V.sub(car.pos, start.centre), start.forward);
          eye = V.madd(V.madd(start.centre, start.forward, along + 12), worldUp, twistRadius);
          if (fall) eye = clearDeck(V.lerp(eye, V.madd(V.madd(car.pos, start.forward, 12), worldUp, 2), airborne));
          halfHeight = Math.max(5, 3.6 / camera.aspect);
        }
        eye = safeEye(eye);
        this.tvCam = tumble ? eye : null;
        camera.position.set(...eye);
        camera.up.set(...worldUp);
        camera.lookAt(...target);
        fov = Math.min(90, 2 * Math.atan(halfHeight / V.len(V.sub(eye, target))) * 180 / Math.PI);
      } else if (this.view === 'tv') {
        const target = V.add(car.pos, [0, 0.8, 0]);
        const sees = c => {
          if (V.len(V.sub(c, target)) > 140) return false;
          const d = V.sub(target, c), L = V.len(d), h = this.collision.raycast(c, V.scale(d, 1 / L), L - 2.5);
          return !h;
        };
        if (!this.tvCam || !sees(this.tvCam)) {
          const sorted = this.tvCams.slice().sort((a, b) => V.len(V.sub(a, target)) - V.len(V.sub(b, target)));
          this.tvCam = sorted.slice(0, 12).find(sees) || V.add(target, [12, 8, 12]);
        }
        camera.position.set(...safeEye(this.tvCam)); camera.up.set(0, 1, 0); camera.lookAt(...V.lerp(target, body, impact));
        fov = Math.max(12, Math.min(55, 2 * Math.atan(6 / Math.max(1, V.len(V.sub(this.tvCam, car.pos)))) * 180 / Math.PI));
      } else {
        this.orbitA = (this.orbitA || 0) + dt * 0.25;
        const radius = 16 - 9 * follow;
        let arm = [Math.cos(this.orbitA) * radius, 6 - 1.8 * follow, Math.sin(this.orbitA) * radius];
        if (section) {
          const relative = Q.mul(mountQ, Q.conj(section.frames[0].q));
          arm = V.lerp(arm, Q.rotate(relative, arm), follow);
        }
        camera.position.set(...safeEye(clearDeck(V.add(V.lerp(car.pos, body, impact), arm))));
        camera.up.set(...rideUp);
        camera.lookAt(...V.lerp(V.madd(car.pos, rideUp, .6 * follow), body, impact));
      }
      if (this.tumbleView) this.tumbleView.view = this.view;
      // Regaining tyre contact should not cause a camera cut. Rotate the
      // exterior arm around the car rather than moving through the body.
      const resume = this.resumeView;
      if (resume) {
        const t = ease((now - resume.at) / .75);
        const q = camera.quaternion.toArray();
        if (this.view === 'cockpit') {
          camera.quaternion.set(...Q.slerp(Q.mul(car.q, resume.q), q, t));
        } else {
          const eye = camera.position.toArray(), length = V.len(V.sub(eye, body));
          const target = V.lerp(body, V.add(eye, Q.rotate(q, [0, 0, -length])), t);
          const rot = Q.slerp(resume.q, q, t);
          const arm = Q.rotate(rot, [0, 0, resume.distance + (length - resume.distance) * t]);
          camera.position.set(...safeEye(V.add(target, arm)));
          camera.up.set(...Q.rotate(rot, worldUp));
          camera.lookAt(...target);
        }
        fov = resume.fov + (fov - resume.fov) * t;
      }
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      this.hud.update(this);
    }
  }
  function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); }
  root.StuntsGame = { Game, fmt, buildCollision };
})(window);
