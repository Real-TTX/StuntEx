'use strict';

(function (root) {
  function reflections(T) {
    // Reflections of the sky, pit roof, railings and asphalt on the glass and paint.
    const faces = Array.from({ length: 6 }, (_, index) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 256;
      const ctx = tile.getContext('2d');
      const sky = ctx.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#4485c6');
      sky.addColorStop(.42, '#c0e8ff');
      sky.addColorStop(.5, '#fff3d4');
      sky.addColorStop(.51, '#493e3a');
      sky.addColorStop(1, '#161b25');
      ctx.fillStyle = index === 2 ? '#579ddd' : index === 3 ? '#141d29' : sky;
      ctx.fillRect(0, 0, 256, 256);
      if (index !== 2 && index !== 3) {
        for (let x = 0; x < 256; x += 32) {
          ctx.fillStyle = '#343948';
          ctx.fillRect(x, 109, 3, 26);
          ctx.fillStyle = index % 2 ? '#ffeac5' : '#f6f7fa';
          ctx.fillRect(x + 2, 114, 28, 4);
        }
        ctx.fillStyle = '#292e34';
        ctx.fillRect(0, 105, 256, 4);
        ctx.fillRect(0, 129, 256, 8);
      }
      return tile;
    });
    const map = new T.CubeTexture(faces);
    map.needsUpdate = true;
    return map;
  }

  function contactShadow(T) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'blur(10px)';
    ctx.fillStyle = '#050919';
    ctx.fillRect(26, 22, 204, 212);
    const mesh = new T.Mesh(new T.PlaneGeometry(2.55, 5), new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas), transparent: true, opacity: .73, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = .008;
    return mesh;
  }

  root.StuntExShowroom = function (canvas) {
    const T = root.THREE;
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(29, 1, .1, 50);
    camera.position.set(-6.3, 2.12, -5.8);
    camera.lookAt(0, .56, 0);
    const sun = new T.DirectionalLight(0xffe6c6, .93);
    sun.position.set(1, 7, -5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .1, far: 20 });
    sun.shadow.bias = -.0002;
    const rim = new T.DirectionalLight(0xc1e1ff, .63);
    rim.position.set(-3, 5, 6);
    scene.add(sun, rim, new T.HemisphereLight(0xfffaff, 0xb99f8c, .56));
    const plane = new T.Mesh(new T.PlaneGeometry(22, 22), new T.ShadowMaterial({ opacity: .36, color: 0x091323 }));
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    scene.add(plane);

    const stage = new T.Group();
    const shadow = contactShadow(T);
    const environment = reflections(T);
    const cars = new Map();
    const thumbnails = new Map();
    stage.add(shadow);
    scene.add(stage);
    let current, frame, drag;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    const stableBuffer = mobile && /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)\/|Android/.test(navigator.userAgent);
    if (stableBuffer) {
      // Mobile WebKit can lose the composited WebGL layer on rotation.
      // Budget a square buffer for both orientations and refit only the camera.
      const side = Math.floor(Math.min(Math.sqrt(2300000), Math.max(innerWidth, innerHeight) * Math.min(1.25, devicePixelRatio)));
      renderer.setSize(side, side, false);
    }
    function draw() { renderer.render(scene, camera); }
    function fit() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (!stableBuffer) {
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        renderer.setSize(w, h, false);
      }
      camera.aspect = w / h;
      const long = ['formula', 'prototype', 'muscle'].includes(current);
      const short = h < 240;
      const span = Math.max(short ? 5.3 : h < 365 ? 4.65 : 4.25, (long ? 6.05 : 5.44) / camera.aspect);
      camera.fov = 360 / Math.PI * Math.atan(span / (2 * camera.position.length()));
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] = -.045;
      camera.projectionMatrix.elements[9] = short ? .02 : camera.aspect < 1 ? .23 : .12;
      draw();
    }
    let displayed;
    function mount(id, driver) {
      if (displayed) stage.remove(displayed);
      if (!driver && !cars.has(id)) cars.set(id, root.StuntExCarModel({ id }, environment));
      displayed = driver ? root.StuntExCarModel({ id, livery: driver.color, number: driver.number }, environment) : cars.get(id);
      displayed.position.y = id === 'formula' ? .066 : .046;
      stage.add(displayed);
      shadow.scale.z = ({ sprint: .79, rally: .87, roadster: .86, muscle: 1.1, prototype: 1.1 })[id] ?? 1;
    }
    function preview(id, driver) {
      const key = driver ? driver.id + ':' + id : id;
      if (thumbnails.has(key)) return thumbnails.get(key);
      // Changing the drawing buffer for thumbnails can leave WebKit with
      // a blank showroom. Render into a smaller viewport on the same canvas.
      const angle = stage.rotation.y;
      stage.rotation.y = .14;
      const viewport = renderer.getViewport(new T.Vector4());
      const ratio = renderer.getPixelRatio();
      const scale = Math.min(1, canvas.width / 528, canvas.height / 220);
      const w = Math.floor(528 * scale), h = Math.floor(220 * scale);
      renderer.setViewport(0, 0, w / ratio, h / ratio);
      if (driver) {
        thumbnails.set(key, thumbnailFor(id, driver, w, h));
        // Keep only the bitmap for a driver's paint scheme. The scene and
        // reflection map are shared, the numbered geometry is not.
        const resources = new Set();
        displayed.traverse(mesh => {
          if (mesh.geometry) resources.add(mesh.geometry);
          if (mesh.material) resources.add(mesh.material);
        });
        for (const resource of resources) resource.dispose();
      } else {
        for (const entry of root.StuntExCars) thumbnails.set(entry.id, thumbnailFor(entry.id, null, w, h));
      }
      stage.rotation.y = angle;
      mount(current);
      renderer.setViewport(viewport);
      draw();
      return thumbnails.get(key);
    }
    function thumbnailFor(id, driver, w, h) {
      const thumbnail = document.createElement('canvas');
      thumbnail.width = 528;
      thumbnail.height = 220;
      const thumbnailCamera = camera.clone();
      thumbnailCamera.aspect = thumbnail.width / thumbnail.height;
      thumbnailCamera.fov = ['formula', 'muscle', 'prototype'].includes(id) ? 16.8 : 15;
      thumbnailCamera.updateProjectionMatrix();
      thumbnailCamera.projectionMatrix.elements[8] = -.068;
      mount(id, driver);
      renderer.render(scene, thumbnailCamera);
      // The WebGL viewport starts at bottom left, the 2D copy at top left.
      thumbnail.getContext('2d').drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, thumbnail.width, thumbnail.height);
      return thumbnail;
    }
    function display(id) {
      if (current === id) return;
      cancelAnimationFrame(frame);
      mount(id);
      const turn = current ? -.77 : -.33;
      current = id;
      fit();
      const start = performance.now();
      function animate(now) {
        const t = reduced.matches ? 1 : Math.min(1, (now - start) / 610);
        stage.rotation.y = turn * (1 - t) ** 3;
        draw();
        if (t < 1) frame = requestAnimationFrame(animate);
      }
      animate(start);
    }
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || drag) return;
      cancelAnimationFrame(frame);
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, angle: stage.rotation.y, id: e.pointerId };
    });
    canvas.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      stage.rotation.y = drag.angle + (e.clientX - drag.x) * 6 / Math.min(canvas.clientWidth, 850);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    const release = e => { if (drag?.id === e.pointerId) drag = null; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('webglcontextrestored', fit);
    new ResizeObserver(fit).observe(canvas);
    fit();
    return { display, preview };
  };
})(window);
