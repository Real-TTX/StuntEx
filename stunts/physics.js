// Car physics for the alpha: a raycast-suspension rigid body driving on the original track polygons.
// Engine, gearbox, grip and drag come from the car's original simd record (CAR*.RES).
// Units: metres, seconds; Three.js axes (y up, car faces -z). 1 Stunts shape unit = SCALE metres.
'use strict';
(function (root) {
  const { V, Q } = root;
  const SCALE = 0.04;
  const G = 9.81;
  // simd surfaceGrip index per surface: 1 paved, 2 dirt, 3 ice, 4 grass
  const SURF_ROAD = 0, SURF_DIRT = 1, SURF_ICE = 2, SURF_GRASS = 3;

  // Collision world: triangles in a uniform XZ grid, two-sided raycasts, plus the ground plane.
  class CollisionWorld {
    constructor(cell = 6) { this.cell = cell; this.tris = []; this.grid = new Map(); this.groundSurf = SURF_GRASS; }
    add(a, b, c, surf, guide) {
      const e1 = V.sub(b, a), e2 = V.sub(c, a), n = V.cross(e1, e2), l = V.len(n);
      if (l < 1e-6) return;
      const i = this.tris.length;
      this.tris.push({ a, e1, e2, n: V.scale(n, 1 / l), surf, guide,
        minY: Math.min(a[1], b[1], c[1]), maxY: Math.max(a[1], b[1], c[1]) });
      const xs = [a[0], b[0], c[0]], zs = [a[2], b[2], c[2]], s = this.cell;
      const x0 = Math.floor(Math.min(...xs) / s), x1 = Math.floor(Math.max(...xs) / s);
      const z0 = Math.floor(Math.min(...zs) / s), z1 = Math.floor(Math.max(...zs) / s);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = x * 73856093 ^ z * 19349663; let L = this.grid.get(k); if (!L) this.grid.set(k, L = []); L.push(i);
      }
    }
    raycast(o, d, maxT) {
      let best = null;
      if (d[1] < -1e-6 && o[1] >= 0) { const t = -o[1] / d[1]; if (t <= maxT) best = { t, n: [0, 1, 0], surf: this.groundSurf }; }
      if (d[1] > 1e-6 && o[1] < 0) { const t = -o[1] / d[1]; if (t <= maxT) best = { t, n: [0, -1, 0], surf: this.groundSurf }; }
      const e = V.madd(o, d, maxT), s = this.cell;
      const minY = Math.min(o[1], e[1]) - 1e-6, maxY = Math.max(o[1], e[1]) + 1e-6;
      const x0 = Math.floor(Math.min(o[0], e[0]) / s), x1 = Math.floor(Math.max(o[0], e[0]) / s);
      const z0 = Math.floor(Math.min(o[2], e[2]) / s), z1 = Math.floor(Math.max(o[2], e[2]) / s);
      const seen = this._seen || (this._seen = new Set()); seen.clear();
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const L = this.grid.get(x * 73856093 ^ z * 19349663); if (!L) continue;
        for (const i of L) {
          const tr = this.tris[i];
          if (tr.minY > maxY || tr.maxY < minY || seen.has(i)) continue;
          seen.add(i);
          const p = V.cross(d, tr.e2), det = V.dot(tr.e1, p);
          if (Math.abs(det) < 1e-9) continue;
          const inv = 1 / det, sv = V.sub(o, tr.a), u = V.dot(sv, p) * inv;
          if (u < 0 || u > 1) continue;
          const q = V.cross(sv, tr.e1), v = V.dot(d, q) * inv;
          if (v < 0 || u + v > 1) continue;
          const t = V.dot(tr.e2, q) * inv;
          // track polygons win ties with the ground plane they sit on
          if (t >= 0 && t <= maxT && (!best || t < best.t - 1e-6 || (best.surf === this.groundSurf && !best.tri && t <= best.t + 0.02))) best = { t, n: V.dot(tr.n, d) > 0 ? V.scale(tr.n, -1) : tr.n, surf: tr.surf, tri: true, guide: tr.guide, idx: i };
        }
      }
      if (best) best.p = V.madd(o, d, best.t);
      return best;
    }
  }

  // Support points in model space (metres). Wheel contact, sill, bumper and
  // roof heights differ markedly between the hatchback, coupé and open car.
  function bodyPoints(car) {
    const compact = car.spec.numGears === 4;
    const points = [];
    function pair(x, y, z, tyre = false) {
      for (const sign of [-1, 1]) points.push({ local: [x * sign, y - car.cog[1], z], tyre });
    }
    for (const wheel of car.wheels) {
      const [x, , z] = wheel.mount;
      if (x > 0) pair(x, -.045, z, true);
    }
    if (car.spec.body) {
      const [front, rear, half, roof] = car.spec.body;
      for (const end of [front, rear]) {
        pair(half * .84, .13, end);
        pair(half * .81, roof * .54, end);
        pair(half, .18, end * .62);
        pair(half, roof * .56, end * .62);
      }
      pair(half * .61, roof, front * .15);
      pair(half * .6, roof, rear * (roof > 1.4 ? .68 : .34));
      if (roof < 1.1) pair(half * .88, roof * .92, rear * .96);
    } else if (car.spec.sequential) {
      pair(.98, .07, -2.57);
      pair(.97, .27, -2.49);
      pair(.66, .22, 2.1);
      pair(.66, 1, 2.18);
      pair(.24, 1.08, .65);
      pair(.17, 1, .07);
      for (const axle of [-1.6, 1.44]) {
        pair(1, .19, axle);
        pair(.95, .59, axle);
      }
    } else {
      const front = compact ? -1.68 : -2.16, rear = compact ? 1.61 : 2.1;
      const roof = compact ? 1.37 : 1.17;
      for (const end of [front, rear]) {
        pair(.84, .14, end);
        pair(.84, compact ? .77 : .64, end);
        pair(.97, .16, end * .64);
        pair(.97, compact ? .78 : .65, end * .64);
      }
      pair(.62, roof, compact ? -.36 : -.26);
      pair(.62, roof, compact ? 1.26 : .62);
      if (!compact) pair(.71, .8, 1.97);
    }
    return points;
  }

  // Solve impulses per unit mass in world coordinates. Off-centre hits
  // transfer linear momentum into spin through the actual lever arm.
  function solveBody(car, contacts) {
    const inverse = Q.conj(car.q);
    const angularResponse = (r, direction) => {
      const t = Q.rotate(inverse, V.cross(r, direction));
      return car.local(t.map((v, i) => v * car.invI[i] * car.mass));
    };
    const velocity = r => V.add(car.vel, V.cross(car.w, r));
    const effectiveMass = (r, dir, dw) => 1 / (1 + V.dot(dir, V.cross(dw, r)));
    let impact = 0;
    for (const c of contacts) {
      const vn = V.dot(velocity(c.r), c.n);
      impact = Math.max(impact, -vn);
      c.rotation = angularResponse(c.r, c.n);
      c.mass = effectiveMass(c.r, c.n, c.rotation);
      // Restitution fades out for gentle contacts so a stationary roof
      // does not endlessly bounce under its own weight.
      c.target = Math.max(0, -vn - 1.25) * (c.tyre ? .45 : .36);
      c.normal = 0;
      c.tangent = [0, 0, 0];
    }
    // Iterate over the manifold together: two simultaneous roof/axle
    // contacts should support the body without applying restitution twice.
    for (let pass = 0; pass < 6; pass++) {
      for (const c of contacts) {
        const { n, r } = c;
        const old = c.normal;
        c.normal = Math.max(0, old + (c.target - V.dot(velocity(r), n)) * c.mass);
        car.vel = V.madd(car.vel, n, c.normal - old);
        car.w = V.madd(car.w, c.rotation, c.normal - old);
        const v = velocity(r);
        const slip = V.madd(v, n, -V.dot(v, n));
        const speed = V.len(slip);
        if (speed < 1e-7 && c.normal >= old) continue;
        const dir = V.norm(slip);
        const scale = effectiveMass(r, dir, angularResponse(r, dir));
        let next = V.madd(c.tangent, slip, -scale);
        const limit = c.normal * (c.tyre ? .8 : .53);
        const magnitude = V.len(next);
        if (magnitude > limit) next = V.scale(next, limit / magnitude);
        const change = V.sub(next, c.tangent);
        car.vel = V.add(car.vel, change);
        car.w = V.add(car.w, angularResponse(r, change));
        c.tangent = next;
      }
    }
    // Correct only the residual overlap, separately from momentum.
    let push = [0, 0, 0];
    for (const c of contacts) {
      push = V.madd(push, c.n, Math.max(0, c.depth - V.dot(c.n, push)));
    }
    car.pos = V.add(car.pos, push);
    return impact;
  }

  class Car {
    constructor(spec, world) {
      this.spec = spec; this.world = world;
      this.mass = 1450 * (spec.mass / 33);
      const [front, rear, half, Hh] = spec.body ?? [-2.15, 2.15, .95, 1.1];
      const L = rear - front, Wd = half * 2, m = this.mass;
      this.invI = [12 / (m * (Hh * Hh + L * L)), 12 / (m * (Wd * Wd + L * L)), 12 / (m * (Wd * Wd + Hh * Hh))];
      // wheel hubs from the simd (physical units / 64 = shape units), z mirrored into Three.js
      this.wheels = spec.wheels.map((w, i) => ({
        mount: [w[0] / 64 * SCALE, 0.42, -w[2] / 64 * SCALE], front: w[2] > 0, rear: w[2] < 0,
        comp: 0, prevComp: 0, spin: 0, steer: 0, contact: null, slip: 0, load: 0,
      }));
      const axles = this.wheels.map(w => w.mount[2]);
      this.wheelbase = Math.max(...axles) - Math.min(...axles);
      this.radius = spec.radius ?? .22;
      this.rest = spec.radius ? .52 - this.radius : .3; // preserve unloaded contact height
      this.k = spec.springRate ?? 52000; this.c = spec.damping ?? 4800;
      this.cog = [0, spec.cogHeight ?? .38, 0];
      this.gearRatios = spec.gearRatio.slice(1, 1 + spec.numGears).map(g => g / 10000);
      this.finalDrive = spec.finalDrive ?? 2.9;
      this.torqueScale = 7.8;                 // simd torque table to newton-metres
      this.mu = 0.55 + spec.grip / 256 * 0.6;
      this.drag = 0.016 * spec.aeroResistance;
      this.brakeForce = 16000 * (spec.braking / 256);
      this.reset([0, 1, 0], 0);
    }
    reset(pos, yaw) {
      this.stunt = null;
      this.stuntFall = this.tumble = null;
      this.bodyImpact = 0;
      this.pos = pos.slice(); this.vel = [0, 0, 0]; this.w = [0, 0, 0];
      this.q = Q.axisAngle([0, 1, 0], yaw);
      this.gear = 1; this.rpm = this.spec.idleRpm; this.shiftTimer = 0; this.steer = 0;
      this.crashed = false; this.airTime = 0; this.speed = 0; this.surface = SURF_ROAD;
      this.tyreGrip = this.mu * (this.spec.surfaceGrip[1] || 128) / 256;
      for (const w of this.wheels) {
        w.comp = w.prevComp = w.spin = w.spinRate = w.load = w.slip = 0;
        w.contact = null;
      }
    }
    shift(direction) {
      if (!this.manual || (direction !== 1 && direction !== -1)) return;
      const next = Math.max(-1, Math.min(this.gearRatios.length, this.gear + direction));
      if (next === this.gear || (next === -1 && this.speed > 1.5) || (next === 1 && this.speed < -1.5)) return;
      if (this.spec.sequential && direction < 0 && next > 0) {
        const wheelRpm = Math.abs(this.speed) / this.radius * 60 / (2 * Math.PI);
        if (wheelRpm * this.gearRatios[next - 1] * this.finalDrive > this.spec.maxRpm) return;
      }
      this.gear = next;
      this.shiftTimer = this.spec.shiftTime ?? .15;
    }
    torqueAt(rpm) {
      const t = this.spec.torque, f = rpm / 128, i = Math.floor(f);
      if (i < 0) return t[0]; if (i >= t.length - 1) return 0;
      return t[i] + (t[i + 1] - t[i]) * (f - i);
    }
    local(v) { return Q.rotate(this.q, v); }
    get steerLimit() {
      // The bicycle model gives tan(steer) = wheelbase * lateral acceleration / speed².
      // Leave grip for the driven wheels under throttle and for countersteering.
      const speed2 = this.speed * this.speed;
      const normal = G + (this.spec.downforce ?? .6) * speed2 / this.mass;
      // The F6 unloads its inner tyres in a turn and needs a larger margin.
      const usable = this.spec.loadTransfer ? .85 : .95;
      const limit = Math.atan2(usable * this.wheelbase * this.tyreGrip * normal, speed2);
      return Math.min(.62 / (1 + Math.abs(this.speed) / 32), limit);
    }
    step(dt, inp) {
      this.bodyImpact = 0;
      const up = this.local([0, 1, 0]), fwd = this.local([0, 0, -1]), right = this.local([1, 0, 0]);
      if (!this.stunt && !this.stuntFall && up[1] < .15) this.beginTumble();
      if (this.tumble) {
        this.rpm += (this.spec.idleRpm - this.rpm) * (1 - Math.exp(-4 * dt));
        return this.freeBody(dt);
      }
      const vLong = V.dot(this.vel, fwd);
      this.speed = vLong;
      // Build lock progressively on a held key or touch. Unwind faster on
      // release, and cross zero promptly if the driver asks for the other side.
      const target = inp.steer * this.steerLimit;
      const turnIn = .084 + .072 * Math.max(0, 1 - Math.abs(vLong) / 20);
      const reversing = this.steer * target < 0;
      const response = reversing ? .016 : Math.abs(target) < Math.abs(this.steer) ? .024 : turnIn;
      this.steer += (target - this.steer) * (1 - Math.exp(-dt / response));
      if (!target && Math.abs(this.steer) < .0001) this.steer = 0;

      // automatic gearbox using the car's own shift points
      const rears = this.wheels.filter(w => w.rear && w.load > 0);
      const rearSpin = rears.length ? rears.reduce((s, w) => s + (w.spinRate || 0), 0) / rears.length :
        this.stuntFall ? this.wheels.find(w => w.rear).spinRate : vLong / this.radius;
      if (!this.manual) {
        if (inp.reverse) this.gear = -1;
        else if (this.gear === -1) this.gear = 1;
      }
      const ratio = this.gear === -1 ? this.gearRatios[0] * 1.1 : (this.gearRatios[this.gear - 1] || 0);
      const wheelRpm = Math.abs(rearSpin) * 60 / (2 * Math.PI);
      if (this.gear === 0) {
        const targetRpm = this.spec.idleRpm + inp.throttle * (this.spec.maxRpm - this.spec.idleRpm);
        this.rpm += (targetRpm - this.rpm) * (1 - Math.exp(-4 * dt));
      } else this.rpm = Math.max(this.spec.idleRpm, wheelRpm * ratio * this.finalDrive);
      if (this.shiftTimer > 0) this.shiftTimer -= dt;
      else if (!this.manual && this.gear > 0) {
        if (this.rpm > this.spec.upshiftRpm && this.gear < this.gearRatios.length) { this.gear++; this.shiftTimer = this.spec.shiftTime ?? .18; }
        else if (this.rpm < this.spec.downshiftRpm * 0.62 && this.gear > 1) { this.gear--; this.shiftTimer = this.spec.shiftTime ?? .12; }
      }
      const limiter = this.rpm >= this.spec.maxRpm ? 0 : 1;
      const engineT = this.torqueAt(Math.min(this.rpm, this.spec.maxRpm)) * this.torqueScale * limiter;
      const throttle = this.shiftTimer > 0 ? 0 : inp.throttle;
      const driveF = engineT * ratio * this.finalDrive / this.radius * 0.85 * throttle * (this.gear === -1 ? -1 : 1);
      if (this.stuntFall) return this.freeBody(dt);
      if (this.world.stunts?.length) {
        this.stunt ??= root.StuntExStunts.enter(this, this.world.stunts);
        if (this.stunt) {
          root.StuntExStunts.step(this, dt, inp, driveF);
          if (this.stuntFall) this.freeBody(dt);
          return;
        }
      }

      let F = [0, -G * this.mass, 0], Tq = [0, 0, 0], grounded = 0;
      let totalLoad = 0, totalGrip = 0;
      const comW = V.add(this.pos, this.local(this.cog));
      const pivot = this.spec.loadTransfer ? comW : this.pos;
      const applyAt = (f, p) => { F = V.add(F, f); Tq = V.add(Tq, V.cross(V.sub(p, pivot), f)); };
      const mus = this.spec.surfaceGrip;

      for (const w of this.wheels) {
        const mount = V.add(this.pos, this.local(w.mount));
        const o = V.madd(mount, up, 0.6), dir = V.scale(up, -1), maxT = 0.6 + this.rest + this.radius;
        const hit = this.world.raycast(o, dir, maxT);
        w.prevComp = w.comp;
        if (!hit) { w.load = 0; w.comp = 0; w.spinRate = (w.spinRate || 0) * 0.995; continue; }
        grounded++;
        w.comp = maxT - hit.t;
        const rate = w.prevComp > 0 ? Math.max(-4, Math.min(4, (w.comp - w.prevComp) / dt)) : 0;
        // landing much faster than the springs can take is a crash, as in the original
        if (w.prevComp === 0 && this.airTime > 0.25 && -V.dot(this.vel, hit.n) > 13) { this.crash('landing'); return; }
        const COMP_MAX = 0.24;
        let fz = Math.max(0, Math.min(this.k * Math.min(w.comp, COMP_MAX) + this.c * rate, 70000));
        if (w.comp > COMP_MAX) this.bottomOut(hit, w.comp - COMP_MAX, comW);
        w.load = fz;
        const n = hit.n;
        // wheel heading: front wheels steer about the car's up axis
        let wf = w.front ? V.add(V.scale(fwd, Math.cos(this.steer)), V.scale(right, Math.sin(this.steer))) : fwd;
        wf = V.norm(V.madd(wf, n, -V.dot(wf, n)));
        const wl = V.cross(wf, n);
        const cp = hit.p;
        const vc = V.add(this.vel, V.cross(this.w, V.sub(cp, comW)));
        const vl = V.dot(vc, wf), vs = V.dot(vc, wl);
        const surfIdx = Math.min(4, hit.surf + 1);
        const mu = this.mu * (mus[surfIdx] || 128) / 256;
        let fLong = 0;
        if (w.rear) fLong += driveF / 2;
        if (inp.brake > 0) fLong -= Math.sign(vl) * Math.min(this.brakeForce * inp.brake * (w.front ? 0.3 : 0.2), Math.abs(vl) * this.mass * 2);
        if (inp.handbrake && w.rear) fLong -= Math.sign(vl) * Math.min(6000, Math.abs(vl) * this.mass);
        fLong -= vl * (hit.surf === SURF_GRASS ? 45 : 6);
        let fLat = -vs * 11000;
        if (inp.handbrake && w.rear) fLat *= 0.35;
        const lim = mu * fz;
        totalLoad += fz;
        totalGrip += lim;
        // Meter the F6's rear torque against remaining grip at each tyre,
        // leaving lateral force available when accelerating out of a bend.
        if (this.spec.tractionControl && w.rear && throttle > 0 && !inp.brake && !inp.handbrake) {
          const reserve = Math.min(fLat * fLat, .94 * lim * lim);
          const available = Math.sqrt(lim * lim - reserve);
          fLong = Math.max(-available, Math.min(available, fLong));
        }
        const tot = Math.hypot(fLong, fLat);
        w.slip = tot > lim ? Math.min(1, (tot - lim) / (lim + 1)) + 0.2 : Math.abs(vs) > 3 ? 0.2 : 0;
        if (tot > lim && tot > 0) { fLong *= lim / tot; fLat *= lim / tot; }
        // The F6 transmits grip at the contact patch to load the outside
        // wheels in turns and front axle under braking. Road cars keep their
        // original assisted roll behaviour.
        applyAt(V.scale(n, fz), cp);
        const tyrePoint = this.spec.loadTransfer ? cp : V.madd(cp, n, V.dot(V.sub(comW, cp), n));
        applyAt(V.add(V.scale(wf, fLong), V.scale(wl, fLat)), tyrePoint);
        w.spinRate = vl / this.radius + (w.rear && throttle && tot > lim && !this.spec.tractionControl ? 25 * throttle : 0);
        this.surface = hit.surf;
        // loops hold the car on their centre line (the original treats loops as their own physical model)
        if (hit.guide) {
          const g = hit.guide, e = V.dot(V.sub(cp, g.point), g.axis), ve = V.dot(this.vel, g.axis);
          applyAt(V.scale(g.axis, -(e * 2600 + ve * 900)), comW);
        }
      }
      // A single tyre crossing the verge must not switch the whole steering
      // response to grass. In the air keep the last grounded value.
      if (totalLoad > 0) this.tyreGrip = totalGrip / totalLoad;
      for (const w of this.wheels) w.spin += (w.spinRate || 0) * dt;

      // aero drag and a little downforce
      const sp = V.len(this.vel);
      F = V.madd(F, this.vel, -this.drag * sp);
      F = V.madd(F, up, -(this.spec.downforce ?? .6) * sp * sp * (grounded ? 1 : 0));
      this.airTime = grounded ? 0 : this.airTime + dt;

      // integrate (semi-implicit Euler)
      this.vel = V.madd(this.vel, F, dt / this.mass);
      const tl = Q.rotate(Q.conj(this.q), Tq);
      const dwl = [tl[0] * this.invI[0], tl[1] * this.invI[1], tl[2] * this.invI[2]];
      this.w = V.madd(this.w, this.local(dwl), dt);
      this.w = V.scale(this.w, grounded ? 0.999 : 0.9995);
      // On a jump, airflow over the wings resists pitch rate. This damps
      // rotation without forcing an angle or changing the flight path.
      if (!grounded && this.spec.downforce > 1) {
        const factor = Math.expm1(-.012 * this.spec.downforce * sp * dt);
        this.w = V.madd(this.w, right, factor * V.dot(this.w, right));
      }
      this.pos = V.madd(this.pos, this.vel, dt);
      this.q = Q.integrate(this.q, this.w, dt);

      this.bodyCollide(dt, up, fwd, right);
    }
    beginTumble() {
      if (this.tumble) return;
      this.stuntFall = this.stunt = null;
      this.tumble = { time: 0, impacts: 0, quiet: 0, resting: false, lastHit: -Infinity };
      for (const w of this.wheels) {
        w.load = w.comp = w.prevComp = w.slip = 0;
        w.contact = null;
      }
    }
    // The same rigid body moves through the fall, first impact, successive
    // rebounds and settling. Its origin is below the centre of mass.
    freeBody(dt) {
      if (this.tumble?.resting) {
        if (V.len(this.vel) + V.len(this.w) < .001) return;
        this.tumble.resting = false;
        this.tumble.quiet = 0;
      }
      // A sub-step must not carry the centre through a deck before the
      // support points can register contact, even at top speed.
      if ((V.len(this.vel) + 2.7 * V.len(this.w)) * dt > .24 && dt > .0005) {
        this.freeBody(dt * .5);
        if (this.tumble || this.stuntFall) this.freeBody(dt * .5);
        return;
      }
      if (this.stuntFall) this.stuntFall.time += dt;
      if (this.tumble) this.tumble.time += dt;
      this.airTime += dt;
      const centre = V.add(this.pos, this.local(this.cog));
      this.vel = V.madd(this.vel, this.vel, -dt * this.drag * V.len(this.vel) / this.mass);
      this.vel[1] -= G * dt;
      this.q = Q.integrate(this.q, this.w, dt);
      const next = V.madd(centre, this.vel, dt);
      this.pos = V.sub(next, this.local(this.cog));
      this.speed = V.dot(this.vel, this.local([0, 0, -1]));
      for (const w of this.wheels) {
        w.spin += w.spinRate * dt;
        if (this.tumble) w.spinRate *= Math.exp(-1.6 * dt);
      }
      const contacts = [];
      this.hull ??= bodyPoints(this);
      for (const p of this.hull) {
        const r = this.local(p.local);
        const length = V.len(r);
        const hit = this.world.raycast(next, V.scale(r, 1 / length), length + .002);
        if (!hit) continue;
        const depth = V.dot(V.sub(hit.p, V.add(next, r)), hit.n);
        if (this.stuntFall) {
          // On release the tips of the wheels can still graze the curved
          // deck. An unloading tyre is not a second, incoming impact.
          const incoming = -V.dot(V.add(this.vel, V.cross(this.w, r)), hit.n);
          if (depth < 0 || (depth < .05 && incoming < (p.tyre ? 2 : .8))) continue;
        }
        contacts.push({ r, n: hit.n, depth, tyre: p.tyre });
      }
      if (!contacts.length) {
        if (this.tumble) this.tumble.quiet = 0;
        return;
      }
      this.beginTumble();
      const state = this.tumble;
      const impact = solveBody(this, contacts);
      if (impact > 1.6 && state.time - state.lastHit > .07) {
        state.impacts++;
        state.lastHit = state.time;
        this.bodyImpact = impact;
      }
      this.airTime = 0;
      const up = this.local([0, 1, 0]);
      const supported = contacts.some(c => c.tyre && c.normal > 0 &&
        V.dot(c.n, up) > .96 && Math.abs(V.dot(this.vel, c.n)) < 1.5);
      // Once the tyres are under the car again, let the suspension,
      // drivetrain and steering take over at the current pose and speed.
      if (supported && up[1] > .6 && V.len(V.cross(this.w, up)) < 1.4 && state.time > .12) {
        this.tumble = null;
        this.speed = V.dot(this.vel, this.local([0, 0, -1]));
        for (const wheel of this.wheels) wheel.spinRate = this.speed / this.radius;
        return;
      }
      state.quiet = V.len(this.vel) < .13 && V.len(this.w) < .18 ? state.quiet + dt : 0;
      if (state.quiet > .3) {
        state.resting = true;
        this.vel = [0, 0, 0];
        this.w = [0, 0, 0];
        this.speed = 0;
        for (const w of this.wheels) w.spinRate = 0;
      }
    }
    // Suspension fully compressed: treat the wheel as a rigid contact. Remove the velocity into the
    // surface at the contact point with an impulse and push the body back out. Stable at loop speeds.
    bottomOut(hit, depth, comW) {
      const n = hit.n, r = V.sub(hit.p, comW);
      const vc = V.add(this.vel, V.cross(this.w, r)), vn = V.dot(vc, n);
      if (vn < 0) {
        const rn = V.cross(r, n), rnL = Q.rotate(Q.conj(this.q), rn);
        const iw = this.local([rnL[0] * this.invI[0], rnL[1] * this.invI[1], rnL[2] * this.invI[2]]);
        const denom = 1 / this.mass + V.dot(V.cross(iw, r), n);
        const j = -vn / denom;
        this.vel = V.madd(this.vel, n, j / this.mass);
        this.w = V.madd(this.w, iw, j);
      }
      this.pos = V.madd(this.pos, n, Math.min(depth, 0.3) * 0.5);
    }
    // Body against walls: short horizontal probes from the car body; a fast hit is a crash
    bodyCollide(dt, up, fwd, right) {
      const c = V.add(this.pos, this.local([0, 0.45, 0]));
      const [front, rear, half] = this.spec.body ?? (this.spec.sequential ? [-2.57, 2.18, 1]
        : this.spec.numGears === 4 ? [-1.68, 1.61, .97] : [-2.16, 2.1, .97]);
      const probes = [[fwd, -front], [V.scale(fwd, -1), rear], [right, half], [V.scale(right, -1), half]];
      for (const [d, len] of probes) {
        const hit = this.world.raycast(c, d, len);
        if (!hit || Math.abs(V.dot(hit.n, up)) > 0.7) continue;
        const into = -V.dot(this.vel, hit.n);
        if (into > 0) {
          if (into > 14) { this.crash('wall'); return; }
          this.vel = V.madd(this.vel, hit.n, into * 1.3);
        }
        this.pos = V.madd(this.pos, hit.n, (len - hit.t) * 0.9);
      }
      // roof touching anything is a crash; in a loop the roof points at empty space, so this still works there
      const roof = this.world.raycast(c, up, 0.85);
      if (roof) this.crash('roof');
    }
    crash() { this.beginTumble(); }
    get kmh() { return (this.stuntFall || this.tumble ? V.len(this.vel) : Math.abs(this.speed)) * 3.6; }
  }

  root.StuntsPhysics = { Car, CollisionWorld, SCALE, SURF_ROAD, SURF_DIRT, SURF_ICE, SURF_GRASS };
})(typeof window !== 'undefined' ? window : globalThis);
