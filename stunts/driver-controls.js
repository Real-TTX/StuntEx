'use strict';

// Geometry is specified in millimetres. Each moving assembly has a single
// pivot and each material finish on that assembly becomes one draw call.
(function (root) {
  const tau = Math.PI * 2;
  const black = 0x090c11, leather = 0x242931, alloy = 0xbdc3c6, steel = 0x515b64;
  const matte = 0, polished = 1, illuminated = 2;

  function shape(T, vertices) {
    const outline = new T.Shape();
    vertices.forEach(([x, y], i) => i ? outline.lineTo(x, y) : outline.moveTo(x, y));
    outline.closePath();
    return outline;
  }

  function rounded(T, w, h, r) {
    const x = w / 2, y = h / 2, path = new T.Shape();
    path.moveTo(x - r, y);
    path.lineTo(-x + r, y); path.quadraticCurveTo(-x, y, -x, y - r);
    path.lineTo(-x, -y + r); path.quadraticCurveTo(-x, -y, -x + r, -y);
    path.lineTo(x - r, -y); path.quadraticCurveTo(x, -y, x, -y + r);
    path.lineTo(x, y - r); path.quadraticCurveTo(x, y, x - r, y);
    return path;
  }

  function group(parent, name) {
    const node = new root.THREE.Group();
    node.name = name;
    parent.add(node);
    return node;
  }

  class Parts {
    constructor(node, nested = false) {
      this.node = node;
      if (!nested) this.node.scale.setScalar(.001);
      this.batches = new Map();
    }

    add(geometry, tint, finish = matte) {
      if (!this.batches.has(finish)) this.batches.set(finish, { pos: [], normals: [], color: [], indices: [] });
      const { pos, normals, color, indices } = this.batches.get(finish);
      const offset = pos.length / 3;
      const { position, normal, color: shades } = geometry.attributes;
      const rgb = new root.THREE.Color(tint);
      for (let i = 0; i < position.count; i++) {
        pos.push(position.getX(i), position.getY(i), position.getZ(i));
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        if (shades) color.push(shades.getX(i), shades.getY(i), shades.getZ(i));
        else color.push(rgb.r, rgb.g, rgb.b);
      }
      if (geometry.index) for (const index of geometry.index.array) indices.push(index + offset);
      else for (let i = 0; i < position.count; i++) indices.push(i + offset);
      geometry.dispose();
    }

    build() {
      const T = root.THREE;
      for (const [finish, { pos, normals, color, indices }] of this.batches) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
        g.setIndex(indices);
        const material = finish === illuminated
          ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
          : new T.MeshPhongMaterial({ vertexColors: true,
            shininess: finish === polished ? 42 : 13,
            specular: finish === polished ? 0x8c939b : 0x17181a });
        this.node.add(new T.Mesh(g, material));
      }
      this.batches.clear();
    }

    solid(path, x, y, z, depth, bevel, color, finish) {
      const mesh = new root.THREE.ExtrudeGeometry(path, {
        depth, curveSegments: 5, bevelEnabled: bevel > 0, bevelSize: bevel,
        bevelThickness: bevel, bevelSegments: 2, steps: 1
      });
      this.add(mesh.translate(x, y, z), color, finish);
    }
    pad(x, y, z, w, h, depth, corner, color, finish, bevel = 1) {
      this.solid(rounded(root.THREE, w, h, corner), x, y, z, depth, bevel, color, finish);
    }
    disc(x, y, z, r, depth, color, finish, sides = 24) {
      const g = new root.THREE.CylinderGeometry(r, r, depth, sides);
      this.add(g.rotateX(Math.PI / 2).translate(x, y, z + depth / 2), color, finish);
    }
    bolt(x, y, z, r = 3) {
      this.disc(x, y, z, r, 1.6, alloy, polished, 12);
      this.disc(x, y, z + 1.6, r * .56, .3, black, matte, 6);
    }
    bar(a, b, radius, color, finish, sides = 8) {
      const T = root.THREE;
      const start = new T.Vector3(...a), dir = new T.Vector3(...b).sub(start);
      const rod = new T.CylinderGeometry(radius, radius, dir.length(), sides);
      const mid = start.addScaledVector(dir, .5);
      const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      rod.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(rotation));
      this.add(rod.translate(mid.x, mid.y, mid.z), color, finish);
    }
  }

  // Printed legends, the badge and the digital displays are the only
  // textures. They sit on their respective physical parts, including knobs.
  function display(parent, x, y, z, w, h, width, height, paint, decal = !!paint) {
    const T = root.THREE;
    const canvas = document.createElement('canvas');
    // Power-of-two textures can be minified even on WebGL 1. Blend the
    // ink at oblique angles so small labels keep their antialiased edges.
    canvas.width = T.MathUtils.ceilPowerOfTwo(width);
    canvas.height = T.MathUtils.ceilPowerOfTwo(height);
    const context = canvas.getContext('2d');
    context.scale(canvas.width / width, canvas.height / height);
    const map = new T.CanvasTexture(canvas);
    map.anisotropy = 2;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: decal, depthWrite: !decal, toneMapped: false }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    if (paint) paint(context);
    return { context, map };
  }
  function text(c, str, x, y, size, color = '#faffff', weight = '700', maxWidth) {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (maxWidth) c.fillText(str, x, y, maxWidth);
    else c.fillText(str, x, y);
  }
  function rect(c, x, y, w, h, color) {
    c.fillStyle = color; c.fillRect(x, y, w, h);
  }

  function glass(c, w, h, highlight, base) {
    const fill = c.createLinearGradient(0, 0, w * .18, h);
    fill.addColorStop(0, highlight);
    fill.addColorStop(.55, base);
    fill.addColorStop(1, '#05080b');
    return fill;
  }

  // Sweep a closed, slightly oval grip with palm swells and thumb rests.
  // The sewn seam follows the inside shoulder rather than the centreline.
  function grip(parts, panel) {
    const T = root.THREE;
    const { model, accent } = panel;
    const wood = model === 'roadster', classic = model === 'muscle';
    const turbo = model === 'turbo', sport = model === 'rally';
    const radius = wood ? 10 : classic ? 11 : sport ? 16 : turbo ? 13 : 14;
    const path = turbo && new T.CatmullRomCurve3([
      [-90, 150], [0, 150], [90, 150], [150, 90], [160, 51], [160, -52],
      [138, -95], [86, -135], [-86, -135], [-138, -95], [-160, -52], [-160, 51], [-150, 90]
    ].map(([x, y]) => new T.Vector3(x, y, 0)), true, 'catmullrom', .22);
    const color = new T.Color();
    const p = [], rgb = [], index = [], seam = [];
    const steps = 160, sides = wood ? 24 : 16;
    for (let i = 0; i < steps; i++) {
      const t = i / steps, a = t * tau;
      const ux = Math.sin(a), uy = Math.cos(a);
      const point = turbo ? path.getPointAt(t) : new T.Vector3(ux, uy, 0).multiplyScalar(180 - radius);
      const out = turbo ? path.getTangentAt(t) : new T.Vector3(ux, uy, 0);
      if (turbo) out.set(-out.y, out.x, 0);
      const y = point.y;
      const thumb = Math.abs(point.x) > 102 && !wood && !classic ? Math.exp(-(((y - 47) / 27) ** 2)) : 0;
      const r = radius + 3.2 * thumb;
      const z = thumb * 5;
      point.addScaledVector(out, -3.2 * thumb);
      for (let j = 0; j < sides; j++) {
        const b = tau * j / sides;
        const d = r * Math.cos(b);
        p.push(point.x + d * out.x, y + d * out.y, z + Math.sin(b) * r * 1.08);
        if (wood) {
          const grain = 1 + .26 * Math.sin(7 * b + Math.sin(8 * a)) + .07 * Math.cos(5 * b - 11 * a);
          color.set(0xa85927).multiplyScalar(grain);
        } else {
          const side = Math.abs(point.x) > 134 && Math.abs(y) < 70;
          color.set(side ? 0x33363c : classic ? 0x251d1e : 0x171b21);
          if (!classic && !turbo && y > 120 && Math.abs(point.x) < 11) color.set(sport ? 0xffce33 : accent);
          if (classic && Math.abs(Math.abs(point.x) - 74) < 5 && y > 0) color.set(alloy);
          if (turbo && y > 91 && Math.abs(point.x) > 95) color.set(accent);
        }
        const ao = .9 + .09 * Math.cos(b) + .09 * Math.sin(b);
        rgb.push(color.r * ao, color.g * ao, color.b * ao);
        const here = i * sides, next = (i + 1) % steps * sides, k = (j + 1) % sides;
        index.push(here + j, here + k, next + j, next + j, here + k, next + k);
      }
      const d = r * (i % 2 ? -.52 : -.69);
      seam.push([point.x + out.x * d, y + out.y * d, z + Math.sqrt(r * r - d * d) * 1.08]);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    parts.add(geometry, 0xffffff, wood ? polished : matte);
    if (wood) {
      for (let i = 0; i < 24; ++i) {
        const a = i * tau / 24;
        parts.disc(170 * Math.sin(a), 170 * Math.cos(a), 10, 2.5, 1.4, alloy, polished, 10);
      }
    } else {
      for (let i = 0; i < steps; i += 2) {
        parts.bar(seam[i], seam[i + 1], .75, classic ? 0xbf9677 : accent, matte, 4);
      }
    }
    if (wood || classic) {
      for (const sign of [-1, 1]) {
        for (const band of [-1, 1]) {
          const a = sign * (wood ? .65 : .46) + band * .022;
          const ring = new T.CylinderGeometry(radius + 1.6, radius + 1.6, 4, 14);
          parts.add(ring.rotateZ(Math.PI / 2 - a).translate(Math.sin(a) * (180 - radius),
            Math.cos(a) * (180 - radius), 0), alloy, polished);
        }
      }
    }
    if (turbo) {
      parts.pad(0, 150, 11, 99, 13, 3, 5, steel, polished);
      for (let i = -4; i <= 4; ++i) parts.pad(i * 10, 150, 14, 6, 4, 1, 1, i ? accent : 0xcac0ff, illuminated, .25);
    }
  }

  function roadWheel(parts, panel) {
    const T = root.THREE;
    const { model, accent } = panel;
    const wood = model === 'roadster', classic = model === 'muscle', rally = model === 'rally';
    const sprint = model === 'sprint', turbo = model === 'turbo';
    grip(parts, panel);
    const blades = sprint || classic ? [0, Math.PI] : [0, Math.PI, -Math.PI / 2];
    for (const angle of blades) {
      const bottom = angle < 0;
      const splayed = sprint || turbo;
      const tip = turbo && bottom ? 136 : 163;
      // Drill the spokes before extruding their bevels. Both the holes and
      // the gap between each pair of split blades reveal the column behind.
      const spoke = shape(T, classic ?
        [[24, 21], [87, 5], [tip, 6], [tip, -12], [89, -13], [22, -21]] : splayed ?
        [[17, 26], [90, 11], [tip, 19], [tip, -15], [110, -23], [40, -26]] :
        [[21, 21], [84, 11], [tip, 16], [tip, -14], [87, -13], [22, -22]]);
      if (wood || rally) {
        for (let i = 0; i < 3; i++) {
          const hole = new T.Path();
          hole.absarc(64 + i * 31, 0, 8 - i, 0, tau);
          spoke.holes.push(hole);
        }
      } else if (!sprint && !classic && !(turbo && !bottom)) {
        const hole = new T.Path();
        const length = tip - 21;
        hole.moveTo(55, -8); hole.lineTo(length, -5); hole.lineTo(length, 5); hole.lineTo(55, 7); hole.closePath();
        spoke.holes.push(hole);
      }
      const polishedSpoke = wood || classic || model === 'apex';
      const finish = rally ? 0x344351 : sprint ? leather : 0x656e7a;
      const mesh = new T.ExtrudeGeometry(spoke, {
        depth: sprint ? 14 : 6, bevelThickness: 1.7, bevelSize: 1.6, bevelSegments: 2, curveSegments: 6
      });
      // Dish the spoke by 11 mm from the rim to the centre boss.
      const pos = mesh.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + pos.getX(i) * .075 - 15);
      mesh.rotateZ(angle); mesh.computeVertexNormals();
      if (polishedSpoke) {
        const shades = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; ++i) {
          const x = Math.abs(bottom ? pos.getY(i) : pos.getX(i));
          const y = bottom ? pos.getX(i) : pos.getY(i);
          const light = (.78 + Math.min(.25, y * .012) + .21 * Math.cos(x * .074)) * (wood || classic ? 1 : .72);
          shades.set([light * .72, light * .76, light * .81], i * 3);
        }
        mesh.setAttribute('color', new T.BufferAttribute(shades, 3));
      }
      parts.add(mesh, finish, polishedSpoke ? polished : matte);
    }

    if (classic) {
      // A thin lower horn ring leaves the top half of the instruments clear.
      parts.add(new T.TorusGeometry(123, 3.6, 8, 40, Math.PI).rotateZ(Math.PI).translate(0, 0, 5), alloy, polished);
      for (const sign of [-1, 1]) {
        parts.bar([sign * 33, 2, 7], [sign * 146, -2, 7], 4.5, 0x5d301e, polished);
        parts.bar([sign * 34, 3, 10], [sign * 145, -1, 10], 1.4, alloy, polished);
      }
    } else if (model === 'apex') {
      for (const sign of [-1, 1]) {
        parts.pad(sign * 113, 0, 4, 44, 27, 4, 8, black, matte);
        parts.pad(sign * 113, -5, 9.5, 30, 2, 1, .6, accent, illuminated, .3);
        for (let k = -1; k <= 1; ++k) parts.pad(sign * 113 + 11 * k, 4, 9, 7, 7, 1, 2, steel, polished);
      }
    } else if (rally) {
      for (const sign of [-1, 1]) {
        parts.pad(sign * 135, 4, 2, 26, 31, 4, 7, black, matte);
        button(parts, sign * 135, 6, sign < 0 ? 0xf0493e : 0x2454cd);
      }
    }
    parts.disc(0, 0, -55, 31, 47, black);
    if (sprint || turbo) {
      for (const side of [-1, 1]) {
        parts.pad(side * 108, 0, 8, 48, 23, 6, 6, black, matte, 2.5);
        for (let i = 0; i < 3; ++i) parts.pad(side * (92 + i * 15), 0, 15, 11, 13, 2, 2, i ? steel : accent);
      }
      if (sprint) {
        parts.pad(0, 0, -5, 143, 63, 23, 13, leather, matte, 5);
        parts.pad(0, 0, 21, 114, 41, 5, 7, black, matte);
      } else {
        parts.solid(shape(T, [[-85, 6], [-47, 42], [47, 42], [85, 6], [48, -42], [-48, -42]]),
          0, 0, -10, 33, 3, black);
        parts.pad(0, 28, 26, 76, 2, 1, .9, accent, illuminated, .4);
      }
      display(parts.node, 0, 0, 27.5, 91, 29, 256, 80, c => {
        text(c, sprint ? 'RS' : 'VELA', 128, 40, 65, sprint ? accent : '#fff', 'italic 900');
      });
    } else {
      const hub = rally ? 38 : classic ? 46 : 42;
      parts.disc(0, 0, -6, hub + 3, 14, leather, matte, 48);
      parts.disc(0, 0, 8, hub, 4, wood || classic ? alloy : steel, polished, 48);
      parts.disc(0, 0, 12, hub - 10, 6, wood ? 0x12362b : black, matte, 40);
      if (classic || wood) parts.add(new T.TorusGeometry(hub - 3, 2.2, 8, 48).translate(0, 0, 13), alloy, polished);
      for (let i = 0; i < 6 && !classic; i++) {
        const a = tau * i / 6;
        parts.bolt((hub - 5) * Math.sin(a), (hub - 5) * Math.cos(a), 12, 3);
      }
      const emblem = ({ apex: 'GT', rally: 'N', roadster: 'S', muscle: 'V8' })[model];
      display(parts.node, 0, 0, 18.6, hub * 1.34, hub, 192, 144, c => {
        text(c, emblem, 96, 74, 103, wood ? '#f3e5b6' : rally ? '#e5f4ff' : accent, 'italic 900');
        rect(c, 46, 120, 100, 5, accent);
      });
    }
  }

  function button(parts, x, y, color, size = 8) {
    parts.disc(x, y, 4, size + 3, 5, steel, polished);
    parts.disc(x, y, 9, size + 1, 2, black);
    parts.disc(x, y, 11, size, 4, color, polished);
    parts.disc(x, y, 15, size - 2, .5, color, matte);
  }
  function rotary(parts, x, y, color, angle) {
    parts.disc(x, y, 4, 17, 7, black);
    for (let i = 0; i < 10; ++i) {
      const t = (i / 9 - .5) * 4.5;
      parts.bar([x + 14 * Math.sin(t), y + 14 * Math.cos(t), 11],
        [x + 16 * Math.sin(t), y + 16 * Math.cos(t), 11], .8, alloy, matte, 5);
    }
    parts.disc(x, y, 10.5, 12, 6, color, polished, 14);
    const d = 8 * Math.sin(angle), h = 8 * Math.cos(angle);
    parts.bar([x - d, y - h, 17], [x + d, y + h, 17], 4.5, leather);
    parts.bar([x + .4 * d, y + .4 * h, 21], [x + d, y + h, 21], 1, 0xeeeeee);
  }

  function raceWheel(parts, panel) {
    const T = root.THREE;
    const prototype = panel.model === 'prototype', paddles = [];
    const lower = prototype ? -77 : -69;
    const body = prototype
      ? [[-137, 56], [-99, 60], [-78, 82], [78, 82], [99, 60], [137, 56],
        [138, -51], [83, lower], [-83, lower], [-138, -51]]
      : [[-142, 40], [-89, 80], [89, 80], [142, 40], [127, -45], [53, lower], [-53, lower], [-127, -45]];
    parts.solid(shape(T, body), 0, 0, -16, 18, 3, 0x232934, matte);
    parts.disc(0, 0, -54, 36, 36, black);
    if (prototype) {
      // Enclosed endurance rim with a rigid bottom bridge and painted ribs.
      parts.pad(0, -75, -13, 253, 15, 16, 6, leather, matte, 3);
      for (const sign of [-1, 1]) {
        parts.bar([sign * 71, -70, 10], [sign * 128, -70, 10], 2.8, panel.accent, matte);
        parts.bar([sign * 136, -66, 7], [sign * 153, -43, 7], 7, black, matte);
        parts.bar([sign * 98, 54, 6], [sign * 135, 53, 6], 2.5, panel.accent, matte);
      }
    }
    const bezelY = prototype ? 11 : 9;
    parts.pad(0, bezelY, 5, 181, 108, 6, 8, steel, polished);
    parts.pad(0, bezelY, 11, 177, 104, 3, 7, black);
    const screen = display(parts.node, 0, bezelY, 15.6, 171, 98, 512, 256);
    const lcd = glass(screen.context, 512, 256, prototype ? '#482631' : '#114255',
      prototype ? '#190f18' : '#071a24');
    const badgeY = prototype ? -58 : -54;
    parts.pad(0, badgeY, 4.5, 116, 17, 2, 4, black, matte, .8);
    display(parts.node, 0, badgeY, 7.5, 110, 16, 320, 52, c => {
      text(c, panel.name, 160, 26, 44, prototype ? '#ff7968' : '#f5f2e7', 'italic 900');
    });

    for (const sign of [-1, 1]) {
      // The suede handles curve forward at the thumb and meet the rear
      // casing at either end. Their stitching is raised off the surface.
      const gripPoints = prototype
        ? [[110, 57, -6], [144, 67, -4], [155, 50, 5], [154, 12, 14],
          [156, -27, 8], [147, -61, -2], [105, -57, -8]]
        : [[120, 35, -4], [149, 59, -1], [157, 50, 4], [154, 16, 13],
          [157, -7, 16], [154, -50, 4], [143, -59, -3], [105, -43, -5]];
      const curve = new T.CatmullRomCurve3(gripPoints.map(([x, y, z]) => new T.Vector3(x * sign, y, z)));
      parts.add(new T.TubeGeometry(curve, 42, 17, 14), prototype ? 0x292a30 : 0x353942);
      for (let i = 0; i < 28; i++) {
        const a = curve.getPointAt((i + .4) / 28), b = curve.getPointAt((i + 1) / 28);
        parts.bar([a.x, a.y, a.z + 16.8], [b.x, b.y, b.z + 16.8], .86, panel.accent, matte, 5);
      }
      parts.bolt(73 * sign, 71, 5);
      parts.bolt(67 * sign, badgeY, 5);
      const x = sign * 111;
      button(parts, x, 35, sign > 0 ? 0x24b873 : 0xe43429);
      button(parts, x + sign * 11, 5, sign > 0 ? 0xf2bc2e : 0x3f7be7, 7.5);
      button(parts, x - sign * 9, 7, prototype ? 0xc72d22 : 0xe5e6e5, 6);
      rotary(parts, x, -27, sign > 0 ? panel.accent : 0x2977e6, sign * .7);
      // The shoulder curves behind the grip and returns above it, keeping
      // the hinge and blade visually connected from either camera.
      parts.bar([x, 6, -23], [x, 38, -23], 7, steel, polished);
      const paddle = group(parts.node, sign < 0 ? 'Downshift' : 'Upshift');
      const plate = new Parts(paddle, true);
      paddle.position.set(sign * 116, 22, -25);
      const outline = shape(T, [[-7 * sign, 10], [18 * sign, 49], [65 * sign, 54],
        [83 * sign, 48], [83 * sign, -20], [61 * sign, -15], [46 * sign, 6], [0, -9]]);
      plate.solid(outline, 0, 0, 0, 5, 2, 0x9ca5ae, polished);
      plate.pad(sign * 72, 17, 7, 21, 47, 1, 5, black);
      plate.bar([sign * 64, 17, 10], [sign * 80, 17, 10], 2.6, panel.accent, illuminated);
      if (sign > 0) plate.bar([sign * 72, 9, 10], [sign * 72, 25, 10], 2.6, panel.accent, illuminated);
      plate.bar([sign * 29, 46, 7], [sign * 71, 48, 7], 1.8, steel, matte);
      plate.build();
      paddles.push({ sign, paddle });
    }
    let previous;
    return state => {
      for (const { sign, paddle } of paddles) {
        const pull = state.paddle === sign ? state.pulse : 0;
        paddle.rotation.y = -sign * pull * .29;
        paddle.rotation.z = -sign * pull * .23;
        paddle.position.y = 22 - pull * 4;
      }
      const key = [state.speed, state.gear, state.rpm, state.pulse > .54, state.upshift].join('/');
      if (key === previous) return;
      previous = key;
      const c = screen.context, t = state.rpm / state.limit;
      rect(c, 0, 0, 512, 256, lcd);
      // Hold the shift signal steady, including when a replay is paused.
      rect(c, 5, 5, 502, 34, state.upshift ? '#ae1c19' : '#080e15');
      for (let i = 0; i < 18; ++i) {
        const color = i >= 14 ? '#ff3c31' : i > 8 ? '#ffda40' : '#44ffad';
        const signal = i >= 7 && i < 11 ? '#fffde3' : '#ff4534';
        rect(c, 12 + i * 27.4, 10, 22, 24, state.upshift ? signal : t > .45 + i * .028 ? color : '#2f3941');
      }
      if (prototype) {
        rect(c, 190, 48, 132, 170, state.upshift ? '#ffea97' : '#de281e');
        text(c, state.label, 256, 138, 158, state.upshift ? '#380e12' : '#ffffff', '900');
        // Keep the figures tall on small screens. Condense only readings
        // that would cross the gear indicator, including five-digit revs.
        text(c, state.speed, 95, 111, 121, '#ffffff', '900', 171);
        text(c, 'KM/H', 95, 191, 31, '#d7e4ea');
        text(c, state.rpm, 417, 112, 92, '#fff0d9', 'bold', 171);
        text(c, 'RPM', 417, 191, 31, '#d7e4ea');
        rect(c, 12, 229, 488, 13, '#451a1b');
        rect(c, 12, 229, 488 * Math.min(1, t), 13, '#ff483c');
      } else {
        rect(c, 322, 47, 3, 199, '#7795a7');
        rect(c, 10, 175, 312, 3, '#7795a7');
        text(c, state.speed, 161, 98, 116, '#f2fffc', 'italic 900');
        text(c, 'KM/H', 161, 157, 26, '#ccdedf');
        text(c, 'RPM', 54, 218, 30, '#8ee7fb');
        text(c, state.rpm, 205, 218, 72, '#9df4ff', 'bold', 212);
        if (state.upshift) rect(c, 334, 48, 167, 154, '#de281e');
        text(c, state.label, 417, 132, 181, state.upshift || state.pulse > .54 ? '#ffffff' : '#ffe442');
        text(c, state.manual ? 'SEQ' : 'AUTO', 417, 228, 29, '#ffe442');
      }
      screen.map.needsUpdate = true;
    };
  }

  // The slot and the moving rod share the cockpit's gate coordinates.
  // Four-speed cars leave the upper right gate closed.
  const gateScale = .84;
  function gateHole(T, panel) {
    if (!panel.manual) return rounded(T, 18, 87, 8);
    const x = 46 * gateScale, y = 31 * gateScale, r = 6.4;
    const top = panel.count === 4 ? r : y + r;
    return shape(T, [
      [-x - r, y + r], [-x + r, y + r], [-x + r, r], [-r, r], [-r, y + r],
      [r, y + r], [r, r], ...(panel.count === 4 ? [] : [[x - r, r], [x - r, top]]),
      [x + r, top], [x + r, -y - r], [x - r, -y - r], [x - r, -r],
      [r, -r], [r, -y - r], [-r, -y - r], [-r, -r], [-x + r, -r], [-x + r, -y - r], [-x - r, -y - r]
    ]);
  }

  // The trim, lighting and selector cap follow each interior's materials.
  const consoles = {
    apex:     { face: 0x343d46, rim: 0x787f82, lamp: '#ff5b43', corner: 15 },
    muscle:   { face: 0x754028, rim: 0xbfb5a4, lamp: '#ffbf58', corner: 8 },
    roadster: { face: 0xe7d8b8, rim: 0xbca77e, lamp: '#a4e3bf', corner: 43 },
    turbo:    { face: 0x241d37, rim: 0x7d52b2, lamp: '#c19aff', corner: 3 },
    sprint:   { face: 0x24292b, rim: 0x157e7d, lamp: '#78fcdc', corner: 5 },
    rally:    { face: 0x305585, rim: 0x222c35, lamp: '#ffe266', corner: 3 },
  };

  function surround(parts, model, { rim, lamp, corner }) {
    const T = root.THREE;
    const wedge = model === 'turbo';
    const frame = wedge ? shape(T, [[-51, 79], [51, 79], [82, 44], [75, -57], [50, -76],
      [-50, -76], [-75, -57], [-82, 44]]) : rounded(T, 162, 155, corner + 5);
    parts.solid(frame, 0, 0, -13, 8, 3.4, model === 'roadster' ? 0x704128 : leather);
    if (!wedge) parts.pad(0, 0, -5, 154, 148, 3, corner, rim, polished, 2.2);
    if (model === 'muscle') {
      // Twin chrome rails frame the varnished wood. Keep both strips
      // outside the actual cut-outs in the gate plate.
      for (const sign of [-1, 1]) {
        parts.bar([sign * 68, 67, 4], [sign * 68, -67, 4], 3.8, alloy, polished);
        for (let i = 0; i < 7; ++i) {
          const x = sign * (51 + i * 2);
          parts.bar([x, 65, 3.5], [x + sign, -65, 3.5], .55, i % 2 ? 0x592913 : 0x93542b);
        }
      }
    } else if (model === 'roadster') {
      for (const sign of [-1, 1]) {
        parts.bar([sign * 62, -45, 4], [sign * 62, 45, 4], 3.3, 0x295449, polished);
        parts.bolt(sign * 62, 35, 7);
        parts.bolt(sign * 62, -35, 7);
      }
    } else if (model === 'sprint') {
      for (const x of [-65, 65]) {
        parts.pad(x, 0, 3.5, 12, 132, 2, 2, black);
        for (let k = -7; k <= 7; k++) parts.bar([x - 5, k * 8, 6], [x + 5, k * 8, 6], 1.7, steel, matte, 5);
        parts.pad(x, 0, 7, 11, 3, .5, 1, lamp, illuminated, .25);
      }
    } else if (model === 'rally') {
      for (const sign of [-1, 1]) {
        parts.pad(61 * sign, 0, 3.5, 14, 131, 2, 4, 0x142637);
        for (const y of [-56, 0, 56]) parts.bolt(sign * 61, y, 7, 5);
        for (const y of [-1, 1]) parts.pad(sign * 61, y * 30, 7, 4, 34, 1, 1, lamp, illuminated, .2);
      }
    } else if (wedge) {
      for (const sign of [-1, 1]) {
        for (const d of [0, 7]) {
          parts.bar([sign * (53 + d), -49, 4], [sign * (62 + d), 32, 4], 1.8, lamp, illuminated);
          parts.bar([sign * (62 + d), 32, 4], [sign * (53 + d), 44, 4], 1.8, lamp, illuminated);
        }
      }
    } else {
      for (const x of [-62, 62]) {
        parts.bolt(x, 56, 4, 4);
        parts.bolt(x, -56, 4, 4);
        for (let i = 0; i < 3; i++) parts.bar([x - 4, i * 10 - 16, 4], [x + 4, i * 10 - 5, 4], 2.1, lamp, illuminated);
      }
    }
    return wedge ? shape(T, [[-48, 73], [48, 73], [75, 43], [69, -52], [49, -71],
      [-49, -71], [-69, -52], [-75, 43]]) : rounded(T, 145, 141, corner);
  }

  function gripCap(knob, { manual, model }, { lamp }) {
    const T = root.THREE;
    const vintage = model === 'muscle' || model === 'roadster';
    const rally = model === 'rally';
    const racing = model === 'turbo' || model === 'apex';
    // The sliding collar sits just above the milled lip at full tilt.
    knob.disc(0, 0, -3, 4, 33, alloy, polished, 18);
    knob.disc(0, 0, 5.2, 8, 2.4, black);
    knob.disc(0, 0, 7.6, 6.7, 2.4, vintage ? alloy : steel, polished);
    knob.disc(0, 0, 10, 5, 11, vintage ? alloy : black, polished);
    knob.disc(0, 0, 20, 7, 5, alloy, polished);
    if (!manual) {
      if (vintage) {
        const color = model === 'muscle' ? 0xf0dec0 : 0x874223;
        knob.bar([-22, 0, 33], [22, 0, 33], 10.5, color, polished, 16);
        for (const x of [-1, 1]) knob.bar([x * 19, 0, 33], [x * 24, 0, 33], 11.5, alloy, polished, 16);
      } else if (racing) {
        knob.solid(shape(T, [[-19, 9], [19, 9], [24, 2], [15, -9], [-15, -9], [-24, 2]]),
          0, 0, 23, 16, 2, black);
        knob.pad(0, -5, 41, 25, 2, 1, 1, alloy, polished, .35);
        knob.pad(0, 2, 41, 31, 4, 1, 1, lamp, illuminated, .3);
      } else {
        knob.pad(0, 0, 23, 38, 17, 15, 5, rally ? 0x103870 : leather, matte, 2);
        for (const y of [-5, 0, 5]) knob.pad(0, y, 40, 31, 2, 1, .7, y ? steel : lamp, y ? matte : illuminated, .3);
      }
      return 0;
    }
    if (vintage || model === 'apex') {
      const color = model === 'muscle' ? 0xffe6be : model === 'roadster' ? 0xa65726 : 0x414951;
      knob.add(new T.SphereGeometry(15, 24, 14).translate(0, 0, 34), color, polished);
      knob.disc(0, 0, 44, 11.5, 4, vintage ? alloy : lamp, polished);
      knob.disc(0, 0, 48, 9.7, 1.6, black);
      return 49.6;
    }
    const top = rally ? 46 : 41;
    knob.disc(0, 0, 23, 11, top - 23, rally ? 0x154997 : leather, matte, rally ? 12 : 8);
    knob.disc(0, 0, top - 9, 11.6, 5, lamp, polished, 12);
    knob.disc(0, 0, top, 11, .8, steel, polished);
    knob.disc(0, 0, top + .8, 9.7, 1.2, black, matte);
    return top + 2;
  }

  function shiftConsole(parts, panel) {
    const T = root.THREE;
    const { model, manual } = panel;
    const style = consoles[model], accent = style.lamp;
    const plate = surround(parts, model, style);
    plate.holes.push(gateHole(T, panel));
    const tint = style.face;
    // Brushed faces pick up the dashboard's cool underside and the bright
    // top edge of the windscreen. The bevel still catches the moving sun.
    const top = new T.ExtrudeGeometry(plate, { depth: 6, bevelThickness: 1.5, bevelSize: 1.4,
      bevelSegments: 2, curveSegments: 7 }).translate(0, 0, -4);
    const normals = top.attributes.normal, vertices = top.attributes.position;
    const brush = new Float32Array(vertices.count * 3);
    const surface = new T.Color(tint), lip = new T.Color(model === 'roadster' ? 0x51402f : alloy);
    for (let i = 0; i < vertices.count; ++i) {
      const y = vertices.getY(i), x = vertices.getX(i);
      const reflection = .83 + .22 * Math.sin((y - x * .26) * .072) + .1 * y / 75;
      const edge = normals.getZ(i) < .95;
      const cutout = edge && Math.abs(x) < 52 && Math.abs(y) < 47;
      const light = edge ? .87 + .44 * normals.getY(i) - .22 * normals.getX(i) : reflection;
      const color = cutout ? lip : surface;
      brush.set([color.r * light, color.g * light, color.b * light], i * 3);
    }
    top.setAttribute('color', new T.BufferAttribute(brush, 3));
    parts.add(top, tint, matte);
    // Black floor below the through-cut and a separate raised, illuminated
    // gear readout mean both manual and automatic shifts stay legible.
    parts.pad(0, 0, .1, 108, 93, .3, 5, 0x020202, matte, 0);
    const lightFace = model === 'roadster';
    const ink = lightFace ? '#10261c' : '#ffffff';
    display(parts.node, 0, 0, 3.8, 144, 144, 384, 384, c => {
      // Recessed numerals need a dark edge on the polished face. On the
      // light ivory gate the engraving catches a pale highlight instead.
      c.shadowColor = lightFace ? '#fff7de' : '#030508';
      c.shadowOffsetY = 3;
      c.shadowBlur = 3;
      if (manual) {
        for (const [gear, [x, y]] of Object.entries(panel.positions)) {
          if (gear === '0') continue;
          const reverse = gear === '-1';
          text(c, reverse ? 'R' : gear, 192 + x * gateScale * 384 / 144, y < 0 ? 55 : 306,
            y < 0 ? 65 : 56, reverse ? lightFace ? '#921909' : '#ffba82' : ink, '900');
        }
      } else {
        for (const [i, label] of ['R', 'N', 'D'].entries()) text(c, label, 86, 192 + (i - 1) * 97,
          66, i ? ink : lightFace ? '#921909' : '#ffba82', '900');
      }
    });
    // The status window sits along the driver edge so the lever can lean
    // towards the dashboard in the upper slots without covering it.
    parts.pad(0, -60, 3.5, 70, 19, 1, 4, style.rim, polished, .7);
    parts.pad(0, -60, 4.7, 66, 17, 1.3, 3, black, matte, .6);
    const readout = display(parts.node, 0, -60, 6.9, 62, 16, 256, 64);
    const lcd = glass(readout.context, 256, 64, '#29333d', '#101319');
    if (!manual) {
      parts.pad(38, 0, 3, 21, 89, 3, 4, black);
      for (let i = 0; i < panel.count; i++) parts.pad(38, -32 + i * 16, 7, 14, 8, .8, 1, steel, matte, .4);
    }

    const stick = group(parts.node, 'Selector');
    const knob = new Parts(stick, true);
    const capHeight = gripCap(knob, panel, style);
    knob.build();
    // In a forward gate the handle can obscure the printed digit when
    // viewed from above. Repeat the selected gear on the cap itself.
    const cap = manual && display(stick, 0, 0, capHeight + .35, 18, 18, 64, 64, null, true);
    const indicator = !manual && display(parts.node, 38, 0, 8.6, 18, 82, 64, 256, null, true);
    let previous;
    return state => {
      const [x, y] = state.knob;
      stick.position.set(x * gateScale, -y * gateScale, 0);
      stick.rotation.set(-y * .004, x * .002, 0);
      const key = state.gear + '/' + (state.pulse > .4);
      if (key === previous) return;
      previous = key;
      const c = readout.context;
      const color = state.pulse > .4 ? '#ffffff' : accent;
      rect(c, 0, 0, 256, 64, lcd);
      text(c, manual ? 'M' : 'A', 59, 34, 51);
      rect(c, 117, 9, 5, 46, accent);
      text(c, state.label, 186, 35, 67, color, '900');
      readout.map.needsUpdate = true;
      if (cap) {
        cap.context.clearRect(0, 0, 64, 64);
        text(cap.context, state.label, 32, 34, 64, '#ffffff', '900');
        cap.map.needsUpdate = true;
      }
      if (indicator) {
        const d = indicator.context;
        d.clearRect(0, 0, 64, 256);
        for (let i = 0; i < state.gear; i++) rect(d, 6, 216 - i * 50, 52, 24, i === state.gear - 1 ? color : accent);
        indicator.map.needsUpdate = true;
      }
    };
  }

  root.StuntExDriverControls = function (panel) {
    const T = root.THREE;
    const wheel = new T.Group();
    const shifter = panel.sequential ? null : new T.Group();
    const steering = group(wheel, 'Steering');
    const selector = shifter ? group(shifter, 'Console') : steering;
    const assembly = new Parts(steering);
    let animate;
    if (panel.sequential) animate = raceWheel(assembly, panel);
    else {
      roadWheel(assembly, panel);
      const plate = new Parts(selector);
      animate = shiftConsole(plate, panel);
      plate.build();
    }
    assembly.build();
    function update(state) {
      steering.rotation.z = -state.rotation;
      animate(state);
    }
    update(panel);
    return { wheel, shifter, selector, update };
  };
})(window);
