'use strict';

(function (root) {
  // Speeds are in m/s, lateral and braking limits in m/s². Every driver feeds
  // steering, throttle and brake into the same suspension and tyres as the player.
  const drivers = [
    { id: 'mila', name: 'Mila Voss', difficulty: 'Leicht', car: 'sprint', color: '#23d6c6',
      style: 'Vorsichtig in Kurven', topSpeed: 18, lateral: 2.6, deceleration: 2.9, throttle: .56, reaction: .65 },
    { id: 'nico', name: 'Nico Brandt', difficulty: 'Mittel', car: 'apex', color: '#ffc231',
      style: 'Schnell auf Geraden', topSpeed: 26, lateral: 4.7, deceleration: 4.7, throttle: .82, reaction: .25 },
    { id: 'tara', name: 'Tara Vega', difficulty: 'Schwer', car: 'apex', color: '#b572ff',
      style: 'Bremst spät', topSpeed: 35, lateral: 7.3, deceleration: 6, throttle: 1, reaction: .16 },
    { id: 'juri', name: 'Juri Falk', difficulty: 'Profi', car: 'formula', color: '#fb6028',
      style: 'Schnell am Kurvenausgang', topSpeed: 35.5, lateral: 7.65, deceleration: 6.05, throttle: .58, reaction: .23 },
  ];
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const step = 1 / 240;

  function racingLine(track, driver) {
    const path = track.path;
    const line = path.map(([x, y, z], i) => {
      const next = path[(i + 1) % path.length];
      const guided = track.stunts?.some(s => i >= s.startIndex && i < s.endIndex);
      const length = Math.hypot(next[0] - x, guided ? next[1] - y : 0, next[2] - z);
      return { x, y, z, length, dx: (next[0] - x) / length, dz: (next[2] - z) / length };
    });
    for (let i = 0; i < line.length; i++) {
      const a = line[(i + line.length - 1) % line.length], b = line[i], c = line[(i + 1) % line.length];
      if (track.stunts?.some(s => i >= s.startIndex && i <= s.endIndex)) {
        b.speed = driver.topSpeed;
        continue;
      }
      const curvature = Math.hypot(b.dx - a.dx, b.dz - a.dz) / ((a.length + b.length) * .5);
      const vertical = Math.abs((c.y - b.y) / b.length - (b.y - a.y) / a.length);
      const speed = Math.sqrt(driver.lateral / Math.max(curvature, .0001));
      // Leave space for landing and braking after short, steep editor ramps.
      const crest = vertical > .02 ? Math.sqrt(15 * (a.length + b.length) / vertical) : Infinity;
      b.speed = clamp(Math.min(speed, crest), 5, driver.topSpeed);
    }
    // A backwards pass propagates each corner's braking distance up the approach.
    for (let i = line.length - 2; i >= 0; i--) {
      const b = line[i], c = line[i + 1];
      b.speed = Math.min(b.speed, Math.sqrt(c.speed ** 2 + 2 * driver.deceleration * b.length));
    }
    // Take a real run-up. Even a cautious driver has to exceed their usual
    // cruising speed here. Only commit once aligned with the entry straight.
    for (const section of track.stunts || []) {
      const start = line[section.startIndex];
      let approach = 0;
      for (let i = section.startIndex; i >= 0 && approach < 155; i--) {
        const p = line[i];
        if (p.dx * start.dx + p.dz * start.dz < .97) break;
        approach += p.length;
        p.runUp = true;
        // 32 m/s gives the 19 m loop a margin above sqrt(5*g*r).
        p.speed = Math.max(p.speed, 32);
      }
    }
    return line;
  }

  function controls(steer, difference, throttleLimit) {
    return {
      steer, throttle: clamp(difference * .8, 0, throttleLimit),
      brake: clamp(-difference * .42, 0, .86),
    };
  }

  class Rival {
    constructor(track, driver, carData, collision) {
      this.driver = driver;
      this.line = racingLine(track, driver);
      this.checkpoints = track.checkpoints;
      this.collision = collision;
      this.car = new root.StuntsPhysics.Car(carData.spec, collision);
      this.car.modelId = driver.car;
      this.restart();
    }

    addModel(world, carData) {
      carData.livery = this.driver.color;
      this.model = world.carModel(carData, 0);
      world.scene.add(this.model);
    }

    restart() {
      const start = this.line[0];
      // Stagger the slots so that both cars are visible from the driver's seat.
      // The forward slot gives up launch time at the lights.
      const ahead = 6.4, side = 2.45;
      const x = start.x + start.dx * ahead - start.dz * side;
      const z = start.z + start.dz * ahead + start.dx * side;
      const road = this.collision.raycast([x, start.y + 5, z], [0, -1, 0], 10);
      this.safe = { pos: [x, (road?.p[1] ?? start.y) + .18, z], yaw: Math.atan2(-start.dx, -start.dz) };
      this.car.reset(this.safe.pos, this.safe.yaw);
      // Settle the suspension while parked, before the first countdown frame.
      for (let i = 0; i < 120; i++) this.car.step(step, { brake: 1, throttle: 0, steer: 0 });
      this.tick = 0;
      this.control = null;
      this.index = 0;
      this.lane = side;
      this.nextCheckpoint = 0;
      this.time = 0;
      this.finishTime = null;
      this.braking = true;
      this.lastGateAt = 0;
      this.recoveries = 0;
      this.recovery = null;
    }

    // Advance the active segment only as the vehicle reaches its end. At the
    // finish, wrap the steering target but not the scored lap distance.
    locate() {
      if (this.car.stuntFall || this.recovery) return this.line[this.index];
      if (this.car.stunt) {
        this.index = this.car.stunt.index;
        return this.line[this.index];
      }
      const [x, , z] = this.car.pos;
      while (this.index < this.line.length - 1) {
        const p = this.line[this.index];
        if ((x - p.x) * p.dx + (z - p.z) * p.dz < p.length) break;
        this.index++;
      }
      return this.line[this.index];
    }

    input(player) {
      if (this.finishTime !== null) return { steer: 0, throttle: 0, brake: .65 };
      if (this.car.stuntFall || this.car.tumble) return { steer: 0, throttle: 0, brake: 0 };
      if (this.recovery) return { steer: 0, throttle: 0, brake: .65 };
      const car = this.car, p = this.locate();
      const relative = V.sub(player.pos, car.pos);
      const gap = V.len(relative);
      const right = car.local([1, 0, 0]), ahead = V.dot(relative, car.local([0, 0, -1]));
      // Start passing early enough to clear even a stationary car. Height is
      // part of the gap so that the two decks of a crossing are independent.
      const nearby = gap < (ahead > 0 ? Math.max(13, car.speed * .82) : 13)
        && Math.abs(V.dot(relative, car.local([0, 1, 0]))) < 2.5;
      if (car.stunt) {
        const { section, distance, speed, offset, lateral } = car.stunt;
        const lane = nearby ? (offset + V.dot(relative, right) > 0 ? -2.4 : 2.4) : 0;
        const steer = clamp((lane - offset) * .14 - lateral * .08, -.28, .28);
        // Keep driving through the inversion. Begin braking only once upright
        // on the way out, using the next bend's planned approach speed.
        if (distance < section.length * .5 || car.local([0, 1, 0])[1] < .6) {
          return { steer, throttle: 1, brake: 0 };
        }
        const exit = this.line[section.endIndex].speed;
        const desired = Math.sqrt(exit ** 2 + 2 * this.driver.deceleration * Math.max(0, section.length - distance));
        return controls(steer, desired - speed, this.driver.throttle);
      }
      const distance = clamp((car.pos[0] - p.x) * p.dx + (car.pos[2] - p.z) * p.dz, 0, p.length);
      const lookAhead = 4 + Math.max(0, car.speed) * .36;
      let target = p, index = this.index, along = distance + lookAhead;
      while (along >= target.length) {
        along -= target.length;
        index = (index + 1) % this.line.length;
        target = this.line[index];
      }
      // Choose a passing side when close to the other car. Hold the lane until
      // clear instead of oscillating when the player crosses the centre line.
      let lane = 0;
      if (nearby) {
        const side = (player.pos[2] - p.z) * p.dx - (player.pos[0] - p.x) * p.dz;
        const direction = Math.abs(this.lane) > .3 ? Math.sign(this.lane) : side > 0 ? -1 : 1;
        lane = direction * 2.6;
      }
      this.lane += clamp(lane - this.lane, -.045, .045);
      const aim = [target.x + target.dx * along - target.dz * this.lane, target.y,
        target.z + target.dz * along + target.dx * this.lane];
      const delta = V.sub(aim, car.pos);
      const turn = Math.atan2(V.dot(delta, car.local([1, 0, 0])), V.dot(delta, car.local([0, 0, -1])));
      let desired = p.speed;
      if (nearby && ahead > 0 && ahead < 6 && Math.abs(V.dot(relative, right)) < 1.9 && player.vel) {
        desired = Math.min(desired, Math.max(3, V.dot(player.vel, car.local([0, 0, -1]))));
      }
      return controls(clamp(turn * 2.35, -1, 1), desired - car.speed, p.runUp ? 1 : this.driver.throttle);
    }

    finish() { this.finishTime = this.time; }

    advanceTo(time, player) {
      while (this.time + step <= time + 1e-8) this.advanceStep(step, player);
    }

    recover(player) {
      this.car.reset(this.safe.pos, this.safe.yaw);
      if (player.vel) root.StuntExContacts.clearSpawn(this.car, player);
      this.nextCheckpoint = this.safe.nextCheckpoint || 0;
      const gate = this.checkpoints[this.nextCheckpoint - 1];
      this.index = gate ? Math.max(0, this.line.findIndex(p => p.x === gate.x && p.z === gate.z)) : 0;
      this.lastGateAt = this.time;
      this.recoveries++;
      this.recovery = null;
      this.tick = 0;
    }

    settling(interrupted, player) {
      const tumble = this.car.tumble;
      if (!this.recovery && (interrupted || tumble)) {
        // Landing on four wheels cannot make up for an unpassed overhead gate.
        const missed = interrupted && this.checkpoints.slice(this.nextCheckpoint).some(g => g.section === interrupted.section);
        this.recovery = { since: this.time, settled: null, missed };
      }
      const recovery = this.recovery;
      if (!recovery) return false;
      if (!tumble && !recovery.missed) {
        this.recovery = null;
        this.tick = 0;
        return false;
      }
      // Give the rebound time to play out. Keep a short pause at rest and
      // allow a fresh impulse to wake the car. Bound the wait on a long slope.
      if (tumble && !tumble.resting) recovery.settled = null;
      else recovery.settled ??= this.time;
      const elapsed = this.time - recovery.since;
      const still = recovery.settled !== null && this.time - recovery.settled >= .7;
      if ((elapsed >= 2 && still) || elapsed >= 7) this.recover(player);
      return true;
    }

    advanceStep(dt, player) {
      // Both cars and contacts run at 240 Hz. Steering decisions remain at 60 Hz.
      this.time += dt;
      if (this.time < this.driver.reaction) return null;
      if (this.tick++ % 4 === 0) this.control = this.input(player);
      this.braking = this.control.brake > .08;
      const before = this.car.pos, fall = this.car.stuntFall, stunt = this.car.stunt;
      this.car.step(dt, this.control);
      const hit = player.vel ? root.StuntExContacts.resolve(player, this.car) : null;
      if (this.finishTime !== null || (this.car.stuntFall && !this.car.crashed)) return hit;
      // Leaving a rail and hitting a neighbouring surface can occur in one tick.
      if (this.settling(fall || (this.car.tumble && stunt), player)) return hit;
      const checkpoint = this.nextCheckpoint;
      // Share the same course validation, including guided checkpoint crossings.
      root.StuntsGame.Game.prototype.checkGate.call(this, before, this.car.pos);
      if (this.nextCheckpoint !== checkpoint || this.car.stunt) this.lastGateAt = this.time;
      if (!this.car.stunt && (this.car.crashed || this.time - this.lastGateAt > 12 || this.car.local([0, 1, 0])[1] < .15)) {
        this.recover(player);
      }
      return hit;
    }

    // Compare the validated gate first, then the remaining distance to that gate.
    playerAhead(game) {
      if (this.finishTime !== null) return false;
      if (game.nextCheckpoint !== this.nextCheckpoint) return game.nextCheckpoint > this.nextCheckpoint;
      const gate = this.checkpoints[this.nextCheckpoint];
      const toGate = pos => Math.hypot(pos[0] - gate.x, pos[1] - gate.y, pos[2] - gate.z);
      return toGate(game.car.pos) < toGate(this.car.pos);
    }

    distanceToFinish() {
      const p = this.locate();
      const along = (this.car.pos[0] - p.x) * p.dx + (this.car.pos[2] - p.z) * p.dz;
      let left = p.length - clamp(along, 0, p.length);
      for (let i = this.index + 1; i < this.line.length; i++) left += this.line[i].length;
      return left;
    }

    snapshot() {
      const car = this.car;
      return { pos: car.pos.slice(), q: car.q.slice(), spin: car.wheels[0].spin, steer: car.steer,
        braking: this.braking, recoveries: this.recoveries };
    }

    present(game, camera) {
      let pose = this.snapshot();
      if (game.mode === 'replay') {
        const { i, t } = game.replay;
        const first = game.rec[i], second = game.rec[i + 1] ?? first;
        const a = first.rival, b = second.rival;
        // A recovery is a cut. Never interpolate from an impact across the
        // entire track to the start of the next run-up.
        const k = a.recoveries !== b.recoveries ? Number(t >= second.t)
          : second.t === first.t ? 0 : clamp((t - first.t) / (second.t - first.t), 0, 1);
        pose = { pos: V.lerp(a.pos, b.pos, k), q: Q.slerp(a.q, b.q, k),
          spin: a.spin + (b.spin - a.spin) * k, steer: a.steer, braking: a.braking };
      }
      this.model.position.set(...pose.pos);
      this.model.quaternion.set(...pose.q);
      // The chase camera can pass through a car drafting behind the player.
      this.model.visible = game.view === 'cockpit' || this.model.position.distanceTo(camera.position) > 2.35;
      for (const wheel of this.model.wheels) {
        wheel.rotation.y = wheel.front ? -pose.steer : 0;
        if (wheel.spin) wheel.spin.rotation.x = -pose.spin;
      }
      this.model.setBraking?.(pose.braking);
    }
  }

  function getDriver(id) { return drivers.find(driver => driver.id === id) || drivers[1]; }
  root.StuntExRivals = { drivers, getDriver, Rival };
})(globalThis);
