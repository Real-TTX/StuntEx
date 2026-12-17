'use strict';

// A second perspective pass keeps the centimetre-scale interior precise even
// on courses with kilometres of draw distance. Coordinates are metres from
// the driver's eye. +Y is up, the car looks along -Z.
(function (root) {
  const T = root.THREE;
  const black = 0x0b1016, rubber = 0x24282d, steel = 0x88919a, silver = 0xd5d5c9;
  const group = (parent, x, y, z) => {
    const node = new T.Group();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  };
  function mesh(parent, geometry, material, x, y, z) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }

  // Batch all stationary solid parts of a subassembly, including the vent
  // fins, switches and rolled instrument edges, into one lit draw call.
  function casting(parent) {
    const vertices = [], normals = [], colors = [], v = new T.Vector3(), rgb = new T.Color();
    function part(shape, color, x, y, z) {
      const { position, normal } = shape.attributes;
      rgb.set(color);
      for (let i = 0, n = shape.index?.count ?? position.count; i < n; ++i) {
        const j = shape.index ? shape.index.getX(i) : i;
        v.fromBufferAttribute(position, j);
        vertices.push(v.x + x, v.y + y, v.z + z);
        v.fromBufferAttribute(normal, j);
        normals.push(v.x, v.y, v.z);
        colors.push(rgb.r, rgb.g, rgb.b);
      }
      shape.dispose();
    }
    function slab(color, x, y, z, w, h, depth, cut = 0) {
      if (!cut) return part(new T.BoxGeometry(w, h, depth), color, x, y, z - depth / 2);
      const a = w / 2, b = h / 2, r = Math.min(a, b, cut);
      const path = new T.Shape();
      path.moveTo(-a + r, b);
      path.lineTo(a - r, b); path.lineTo(a, b - r);
      path.lineTo(a, -b + r); path.lineTo(a - r, -b);
      path.lineTo(-a + r, -b); path.lineTo(-a, -b + r);
      path.lineTo(-a, b - r); path.closePath();
      const shape = new T.ExtrudeGeometry(path, {
        depth, bevelThickness: .002, bevelSize: .002, bevelSegments: 2
      });
      part(shape, color, x, y, z - depth - .002);
    }
    function disc(color, x, y, z, radius, depth) {
      part(new T.CylinderGeometry(radius, radius, depth, radius > .025 ? 40 : 16)
        .rotateX(Math.PI / 2), color, x, y, z - depth / 2);
    }
    function ring(color, x, y, z, radius, tube) {
      part(new T.TorusGeometry(radius, tube, 8, 48), color, x, y, z);
    }
    function finish() {
      const geo = new T.BufferGeometry();
      for (const [key, values] of [['position', vertices], ['normal', normals], ['color', colors]]) {
        geo.setAttribute(key, new T.Float32BufferAttribute(values, 3));
      }
      mesh(parent, geo, new T.MeshPhongMaterial({
        vertexColors: true, shininess: 28, specular: 0x34363b
      }), 0, 0, 0);
    }
    return { slab, disc, ring, finish };
  }

  function dashboard(scene, panel) {
    const { model, accent } = panel;
    const rally = model === 'rally', lido = model === 'roadster', v8 = model === 'muscle';
    const turbo = model === 'turbo', sprint = model === 'sprint', proto = model === 'prototype';
    const paint = lido ? 0x9c5c37 : rally ? 0x394857 : turbo ? 0x211e31 : sprint ? 0x36434a : rubber;
    const trim = lido || v8 ? silver : rally ? steel : accent;
    const deck = group(scene, 0, -.441, -.786);
    deck.rotation.x = -.48;
    const cluster = group(deck, proto ? 0 : -.086, .006, .008);
    const fixed = casting(deck), pod = casting(cluster);
    const needles = [], screens = [];
    function surface(node, kind, x, y, z, w, h, px, py, live = false, round = false) {
      const canvas = document.createElement('canvas');
      canvas.width = T.MathUtils.ceilPowerOfTwo(px); canvas.height = T.MathUtils.ceilPowerOfTwo(py);
      const c = canvas.getContext('2d');
      c.scale(canvas.width / px, canvas.height / py);
      const map = new T.CanvasTexture(canvas);
      map.minFilter = T.LinearMipMapLinearFilter;
      const geo = round ? new T.CircleGeometry(w / 2, 48) : new T.PlaneGeometry(w, h);
      const mat = kind === 'wood' || kind === 'trim' ?
        new T.MeshPhongMaterial({ map, specular: 0x292a30 }) : new T.MeshBasicMaterial({ map });
      const face = mesh(node, geo, mat, x, y, z);
      face.name = kind;
      const draw = () => {
        c.save();
        root.StuntExInstrumentFace(kind, c, panel);
        c.restore();
        map.needsUpdate = true;
      };
      if (live) screens.push({ kind, draw });
      else draw();
    }
    function gauge(kind, x, y, r) {
      const rim = lido || v8 ? silver : rally ? black : steel;
      pod.disc(black, x, y, .039, r + .009, .067);
      pod.ring(rim, x, y, .038, r + .004, .0045);
      surface(cluster, kind, x, y, .04, r * 2, r * 2, 256, 256, false, true);
      const needle = group(cluster, x, y, .042);
      const bar = new T.BoxGeometry(.0028, r, .001).translate(0, r * .36, 0);
      mesh(needle, bar, new T.MeshBasicMaterial({ color: 0xff4a22 }), 0, 0, 0);
      pod.disc(rubber, x, y, .045, .007, .005);
      pod.disc(silver, x, y, .046, .003, .002);
      needles.push({ kind, needle });
    }
    function display(x, y, width, height) {
      pod.slab(turbo ? 0x544275 : steel, x, y, .024, width + .012, height + .012, .038, .006);
      pod.slab(black, x, y, .028, width + .008, height + .008, .005, .004);
      surface(cluster, 'readout', x, y, .029, width, height, 320, 176, true);
    }
    function vent(x, y, round) {
      if (round) {
        fixed.disc(black, x, y, .022, .057, .025);
        fixed.ring(trim, x, y, .02, .055, .004);
      } else {
        fixed.slab(steel, x, y, .012, .149, .085, .019, .008);
        fixed.slab(black, x, y, .018, .14, .078, .01, .006);
      }
      for (let i = -3; i <= 3; ++i) {
        const w = round ? Math.sqrt(.0025 - (i * .012) ** 2) * 2 : .13;
        fixed.slab(0x414951, x, y + i * .011, .026, w, .004, .009);
      }
      fixed.slab(silver, x, y, .032, .027, .009, .006);
    }
    function switches(x, y) {
      for (let i = 0; i < 4; ++i) {
        const dx = x + (i - 1.5) * .041;
        fixed.disc(steel, dx, y, .014, .016, .018);
        fixed.disc(black, dx, y, .02, .013, .008);
        fixed.slab(silver, dx, y + (i % 2 ? .007 : -.007), .043, .005, .016, .026);
        fixed.slab(i % 2 ? 0xd63e33 : 0x38d798, dx, y - .025, .014, .016, .005, .006);
      }
    }
    function consoleFace(kind, x, y, w, h, px, py) {
      fixed.slab(black, x, y, .025, w + .01, h + .012, .036, .008);
      surface(deck, kind, x, y, .026, w, h, px, py, kind === 'trip');
    }

    // Deep cowl, padded lip and inset passenger fascia. Side trim runs well
    // past the door pillars so it still closes the dash during head movement.
    const top = proto ? .055 : rally ? .067 : turbo ? .077 : .061;
    fixed.slab(black, 0, top - .188, -.03, 2.1, .36, .135, .016);
    fixed.slab(paint, 0, top - .176, 0, 2.01, .345, .074, .008);
    fixed.slab(0x171b20, 0, top - .009, .006, 1.998, .013, .08, .005);
    fixed.slab(trim, 0, top - .021, .009, 1.99, .003, .008);
    if (!rally) {
      surface(deck, v8 ? 'wood' : 'trim', 0, top - .1, .0065, 1.96, .15, 1024, 112);
    } else {
      fixed.slab(steel, 0, -.035, .0065, 1.92, .146, .009);
      for (let i = -6; i <= 6; ++i) for (const y of [.029, -.098]) {
        fixed.disc(rubber, i * .121, y, .01, .0045, .004);
      }
    }
    fixed.slab(trim, 0, -.112, .009, 1.95, .004, .009);
    if (proto) {
      for (const s of [-1, 1]) {
        fixed.slab(black, .32 * s, -.024, .012, .211, .109, .022, .024);
        switches(.32 * s, -.012);
        vent(.535 * s, -.036, false);
        fixed.slab(accent, .33 * s, .041, .019, .174, .007, .01);
      }
    } else {
      const round = lido || v8 || sprint;
      vent(-.403, -.019, round);
      if (v8 || lido || sprint) vent(.599, -.049, true);
      else if (!rally) vent(.623, -.054, false);
      if (turbo || rally) consoleFace('trip', .43, .001, .196, .097, 228, 110);
      else if (sprint || v8) consoleFace('radio', .425, -.023, .204, .083, 227, 88);
      else if (lido) switches(.428, -.02);
      else consoleFace('buttons', .426, -.028, .179, .078, 188, 76);
      if (rally) {
        switches(-.57, -.055);
        fixed.slab(0x192028, .637, -.034, .019, .146, .114, .048, .008);
        for (let i = 0; i < 5; ++i) for (let j = 0; j < 3; ++j) {
          const x = .588 + i * .024, y = -.062 + j * .028;
          fixed.slab(black, x, y, .021, .021, .025, .009);
          fixed.slab([0xcc2929, 0xf3a720, 0x265ea1][(i + j) % 3], x, y, .026, .016, .02, .006);
          fixed.slab(silver, x, y + .003, .027, .011, .004, .003);
        }
      }
      else consoleFace('badge', -.575, -.07, .138, .035, 300, 58);

      if (turbo) {
        pod.slab(0x181824, 0, .009, .017, .406, .187, .089, .047);
        for (const s of [-1, 1]) for (let i = 0; i < 8; ++i) {
          pod.slab(i % 3 ? steel : accent, .151 * s, .054 - .013 * i, .025, .04, .005, .01);
        }
        display(0, .014, .218, .102);
      } else if (sprint || rally) {
        pod.slab(paint, .006, .004, .009, .349, .167, .084, rally ? .012 : .049);
        pod.slab(black, .006, .004, .014, .33, .149, .012, .018);
        const dir = rally ? 1 : -1;
        gauge('rpm', .084 * dir, -.003, .064);
        display(-.066 * dir, .01, .125, .067);
      } else {
        if (!lido) {
          pod.slab(v8 ? 0x2d211b : 0x242831, 0, 0, .013, .399, .18, .088, v8 ? .021 : .067);
          pod.slab(black, 0, 0, .018, .38, .158, .019, v8 ? .015 : .051);
        }
        const offset = v8 ? .123 : .119;
        gauge('speed', -offset, lido ? .003 : -.009, v8 ? .051 : .049);
        gauge('rpm', offset, lido ? .003 : -.009, v8 ? .051 : .049);
        display(0, .014, .114, .058);
      }
      pod.finish();
    }
    fixed.finish();
    return {
      deck, cluster,
      update() {
        for (const { kind, needle } of needles) {
          const reading = kind === 'speed' ? panel.speed / 320 : panel.rpm / (Math.ceil(panel.limit / 1000) * 1000);
          needle.rotation.z = -root.StuntExDialAngle(reading);
        }
        for (const screen of screens) {
          const key = screen.kind === 'trip' ? Math.floor(panel.lastTick * 10) + '/' + Math.floor(panel.rpm * 14 / panel.limit)
            : [panel.speed, panel.gear, panel.pulse > .28, Math.ceil((panel.rpm / panel.limit - (turbo ? 0 : .25)) * (turbo ? 32 : 16))].join('/');
          if (screen.key !== key) { screen.draw(); screen.key = key; }
        }
      }
    };
  }

  class StuntExCabin {
    constructor(panel) {
      this.panel = panel;
    }

    build() {
      const { model, sequential } = this.panel;
      this.scene = new T.Scene();
      this.eye = new T.PerspectiveCamera(2 * Math.atan(.56) * 180 / Math.PI, 2 / 1.12, .025, 6);
      this.sun = new T.DirectionalLight(0xfff1de, .68);
      this.rotation = new T.Quaternion();
      const rim = new T.DirectionalLight(0xabc8e0, .22);
      rim.position.set(1, .38, -.3);
      this.scene.add(new T.HemisphereLight(0xfff6e5, 0x9caec0, .82), this.sun, rim);

      this.views = [-1, 1].map(side => {
        const target = new T.WebGLRenderTarget(224, 112);
        target.texture.generateMipmaps = false;
        target.texture.repeat.x = -1;
        target.texture.offset.x = 1;
        return { side, target, rear: new T.PerspectiveCamera(30, 2, .1, 6000) };
      });
      const { frame, mirrors } = root.StuntExWindshield(model, ...this.views.map(v => v.target.texture));
      this.scene.add(frame, mirrors);
      this.frame = frame;
      this.mirrors = mirrors;
      const bonnet = root.StuntExBonnet(model);
      this.bonnet = bonnet;
      if (bonnet) this.scene.add(bonnet);
      this.controls = root.StuntExDriverControls(this.panel);
      this.dash = model === 'formula' ? null : dashboard(this.scene, this.panel);
      const { wheel, shifter } = this.controls;
      this.driver = group(this.scene, 0, 0, 0);
      wheel.position.set(sequential ? 0 : -.067, sequential ? -.335 : -.407, -.595);
      wheel.rotation.x = sequential ? -.5 : -.39;
      this.driver.add(wheel);
      if (shifter) {
        shifter.position.set(.206, -.367, -.656);
        shifter.rotation.set(-.56, -.27, 0, 'YXZ');
        // The console tapers below the selector into the transmission tunnel.
        const tunnel = casting(shifter);
        const upholstery = model === 'roadster' ? 0x754028 : model === 'muscle' ? 0x542619 : 0x20232b;
        tunnel.slab(black, 0, -.063, -.019, .19, .311, .169, .025);
        tunnel.slab(upholstery, 0, -.064, -.013, .184, .304, .008, .021);
        tunnel.finish();
        this.driver.add(shifter);
      }

    }

    fit({ width, height, slots, safe }) {
      // The WebKit backing buffer can be square. Use the actual CSS viewport
      // and reserve the lower touch deck in portrait without reallocating it.
      const h = height - (slots.deck?.h || 0);
      const edge = Math.max(safe?.left || 0, safe?.right || 0);
      if (this.width === width && this.height === height && this.h === h && this.edge === edge) return;
      this.width = width; this.height = height; this.h = h; this.edge = edge;
      const aspect = width / h;
      const scale = Math.max(.54, Math.min(1, aspect / 1.4));
      const usable = h / height;
      const eye = this.eye;
      eye.updateProjectionMatrix();
      eye.projectionMatrix.elements[5] *= usable * scale;
      eye.projectionMatrix.elements[9] = 2 * (1 - .66 * scale) * usable - 1;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      const correction = Math.min(1.65, (2 / 1.12) * scale / aspect);
      // In portrait, extend the windshield up from the base of its posts.
      // Keep the side windows, sill and wing mirrors at dashboard height.
      const shellWidth = 1 - Math.min(.108, 2 * edge / width);
      if (this.frameScale !== scale || this.shellWidth !== shellWidth) {
        this.frameScale = scale;
        this.shellWidth = shellWidth;
        for (const mesh of this.frame.children) {
          const attr = mesh.geometry.attributes.position;
          const original = mesh.userData.rest ??= attr.array.slice();
          for (let i = 0; i < attr.count; ++i) {
            const y = original[i * 3 + 1], depth = -original[i * 3 + 2];
            // Leave the roof and the outer door edges full-bleed when
            // pulling the mirror inboard of a phone's display cutout.
            const x = original[i * 3];
            const blend = Math.min(1, Math.max(0, (1.05 - Math.abs(x) / depth) / .14));
            attr.setX(i, x * (1 - (1 - shellWidth) * blend));
            attr.setY(i, y + Math.max(0, y + .39 * depth) * (1 / scale - 1) / .69);
          }
          attr.needsUpdate = true;
          mesh.geometry.computeBoundingSphere();
        }
      }
      this.mirrors.scale.x = shellWidth;
      if (this.bonnet) this.bonnet.scale.x = shellWidth;
      this.driver.scale.x = correction;
      if (this.dash) {
        this.dash.deck.scale.x = Math.max(1, correction);
        this.dash.cluster.scale.x = .94 * Math.min(1, correction);
      }
    }

    reflect(renderer, scene, camera, now) {
      const car = this.panel.car;
      // Prime both lenses on entry, then stagger the extra world passes.
      const prime = this.lastMirror === undefined || now - this.lastMirror > 1000;
      if (!prime && now - this.lastMirror < 38) return;
      for (const { side, target, rear } of this.views) {
        if (!prime && side !== this.nextSide) continue;
        const [dx, dy, dz] = car.local([side * .89, -.17, -.32]);
        const [x, y, z] = car.local([side * .32, -.095, 1]);
        const p = rear.position.set(dx, dy, dz).add(camera.position);
        rear.up.set(...car.local([0, 1, 0]));
        rear.lookAt(p.x + x, p.y + y, p.z + z);
        renderer.setRenderTarget(target);
        renderer.render(scene, rear);
      }
      this.nextSide = this.nextSide === 1 ? -1 : 1;
      this.lastMirror = now;
    }

    render(renderer, world, camera, now, display) {
      if (!this.scene) this.build();
      this.fit(display);
      const { car, rotation, speed, model } = this.panel;
      this.controls.update(this.panel);
      this.dash?.update();
      // The sun follows the circuit, including rolls. Keep the open F6 eye
      // rigidly aligned with its real front axle in the main scene.
      this.rotation.fromArray(car.q).invert();
      this.sun.position.copy(world.sun.position).sub(world.sun.target.position).normalize().applyQuaternion(this.rotation);
      this.sun.color.copy(world.sun.color);
      this.eye.position.x = model === 'formula' ? 0 : rotation * .028 * Math.min(speed / 85, 1);

      const shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear;
      const target = renderer.getRenderTarget();
      try {
        renderer.shadowMap.autoUpdate = false;
        this.reflect(renderer, world.scene, camera, now);
        renderer.setRenderTarget(target);
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(this.scene, this.eye);
      } finally {
        if (renderer.getRenderTarget() !== target) renderer.setRenderTarget(target);
        renderer.autoClear = clear;
        renderer.shadowMap.autoUpdate = shadows;
      }
    }

    destroy() {
      if (!this.scene) return;
      const resources = new Set();
      this.scene.traverse(obj => {
        if (!obj.isMesh) return;
        resources.add(obj.geometry);
        for (const mat of [].concat(obj.material)) {
          resources.add(mat);
          if (mat.map) resources.add(mat.map);
        }
      });
      for (const { target } of this.views) {
        resources.delete(target.texture);
        target.dispose();
      }
      for (const resource of resources) resource.dispose();
      this.frameScale = this.h = null;
      this.scene = this.frame = this.mirrors = this.bonnet = this.dash = this.controls = this.driver = this.views = this.sun = null;
      this.lastMirror = undefined;
    }
  }

  root.StuntExCabin = StuntExCabin;
})(window);
