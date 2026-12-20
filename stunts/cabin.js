'use strict';

// A second perspective pass keeps the centimetre-scale interior precise even
// on courses with kilometres of draw distance. Coordinates are metres from
// the driver's eye. +Y is up, the car looks along -Z.
(function (root) {
  const T = root.THREE;
  const black = 0x0b1016, rubber = 0x24282d, silver = 0xd5d5c9;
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
    return { slab, disc, ring, part, finish };
  }

  function dashboard(scene, panel) {
    const { sequential } = panel;
    const deck = group(scene, 0, -.441, -.786);
    deck.rotation.x = -.48;
    const mount = group(deck, -.086, .006, .008);
    const cluster = group(mount, 0, 0, 0);
    const fixed = casting(deck), pod = casting(cluster);
    const needles = [], screens = [];
    function surface(node, kind, x, y, z, w, h, px, py, live = false, round = false, paint) {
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
        if (paint) paint(c, panel);
        else root.StuntExInstrumentFace(kind, c, panel);
        c.restore();
        map.needsUpdate = true;
      };
      if (live) screens.push({ kind, draw });
      else draw();
    }
    // The race cars carry their instruments on the wheel. The other six
    // have a separate binnacle immediately behind it.
    if (sequential) {
      root.StuntExRaceDash({ deck, fixed, panel, surface });
    } else {
      root.StuntExRoadDash({ deck, fixed, panel, surface, cluster, pod, needles, casting, group });
      pod.finish();
    }
    fixed.finish();
    return {
      deck, mount, cluster,
      update(exterior = false) {
        for (const { kind, needle } of needles) {
          const reading = kind === 'speed' ? panel.speed / 320 : panel.rpm / (Math.ceil(panel.limit / 1000) * 1000);
          needle.rotation.z = -root.StuntExDialAngle(reading);
        }
        for (const screen of screens) {
          if (exterior && screen.kind === 'trip') continue;
          const rev = Math.min(1, panel.rpm / panel.limit);
          const key = screen.kind === 'trip' ? Math.floor(panel.lastTick * 10) + '/' + Math.ceil(rev * 14)
            : [panel.speed, panel.gear, panel.pulse > .28, panel.upshift, Math.ceil(rev * 32)].join('/');
          if (screen.key !== key) { screen.draw(); screen.key = key; }
        }
      }
    };
  }

  // Frame a full-size assembly in a HUD rectangle. Off-axis projection
  // keeps CSS pixels independent of WebKit's square drawing buffer.
  function instrumentView(position, width, height) {
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(25, 1, .05, 2);
    const key = new T.DirectionalLight(0xffeed9, .74);
    const rim = new T.DirectionalLight(0xadcff5, .47);
    key.position.set(-.65, .81, .55);
    rim.position.set(1, .4, -.35);
    scene.add(new T.HemisphereLight(0xfff9f1, 0x9cadbe, .79), key, rim);
    camera.position.fromArray(position);
    camera.lookAt(0, 0, 0);
    // A soft contact shadow behind the inset keeps dark edges readable
    // over asphalt and painted kerbs. No render target or shadow map.
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 offset;
        void main() {
          offset = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 offset;
        void main() {
          vec2 d = offset * offset;
          float alpha = 1.0 - smoothstep(0.10, 0.96, dot(d, d));
          gl_FragColor = vec4(0.012, 0.018, 0.032, 0.54 * alpha);
        }`
    }));
    shadow.name = 'Instrument shadow';
    shadow.quaternion.copy(camera.quaternion);
    shadow.position.copy(camera.position).multiplyScalar(-.3);
    shadow.translateY(-height * .08);
    shadow.scale.set(width * 1.57, height * 1.52, 1);
    scene.add(shadow);
    let previous;
    return {
      scene, camera,
      dispose() {
        shadow.geometry.dispose();
        shadow.material.dispose();
      },
      draw(renderer, display, slot, assembly) {
        if (assembly.parent !== scene) scene.add(assembly);
        if (previous !== slot) {
          previous = slot;
          const span = Math.max(height, width * slot.h / slot.w);
          camera.fov = 2 * Math.atan(span / (2 * camera.position.length())) * 180 / Math.PI;
          camera.setViewOffset(slot.w, slot.h, -slot.x, -slot.y, display.width, display.height);
        }
        renderer.render(scene, camera);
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
      this.dash = dashboard(this.scene, this.panel);
      const { wheel, shifter } = this.controls;
      this.driver = group(this.scene, 0, 0, 0);
      wheel.position.set(sequential ? 0 : -.067, sequential ? -.335 : model === 'turbo' ? -.418 : -.407, -.595);
      wheel.rotation.x = sequential ? -.5 : -.39;
      this.driver.add(wheel);
      if (shifter) {
        // The gate is on the sloping tunnel below the climate controls.
        // Leave the linkage and the lever full size along the normal.
        shifter.position.set(.198, -.398, -.62);
        shifter.rotation.set(-1.295, -.142, 0, 'YXZ');
        shifter.scale.set(.84, .68, .98);
        const tunnel = casting(shifter);
        const trim = { roadster: 0x84442a, muscle: 0x492416, rally: 0x273753,
          sprint: 0x203c3e, apex: 0x31171a, turbo: 0x302a48 }[model];
        tunnel.slab(black, 0, -.05, -.018, .211, .324, .156, .019);
        tunnel.slab(trim, 0, -.05, -.012, .201, .312, .011, .018);
        for (const sign of [-1, 1]) {
          tunnel.slab(model === 'roadster' || model === 'muscle' ? silver : rubber,
            sign * .095, -.04, -.005, .006, .274, .011);
        }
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
      if (!this.panel.sequential) {
        this.dash.deck.scale.x = Math.max(.84, correction);
        this.dash.mount.scale.x = .94 * correction / this.dash.deck.scale.x;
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

    // Transfer the live controls without changing any local transforms.
    // The cockpit mounts retain the dashboard's slope and aspect correction.
    mountCockpit() {
      const { selector, shifter, wheel } = this.controls;
      const controlMount = shifter || wheel;
      const { cluster, mount } = this.dash;
      if (cluster.parent !== mount) mount.add(cluster);
      if (selector.parent !== controlMount) controlMount.add(selector);
    }

    renderInstruments(renderer, display) {
      const { meter, shift, compact } = display.slots;
      if (!meter || meter.w <= 0 || meter.h <= 0) return;
      if (!this.scene) this.build();
      const { sequential, shifting, manual } = this.panel;
      const showGate = !sequential && shift && shift.w > 0 && shift.h > 0 && (shifting || (manual && !compact));
      // Both race wheels carry speed, revs and gear. Keep the whole wheel
      // visible even between shifts, including in automatic mode.
      this.meterView ??= sequential
        ? instrumentView([-.09, -.12, .74], .436, .238)
        : instrumentView([-.12, .138, .87], .434, .209);
      if (!sequential) this.dash.update(true);
      if (sequential || showGate) this.controls.update(this.panel);
      const clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
      try {
        renderer.autoClear = false;
        renderer.shadowMap.autoUpdate = false;
        renderer.clearDepth();
        this.meterView.draw(renderer, display, meter, sequential ? this.controls.selector : this.dash.cluster);
        if (showGate) {
          this.gateView ??= instrumentView([-.105, -.254, .416], .203, .182);
          this.gateView.draw(renderer, display, shift, this.controls.selector);
        }
      } finally {
        renderer.autoClear = clear;
        renderer.shadowMap.autoUpdate = shadows;
      }
    }

    render(renderer, world, camera, now, display) {
      if (!this.scene) this.build();
      this.mountCockpit();
      this.fit(display);
      const { car, rotation, speed, model } = this.panel;
      this.controls.update(this.panel);
      this.dash.update();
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
      this.mountCockpit();
      this.meterView?.dispose();
      this.gateView?.dispose();
      this.meterView = this.gateView = null;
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
