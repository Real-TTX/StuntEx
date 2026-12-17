'use strict';

(function (root) {
  // Speeds are in m/s, lateral and braking limits in m/s². Every driver feeds
  // steering, throttle and brake into the same suspension and tyres as the player.
  const drivers = [
    { id: 'mila', number: 11, name: 'Mila Voss', difficulty: 'Leicht', car: 'sprint', color: '#23d6c6',
      style: 'Vorsichtig in Kurven', topSpeed: 18, lateral: 2.6, deceleration: 2.9, throttle: .56, reaction: .65 },
    { id: 'nico', number: 22, name: 'Nico Brandt', difficulty: 'Mittel', car: 'apex', color: '#ffc231',
      style: 'Schnell auf Geraden', topSpeed: 26, lateral: 4.7, deceleration: 4.7, throttle: .82, reaction: .25 },
    { id: 'tara', number: 33, name: 'Tara Vega', difficulty: 'Schwer', car: 'apex', color: '#b572ff',
      style: 'Bremst spät', topSpeed: 35, lateral: 7.3, deceleration: 6, throttle: 1, reaction: .16 },
    { id: 'juri', number: 44, name: 'Juri Falk', difficulty: 'Profi', car: 'formula', color: '#fb6028',
      style: 'Schnell am Kurvenausgang', topSpeed: 35.5, lateral: 7.65, deceleration: 6.05, throttle: .58, reaction: .23 },
  ];
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const step = 1 / 240;
  const controlInterval = 4;
  const lanes = [0, -3, 3];

  function racingLine(track, driver) {
    const path = track.path;
    let meters = 0;
    const line = path.map(([x, y, z], i) => {
      const next = path[(i + 1) % path.length];
      const guided = track.stunts?.some(s => i >= s.startIndex && i < s.endIndex);
      const length = Math.hypot(next[0] - x, guided ? next[1] - y : 0, next[2] - z);
      const p = { x, y, z, meters, length, dx: (next[0] - x) / length, dz: (next[2] - z) / length };
      meters += length;
      return p;
    });
    for (let i = 0; i < line.length; i++) {
      const a = line[(i + line.length - 1) % line.length], b = line[i], c = line[(i + 1) % line.length];
      if (track.stunts?.some(s => i >= s.startIndex && i <= s.endIndex)) {
        b.speed = driver.topSpeed;
        continue;
      }
      const curvature = Math.hypot(b.dx - a.dx, b.dz - a.dz) / ((a.length + b.length) * .5);
      if (curvature > .065) {
        // Mark the approach and exit. On a tight bend the inner passing
        // lane can have a smaller radius than the car's full-lock circle.
        const turn = Math.sign(a.dx * b.dz - a.dz * b.dx);
        for (let j = i; j >= 0 && b.meters - line[j].meters < 18; j--) line[j].bend ??= turn;
        for (let j = i + 1; j < line.length && line[j].meters - b.meters < 7; j++) line[j].bend = turn;
      }
      const vertical = Math.abs((c.y - b.y) / b.length - (b.y - a.y) / a.length);
      const speed = Math.sqrt(driver.lateral / Math.max(curvature, .0001));
      // Leave space for landing and braking after short, steep editor ramps.
      const crest = vertical > .02 ? Math.sqrt(15 * (a.length + b.length) / vertical) : Infinity;
      b.speed = clamp(Math.min(speed, crest), 5, driver.topSpeed);
    }
    // On a steep climb with a short landing zone, slow down before takeoff.
    // Tyre braking during the flight cannot help with the upcoming corner.
    for (let i = 0; i < line.length - 1; i++) {
      const p = line[i];
      if (line[i + 1].y - p.y <= .13 * p.length) continue;
      for (let j = i + 1; j < line.length && line[j].meters - p.meters < 40; j++) {
        if (line[j].bend && line[j].speed < 11) {
          // Allow only 2 m/s² average deceleration towards a 10 m/s approach.
          const room = line[j].meters - p.meters;
          p.speed = Math.min(p.speed, Math.sqrt(10 ** 2 + 2 * 2 * room));
          break;
        }
      }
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
    constructor(track, driver, carData, collision, index = 0, count = 1) {
      this.driver = driver;
      this.slot = index;
      this.count = count;
      // Juri's gentle launch was tuned for the high-downforce race cars.
      // Use all the available engine torque in a slower road car.
      this.throttle = driver.id === 'juri' && !carData.spec.loadTransfer ? 1 : driver.throttle;
      this.line = racingLine(track, driver);
      this.checkpoints = track.checkpoints;
      this.collision = collision;
      this.car = new root.StuntsPhysics.Car(carData.spec, collision);
      this.car.modelId = driver.car;
      this.restart();
    }

    addModel(world, carData) {
      carData.livery = this.driver.color;
      if (this.driver.number != null) carData.number = this.driver.number;
      this.model = world.carModel(carData, 0);
      world.scene.add(this.model);
    }

    restart() {
      const start = this.line[0];
      // Two rows fit on the shortest editor straight, including ramps.
      // Leave the middle lane clear for the player launching from the line.
      const ahead = 6.4 + 6.4 * Math.floor(this.slot / 2);
      const side = this.count === 1 ? 2.45 : this.slot % 2 ? -3 : 3;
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
      this.wantedLane = side;
      this.clearSince = 0;
      this.nextCheckpoint = 0;
      this.time = 0;
      this.finishTime = null;
      this.braking = true;
      this.lastProgressAt = 0;
      this.closestGateDistance = Infinity;
      this.stalledSince = this.backing = this.following = null;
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

    // Measure the other lane at its own bend. A parked car just past the
    // finish line must not appear to change sides as we round the last turn.
    project(pos) {
      let best = Infinity, side, meters;
      const n = this.line.length;
      const length = this.line[n - 1].meters + this.line[n - 1].length;
      for (let k = -6; k <= 18; k++) {
        const p = this.line[(this.index + k + n) % n];
        const x = pos[0] - p.x, z = pos[2] - p.z;
        const along = clamp(x * p.dx + z * p.dz, 0, p.length);
        const distance = (x - along * p.dx) ** 2 + (z - along * p.dz) ** 2;
        if (distance < best) {
          best = distance;
          side = z * p.dx - x * p.dz;
          meters = p.meters + along + Math.floor((this.index + k) / n) * length;
        }
      }
      return { side, meters };
    }

    // Keep an established lane when side by side. The trailing driver
    // chooses an open lane before drawing level, or follows if all are busy.
    traffic(cars, p) {
      const car = this.car;
      const right = car.local([1, 0, 0]), up = car.local([0, 1, 0]), forward = car.local([0, 0, -1]);
      const bend = !car.stunt && p.bend;
      const sight = Math.max(bend ? 22 : 14, 1.65 * car.speed);
      const progress = p.meters + (car.pos[0] - p.x) * p.dx + (car.pos[2] - p.z) * p.dz;
      const side = car.stunt?.offset ?? (car.pos[2] - p.z) * p.dx - (car.pos[0] - p.x) * p.dz;
      let speed = Infinity;
      let passLane = 0, nearest = 25;
      const nearby = [];
      for (const other of cars) {
        if (other === car) continue;
        const delta = V.sub(other.pos, car.pos);
        if (V.dot(delta, delta) > sight * sight || Math.abs(V.dot(delta, up)) > 2.5) continue;
        // The car ahead may already be facing back towards us in a hairpin.
        const road = car.stunt || other.stunt ? null : this.project(other.pos);
        const gap = bend && road ? road.meters - progress : V.dot(delta, forward);
        if (gap < -10) continue;
        const offset = other.stunt?.offset ?? road?.side ?? side + V.dot(delta, right);
        if (bend && gap >= -4 && gap < nearest && Math.abs(offset) < 2.45 && (!other.vel || V.len(other.vel) < 1.5)) {
          // Give a stopped car a wide berth on the outside unless it
          // already occupies that lane. Hold the line until the rear clears.
          nearest = gap;
          passLane = offset * bend < -1.3 ? bend * 2.8 : -4.25 * bend;
        }
        if (gap > Math.max(14, car.speed) && other.speed > car.speed * .6) continue;
        const pace = bend ? Math.max(0, other.speed ?? 0) : other.vel ? V.dot(other.vel, forward) : 0;
        nearby.push({ gap, offset, pace, other });
        if (gap > 0 && gap < 12 && Math.abs(offset - side) < 2.25) {
          speed = Math.min(speed, Math.max(2, pace + (gap - 6) * 1.4));
        }
      }
      if (nearby.length) this.clearSince = this.time;
      let target;
      if (bend) {
        const plan = this.corner(nearby, bend, side, passLane);
        target = plan.target;
        speed = Math.min(speed, plan.speed);
      } else {
        this.following = null;
        target = this.passingLane(nearby, side);
      }
      this.wantedLane = target;
      this.lane += clamp(target - this.lane, -.10, .10);
      return speed;
    }

    passingLane(nearby, side) {
      let best = Infinity, target = this.time - this.clearSince > .55 ? 0 : this.wantedLane;
      if (nearby.length) for (const lane of lanes) {
        let cost = Math.abs(lane - this.wantedLane) + Math.abs(lane - side);
        for (const { gap, offset } of nearby) {
          // Two side-by-side cars can both see a free centre lane. Yield it
          // to the car with its nose ahead instead of weaving towards it.
          if (lane === 0 && Math.abs(side) > 1 && side * offset < 0 && gap >= 0 && gap < 5) cost += 50;
          if (Math.abs(lane - offset) >= 2.45) continue;
          // A car following in our lane should choose its own passing side.
          if (gap < -4 && Math.abs(offset - side) < 2.2) continue;
          cost += 20 + 100 / (1 + Math.abs(gap));
        }
        if (cost < best) { best = cost; target = lane; }
      }
      return target;
    }

    corner(nearby, bend, side, passLane) {
      let speed = passLane ? 7 : Infinity;
      // Wait for a sustained speed difference before passing a slow
      // leader, so normal braking at the apex does not start a lane change.
      let leader;
      for (const o of nearby) {
        if (o.gap > -4 && o.gap < (leader?.gap ?? 11) && o.pace < 5 && Math.abs(o.offset) < 1.5) leader = o;
      }
      if (!leader || passLane) this.following = null;
      else if (leader.other !== this.following?.car) this.following = { car: leader.other, since: this.time };
      else if (this.time - this.following.since > 1.2 && !nearby.some(o => o.offset * bend < -1.6 && o.gap > -5)) {
        passLane = -4 * bend;
        speed = 8;
      }
      let target = passLane;
      if (passLane && nearby.some(o => o.pace < 1 && o.gap > -2 && o.gap < 14 && Math.abs(o.offset - target) < 2.45)) {
        target = -target;
      }
      // File in behind moving traffic and leave room for a car alongside.
      for (const { gap, offset, pace } of nearby) {
        if (!passLane && gap >= 0 && gap < 5 && Math.abs(side - offset) > 2.35) {
          target = side < offset ? -3 : 3;
        }
        if (gap > 0 && gap < 14 && ((!passLane && pace > 1.5) || Math.abs(offset - target) < 2.45)) {
          speed = Math.min(speed, Math.max(1.8, pace + (gap - 7) * 1.15));
        }
      }
      return { target, speed };
    }

    // Clear the timing line before pulling over. Keep the centre available
    // for the next finisher and queue behind cars already on this shoulder.
    pullOver(cars) {
      const start = this.line[0], car = this.car;
      const x = car.pos[0] - start.x, z = car.pos[2] - start.z;
      const ahead = x * start.dx + z * start.dz;
      if (this.time - this.finishTime > 4 || car.tumble) return { steer: 0, throttle: 0, brake: .65 };
      const forward = car.local([0, 0, -1]), right = car.local([1, 0, 0]);
      const move = clamp(this.shoulder - (z * start.dx - x * start.dz), -3, 3);
      const aim = [start.dx * 8 - start.dz * move, 0, start.dz * 8 + start.dx * move];
      const steer = clamp(V.dot(aim, right) * .28, -1, 1);
      let remaining = 36 - ahead;
      for (const other of cars) {
        if (other === car) continue;
        const delta = V.sub(other.pos, car.pos), gap = V.dot(delta, forward);
        if (gap > 0 && Math.abs(V.dot(delta, right)) < 2.4 && Math.abs(delta[1]) < 2.5) {
          remaining = Math.min(remaining, gap - 6);
        }
      }
      const desired = Math.min(13, Math.sqrt(11 * Math.max(0, remaining)));
      return controls(steer, desired - car.speed, this.throttle);
    }

    // A nose pinned against another car needs space for a second approach.
    // Back up on the tyres, checking the rear corridor on every steering tick.
    unstick(cars, steer) {
      const car = this.car;
      if (!this.backing) {
        if (this.control?.reverse && car.speed < -.3) return { steer: 0, throttle: 0, brake: 1, reverse: true };
        if (car.airTime || Math.abs(car.speed) > .7 || (!this.control?.throttle && this.stalledSince === null)) {
          this.stalledSince = null;
          return;
        }
        this.stalledSince ??= this.time;
        if (this.time - this.stalledSince < .9) return;
      }
      const forward = car.local([0, 0, -1]), right = car.local([1, 0, 0]);
      let pinned = false, occupied = false;
      for (const other of cars) {
        if (other === car) continue;
        const delta = V.sub(other.pos, car.pos), gap = V.dot(delta, forward);
        if (Math.abs(delta[1]) > 2.5) continue;
        if (gap > 0 && V.len(delta) < 5.5) pinned = true;
        const closing = other.vel ? Math.max(0, V.dot(other.vel, forward) - car.speed) : 0;
        if (gap < 0 && -gap < 6 + closing * .5 && Math.abs(V.dot(delta, right)) < 2.8) occupied = true;
      }
      if (!this.backing) {
        // A slow launch on an uphill grid needs extra torque.
        if (!pinned) return { steer, throttle: 1, brake: 0 };
        if (occupied) return { steer: 0, throttle: 0, brake: 1 };
      }
      this.backing ??= { pos: car.pos, until: this.time + 1.65, steer: -steer * .6 };
      if (occupied || this.time >= this.backing.until || V.len(V.sub(car.pos, this.backing.pos)) > 2.8) {
        this.stalledSince = this.backing = null;
        return { steer: 0, throttle: 0, brake: 1, reverse: true };
      }
      return { reverse: true, ...controls(this.backing.steer, 3 + car.speed, .65) };
    }

    input(cars) {
      if (this.finishTime !== null) return this.pullOver(cars);
      if (this.car.stuntFall || this.car.tumble) return { steer: 0, throttle: 0, brake: 0 };
      if (this.recovery) return { steer: 0, throttle: 0, brake: .65 };
      const car = this.car, p = this.locate();
      const trafficSpeed = this.traffic(cars, p);
      if (car.stunt) {
        const { section, distance, speed, offset, lateral } = car.stunt;
        const steer = clamp((this.lane - offset) * .14 - lateral * .08, -.28, .28);
        // Keep driving through the inversion. Begin braking only once upright
        // on the way out, using the next bend's planned approach speed.
        if (distance < section.length * .5 || car.local([0, 1, 0])[1] < .6) {
          return { steer, throttle: 1, brake: 0 };
        }
        const exit = this.line[section.endIndex].speed;
        const desired = Math.sqrt(exit ** 2 + 2 * this.driver.deceleration * Math.max(0, section.length - distance));
        return controls(steer, desired - speed, this.throttle);
      }
      const distance = clamp((car.pos[0] - p.x) * p.dx + (car.pos[2] - p.z) * p.dz, 0, p.length);
      const lookAhead = 4 + Math.max(0, car.speed) * .36;
      let target = p, index = this.index, along = distance + lookAhead;
      while (along >= target.length) {
        along -= target.length;
        index = (index + 1) % this.line.length;
        target = this.line[index];
      }
      const aim = [target.x + target.dx * along - target.dz * this.lane, target.y,
        target.z + target.dz * along + target.dx * this.lane];
      const delta = V.sub(aim, car.pos);
      const turn = Math.atan2(V.dot(delta, car.local([1, 0, 0])), V.dot(delta, car.local([0, 0, -1])));
      const desired = Math.min(p.speed, trafficSpeed);
      const steer = clamp(turn * 2.35, -1, 1);
      return this.unstick(cars, steer) ?? controls(steer, desired - car.speed, p.runUp ? 1 : this.throttle);
    }

    finish() {
      this.finishTime = this.time;
      const start = this.line[0];
      const side = (this.car.pos[2] - start.z) * start.dx - (this.car.pos[0] - start.x) * start.dz;
      this.shoulder = side < 0 ? -4.8 : 4.8;
    }

    advanceTo(time, player) {
      while (this.time + step <= time + 1e-8) this.advanceStep(step, player);
    }

    recover(cars) {
      this.car.reset(this.safe.pos, this.safe.yaw);
      clearSpawn(this.car, cars);
      this.nextCheckpoint = this.safe.nextCheckpoint || 0;
      const gate = this.checkpoints[this.nextCheckpoint - 1];
      this.index = gate ? Math.max(0, this.line.findIndex(p => p.x === gate.x && p.z === gate.z)) : 0;
      this.lastProgressAt = this.time;
      this.closestGateDistance = Infinity;
      this.stalledSince = this.backing = this.following = null;
      this.recoveries++;
      this.recovery = null;
      this.lane = this.wantedLane = 0;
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
      return advanceField([this], dt, player);
    }

    plan(dt, cars) {
      this.time += dt;
      if (this.time < this.driver.reaction) return;
      if (this.tick++ % controlInterval === 0) this.control = this.input(cars);
      this.braking = this.control.brake > .08;
    }

    drive(dt) {
      this.before = this.car.pos;
      this.fall = this.car.stuntFall;
      this.stunt = this.car.stunt;
      if (!this.control && V.dot(this.car.vel, this.car.vel) < .01) return;
      this.car.step(dt, this.control ?? { steer: 0, brake: 1, throttle: 0 });
    }

    score(cars) {
      if (this.finishTime !== null || (this.car.stuntFall && !this.car.crashed)) return;
      // Leaving a rail and hitting a neighbouring surface can occur in one tick.
      if (this.settling(this.fall || (this.car.tumble && this.stunt), cars)) return;
      const checkpoint = this.nextCheckpoint;
      // Share the same course validation, including guided checkpoint crossings.
      root.StuntsGame.Game.prototype.checkGate.call(this, this.before, this.car.pos);
      if (this.nextCheckpoint !== checkpoint || this.car.stunt) {
        this.lastProgressAt = this.time;
        this.closestGateDistance = Infinity;
      } else if (this.tick % controlInterval === 1) {
        // Renew the timeout only on a new best approach to this gate.
        // Queuing counts as progress, rocking back and forth does not.
        const gate = this.checkpoints[checkpoint];
        const distance = Math.hypot(this.car.pos[0] - gate.x, this.car.pos[2] - gate.z);
        if (distance + 2 < this.closestGateDistance) {
          this.closestGateDistance = distance;
          this.lastProgressAt = this.time;
        }
      }
      if (!this.car.stunt && (this.car.crashed || this.time - this.lastProgressAt > 12 || this.car.local([0, 1, 0])[1] < .15)) {
        this.recover(cars);
      }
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
        braking: this.braking, recoveries: this.recoveries,
        nextCheckpoint: this.nextCheckpoint, finishTime: this.finishTime,
        stunt: car.stunt && { section: car.stunt.section, distance: car.stunt.distance } };
    }

    present(game, camera, index = this.slot) {
      let pose = this.snapshot();
      if (game.mode === 'replay') {
        const { i, t } = game.replay;
        const first = game.rec[i], second = game.rec[i + 1] ?? first;
        const a = first.rivals?.[index] ?? first.rival;
        const b = second.rivals?.[index] ?? second.rival ?? a;
        // A recovery is a cut. Never interpolate from an impact across the
        // entire track to the start of the next run-up.
        const k = a.recoveries !== b.recoveries ? Number(t >= second.t)
          : second.t === first.t ? 0 : clamp((t - first.t) / (second.t - first.t), 0, 1);
        const state = k === 1 || (b.finishTime != null && t >= b.finishTime) ? b : a;
        pose = { ...state, pos: V.lerp(a.pos, b.pos, k), q: Q.slerp(a.q, b.q, k),
          spin: a.spin + (b.spin - a.spin) * k };
        if (a.stunt && a.stunt.section === b.stunt?.section) {
          pose.stunt = { section: a.stunt.section, distance: a.stunt.distance + (b.stunt.distance - a.stunt.distance) * k };
        }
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
      return pose;
    }
  }

  function clearSpawn(car, others) {
    root.StuntExContacts.clearSpawn(car, others);
  }

  // All drivers decide from the same positions before moving. Handle each
  // pair once per physics tick and validate crossings after collision impulses.
  function advanceField(rivals, dt, playerCar) {
    const cars = [playerCar, ...rivals.map(rival => rival.car)];
    for (const rival of rivals) rival.plan(dt, cars);
    for (const rival of rivals) rival.drive(dt);
    let strongest = null;
    for (let i = playerCar.vel ? 0 : 1; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const hit = root.StuntExContacts.resolve(cars[i], cars[j]);
        if (!i && hit && (!strongest || hit.speed > strongest.speed)) strongest = hit;
      }
    }
    for (const rival of rivals) rival.score(cars);
    return strongest;
  }

  function getDriver(id) { return drivers.find(driver => driver.id === id) || drivers[1]; }
  root.StuntExRivals = { drivers, getDriver, Rival, advanceField, clearSpawn };
})(globalThis);
