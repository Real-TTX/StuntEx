'use strict';

(function (root) {
  const { V } = root;
  // Half extents and centre offsets in model space (metres, -Z forward).
  const shapes = {
    sprint:  { half: [.93, .66, 1.65], centre: [0, .68, -.035] },
    apex:    { half: [.98, .56, 2.13], centre: [0, .58, -.03] },
    formula: { half: [1, .53, 2.41], centre: [0, .55, -.23] },
  };
  function box(car) {
    let shape = shapes[car.modelId] || shapes.apex;
    if (car.spec?.body) {
      const [front, rear, half, roof] = car.spec.body;
      shape = { half: [half, roof / 2, (rear - front) / 2], centre: [0, roof / 2, (front + rear) / 2] };
    }
    return {
      centre: V.add(car.pos, car.local(shape.centre)),
      axes: [car.local([1, 0, 0]), car.local([0, 1, 0]), car.local([0, 0, 1])],
      half: shape.half,
    };
  }
  function radius(body, axis) {
    let r = 0;
    for (let i = 0; i < 3; i++) r += body.half[i] * Math.abs(V.dot(body.axes[i], axis));
    return r;
  }
  function closest(body, point) {
    const delta = V.sub(point, body.centre);
    let p = body.centre;
    for (let i = 0; i < 3; i++) {
      const axis = body.axes[i], extent = body.half[i];
      p = V.madd(p, axis, Math.max(-extent, Math.min(extent, V.dot(axis, delta))));
    }
    return p;
  }

  // Separating-axis test in 3D. A crossing above or below the other
  // car, including a bank or a loop, cannot hit it just by sharing X/Z.
  function overlap(a, b) {
    const d = V.sub(b.pos, a.pos);
    if (V.dot(d, d) > 49) return null;
    const A = box(a), B = box(b), delta = V.sub(B.centre, A.centre);
    let depth = Infinity, normal;
    function test(axis) {
      const distance = V.dot(delta, axis);
      const penetration = radius(A, axis) + radius(B, axis) - Math.abs(distance);
      if (penetration <= 0) return false;
      if (penetration < depth) {
        depth = penetration;
        normal = distance < 0 ? V.scale(axis, -1) : axis;
      }
      return true;
    }
    for (const axis of A.axes) if (!test(axis)) return null;
    for (const axis of B.axes) if (!test(axis)) return null;
    for (const u of A.axes) for (const v of B.axes) {
      const axis = V.cross(u, v), length = V.len(axis);
      if (length > 1e-6 && !test(V.scale(axis, 1 / length))) return null;
    }
    const point = V.lerp(closest(A, B.centre), closest(B, A.centre), .5);
    return { normal, depth, point, axesA: A.axes, axesB: B.axes };
  }

  function apply(car, axes, shift, change, yaw) {
    if (car.tumble && V.dot(change, change) > 1e-6) {
      car.tumble.resting = false;
      car.tumble.quiet = 0;
    }
    car.pos = V.add(car.pos, shift);
    car.vel = V.add(car.vel, change);
    car.w = V.madd(car.w, axes[1], yaw);
    car.speed = -V.dot(car.vel, axes[2]);
    // While touching the curved road, include the impulse in the next
    // normal-load calculation. A hit can take away the speed needed to stay on.
    const contact = car.stunt;
    if (contact) {
      const frame = contact.section.frames[contact.index - contact.section.startIndex];
      contact.distance = Math.max(0, contact.distance + V.dot(shift, frame.forward));
      contact.offset += V.dot(shift, frame.right);
      contact.speed += V.dot(change, frame.forward);
      contact.lateral += V.dot(change, frame.right);
    }
  }

  function resolve(a, b) {
    if (a.crashed || b.crashed) return null;
    const hit = overlap(a, b);
    if (!hit) return null;
    const { normal, depth, point, axesA, axesB } = hit;
    const invA = 1 / a.mass, invB = 1 / b.mass, inv = invA + invB;
    // Use yaw about each car's own up axis. The suspension handles pitch
    // and roll without flipping the cars in a low-speed door-to-door rub.
    const armA = V.dot(V.cross(V.sub(point, a.pos), normal), axesA[1]);
    const armB = V.dot(V.cross(V.sub(point, b.pos), normal), axesB[1]);
    const relative = V.sub(a.vel, b.vel);
    const closing = V.dot(relative, normal) + armA * V.dot(a.w, axesA[1]) - armB * V.dot(b.w, axesB[1]);
    const yawA = a.stunt ? 0 : a.invI[1] * .32;
    const yawB = b.stunt ? 0 : b.invI[1] * .32;
    const magnitude = 1.14 * Math.max(0, closing) / (inv + armA ** 2 * yawA + armB ** 2 * yawB);
    const tangent = V.madd(relative, normal, -V.dot(relative, normal));
    const friction = Math.min(.18 * magnitude, V.len(tangent) / inv);
    const impulse = V.madd(V.scale(normal, magnitude), V.norm(tangent), friction);
    const gap = V.scale(normal, (depth + .002) / inv);
    const twist = value => Math.max(-1.25, Math.min(1.25, value));
    apply(a, axesA, V.scale(gap, -invA), V.scale(impulse, -invA), twist(-armA * magnitude * yawA));
    apply(b, axesB, V.scale(gap, invB), V.scale(impulse, invB), twist(armB * magnitude * yawB));
    return { speed: Math.max(0, closing), side: V.dot(normal, axesA[0]) };
  }

  // Try both sides of the gate before backing up a row. Never move a
  // bystander or place a recovering car any further ahead on the course.
  function clearSpawn(car, other) {
    const cars = (Array.isArray(other) ? other : [other]).filter(c => c !== car && c?.vel);
    const occupied = () => cars.some(c => overlap(car, c));
    if (!occupied()) return;
    const origin = car.pos, right = car.local([1, 0, 0]), back = car.local([0, 0, 1]);
    for (let row = 0; ; row++) {
      for (const offset of [0, 2.8, -2.8]) {
        car.pos = V.madd(V.madd(origin, back, row * 5.8), right, offset);
        const road = car.world.raycast(V.madd(car.pos, [0, 1, 0], 2), [0, -1, 0], 4);
        if (road && road.surf !== root.StuntsPhysics.SURF_GRASS) car.pos[1] = road.p[1] + .22;
        if (!occupied()) return;
      }
    }
  }

  root.StuntExContacts = { resolve, overlap, clearSpawn };
})(globalThis);
