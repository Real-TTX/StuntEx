'use strict';

(() => {
  // A repeatable patch of aggregate. Mipmaps filter the fine grain towards the horizon.
  function surfaceTexture(gravel, worn = false, concrete = false, deck = false) {
    const side = worn ? 1024 : 256;
    const canvas = document.createElement('canvas');
    canvas.width = deck ? side * 2 : side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    const patch = context.createImageData(side, side);
    let seed = gravel ? 907 : 149;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < patch.data.length; i += 4) {
      const shade = Math.round(193 + random() * 61);
      patch.data[i] = patch.data[i+1] = patch.data[i+2] = shade;
      patch.data[i+3] = 255;
    }
    context.putImageData(patch, 0, 0);
    if (concrete) {
      context.fillStyle = '#14152381';
      context.fillRect(0,0,2,side);
      context.fillRect(0,0,side,2);
      context.fillStyle = '#fff6db51';
      context.fillRect(2,2,1,side);
      context.fillRect(2,2,side,1);
      for (let i=0; i<95; i++) {
        context.fillStyle = '#21182911';
        context.fillRect(random()*side,random()*side,4+random()*11,1+random()*2);
      }
    } else if (gravel) {
      for (let i = 0; i < 340; i++) {
        const x = random() * side, y = random() * side, size = 1 + random() * 3;
        context.fillStyle = '#75655661';
        context.fillRect(x, y, size, size * .5);
        context.fillStyle = '#fff3ce65';
        context.fillRect(x, y - .7, size * .7, .7);
      }
    }
    if (worn) {
      // Wear follows the local road direction, including turns and banked corners.
      for (let i = 0; i < 2400; i++) {
        const col = random() * side;
        context.fillStyle = random() > .5 ? '#31374011' : '#f9f4d810';
        context.fillRect(col, random() * side, random() * 2.5, 6 + random() * 68);
      }
      for (const lane of [.22, .31, .45, .55, .69, .78]) {
        const x = lane * side, spread = side * .054;
        const rubber = context.createLinearGradient(x-spread, 0, x+spread, 0);
        rubber.addColorStop(0, '#24263100');
        rubber.addColorStop(.5, '#2426313e');
        rubber.addColorStop(1, '#24263100');
        context.fillStyle = rubber;
        context.fillRect(x-spread, 0, 2 * spread, side);
      }
      for (const seam of [.18, .82]) {
        context.fillStyle = '#171a251c';
        context.fillRect(seam * side, 0, 2.5, side);
        context.fillStyle = '#fff7dc20';
        context.fillRect(seam * side + 3, 0, 1, side);
      }
      // Short overlapping tyre tracks and small chips on the edge paint.
      // Keep the centre line unobstructed when viewed at a grazing angle.
      for (let i = 0; i < 38; ++i) {
        const x = 186 + random() * 650, y = random() * side;
        const run = 40 + random() * 285, drift = (random() - .5) * 21;
        context.strokeStyle = '#13162315';
        for (let j = 0; j < 5; j++) {
          const lane = x + j * 2.8;
          context.lineWidth = 1 + random() * 1.8;
          context.beginPath();
          context.moveTo(lane, y);
          context.lineTo(lane + drift, y + run);
          context.stroke();
        }
      }
      for (let i = 0; i < 880; i++) {
        context.fillStyle = '#15182632';
        context.fillRect((random() > .5 ? 63 : 946) + 15 * random(), side * random(), 1 + random() * 2, 1 + random() * 5);
      }
      // The second half of the same atlas is reserved for the steel decks.
      // Share the base wear without changing the number of road draw calls.
      if (deck) context.drawImage(canvas, 0, 0, side, side, side, 0, side, side);
      for (const sign of [-1, 1]) {
        context.save();
        context.translate(sign < 0 ? side : 0, 0);
        context.scale(sign, 1);
        const fill = (x, y, w, h, color) => {
          context.fillStyle = color;
          context.fillRect(x, y, w, h);
        };
        // The narrow edge drain sits outside the solid white line.
        fill(2, 0, 9, side, '#17162281');
        fill(11, 0, 2, side, '#fff5db52');
        fill(58, 0, 5, side, '#161b2755');
        for (let y = 0; y < side; y += 64) {
          fill(0, y, 64, 2, '#0f14207e');
          fill(0, y+2, 64, 1, '#fff8d859');
          for (let i = 0; i < 6; i++) fill(2, y + i*10 + 3, 9, 4, '#130f1ab0');
        }
        context.restore();
      }
      if (deck) {
        context.translate(side, 0);
        const strip = (x, y, w, h, color) => {
          context.fillStyle = color;
          context.fillRect(x, y, w, h);
        };
        // Each three-metre plate has a recessed expansion joint, staggered
        // anti-slip ribs on its shoulders and two bolted edge channels.
        for (let y = 0; y < side; y += 128) {
          strip(0, y, side, 3, '#0c111fab');
          strip(0, y+3, side, 2, '#ffffed80');
          strip(80, y+5, 864, 10, '#10172522');
          for (const x of [133, 891]) {
            strip(x-8, y, 16, 128, '#161b2b98');
            strip(x+7, y, 2, 128, '#f4e3c88a');
            for (const offset of [14, 115]) {
              strip(x-4, y+offset-3, 8, 8, '#090b14');
              strip(x-3, y+offset-3, 6, 6, '#dedbcd');
              strip(x-2, y+offset-1, 4, 2, '#616673');
            }
          }
          for (const x of [81, 904]) {
            strip(x, y, 39, 128, '#353e5359');
            for (let j = 9; j < 126; j += 12) {
              strip(x, y+j, 39, 4, '#0c1422aa');
              strip(x, y+j+4, 39, 2, '#e8edeb75');
            }
          }
          for (const x of [0, 960]) {
            strip(x, y, 64, 128, '#19162840');
            strip(x+4, y+8, 56, 110, '#15152244');
            strip(x+10, y+13, 44, 99, '#fff1cb55');
            for (let j = 0; j < 4; j++) strip(x+12, y+21+j*24, 40, 4, '#16172888');
          }
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  // Light streaks are baked once and moved together, using the existing ground draw call.
  function waterTexture() {
    const canvas = document.createElement('canvas');
    const size = canvas.width = canvas.height = 512;
    const c = canvas.getContext('2d');
    c.fillStyle = '#247ead';
    c.fillRect(0,0,size,size);
    let seed = 8543;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 2200; i++) {
      const x = random() * size, y = random() * size, r = 2 + random() * 33;
      c.fillStyle = i % 12 === 0 ? '#defff891' : i % 3 ? '#86e1de41' : '#194d923a';
      for (const shift of [0, x < 42 ? size : -size]) {
        c.beginPath();
        c.ellipse(x + shift, y, r, 1 + .055 * r, -.075, 0, Math.PI * 2);
        c.fill();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // Cylindrical panorama. The airfield has a low, open horizon, the pass several layers of peaks.
  function mountainSky(alpine, coast) {
    const canvas = document.createElement('canvas');
    const width = canvas.width = 4096, height = canvas.height = 1024;
    const c = canvas.getContext('2d');
    const sky = c.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, alpine ? '#294f7a' : '#3767a1');
    sky.addColorStop(.69, alpine ? '#80b4d2' : '#91c9ef');
    sky.addColorStop(.93, coast ? '#bdebf4' : alpine ? '#fae2bf' : '#ffe3b5');
    sky.addColorStop(1, coast ? '#e2f5fc' : '#fff0d4');
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);
    let seed = 472;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let cloud = 0; cloud < 210; cloud++) {
      const x = random() * width, y = 245 + random() * 540;
      const r = 30 + random() * 129;
      c.fillStyle = 'rgba(255,244,221,' + (.02 + .12 * random()) + ')';
      for (const offset of [-width, 0, width]) {
        c.beginPath();
        c.ellipse(x + offset, y, r, r * .16, -.09, 0, 2 * Math.PI);
        c.fill();
      }
    }
    const palettes = coast ? ['#b0cfd6','#92b6bc','#709ba5'] :
      alpine ? ['#9ea9b7','#6c8196','#526972','#415959'] : ['#b2b4c1','#989caf','#857c89'];
    palettes.forEach((color, layer) => {
      const count = 24 + layer * 9;
      const base = (alpine ? 831 : 937) + layer * (alpine ? 40 : 23);
      const relief = (alpine ? 237 : 61) - layer * (alpine ? 38 : 17);
      function facet(x, y, points, fill) {
        c.beginPath();
        c.moveTo(x, y);
        for (const [px, py] of points) c.lineTo(px, py);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      }
      for (let j = 0; j < count; j++) {
        const centre = (j + random()) / count * width;
        const top = base - (.36 + .64 * random()) * relief;
        const w = width / count * (.9 + random());
        for (const x of [centre, centre - width, centre + width]) {
          facet(x, top, [[x-w*.44, top+relief*.29],[x-w*.67,top+relief*.38],[x-w*2,height],[x+w*2,height],
             [x+w*.57,top+relief*.51],[x+w*.25,top+relief*.21]], color);
          facet(x, top, [[x-w*.17, top+relief*.4],[x-w*.31,height],[x+w*1.6,height],[x+w*.45,top+relief*.55]], '#27384933');
          if (alpine && layer < 2) {
            facet(x, top, [[x-w*.28,top+relief*.19],[x-w*.08,top+relief*.12],
              [x-w*.11,top+relief*.27],[x+w*.018,top+relief*.132],[x+w*.224,top+relief*.19]], '#ebe9dc');
          }
        }
      }
    });
    if (alpine || coast) {
      // Feather the foothills into the matching ground fog below the viaduct.
      const mist = c.createLinearGradient(0, .89 * height, 0, .987 * height);
      mist.addColorStop(0, coast ? '#a4d4e500' : '#b9c9d100');
      mist.addColorStop(1, coast ? '#a4d4e5' : '#b9c9d1');
      c.fillStyle = mist;
      c.fillRect(0, .89 * height, width, .11 * height);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  // The loop exposes the zenith. Use the entire upper hemisphere, including
  // the afterglow over the works and layers of more distant factories.
  function foundrySky() {
    const canvas = document.createElement('canvas');
    const width = canvas.width = 4096, height = canvas.height = 1024;
    const c = canvas.getContext('2d');
    const sky = c.createLinearGradient(0,0,0,height);
    for (const [t,color] of [[0,'#1c2748'],[.46,'#3c5282'],[.74,'#88779a'],[.88,'#f29771'],[.97,'#ffd595'],[1,'#ed966c']]) {
      sky.addColorStop(t,color);
    }
    c.fillStyle = sky;
    c.fillRect(0,0,width,height);
    let seed = 8094;
    const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
    const glow = c.createRadialGradient(2840,927,24,2840,927,364);
    glow.addColorStop(0,'#fffada');
    glow.addColorStop(.14,'#ffd890aa');
    glow.addColorStop(1,'#ff815200');
    c.fillStyle = glow;
    c.fillRect(2476,563,728,728);
    c.beginPath();
    c.arc(2840,927,29,0,Math.PI*2);
    c.fillStyle = '#fff8d8';
    c.fill();
    for (let i = 0; i < 380; i++) {
      const x = random()*width, y = 110 + random()*796;
      const r = 9+random()*147, h = .07*r + 3;
      for (const u of [x, x < 166 ? x+width : x-width]) {
        c.fillStyle = y < 760 ? '#e5c4ba16' : '#65385d2a';
        c.beginPath();
        c.ellipse(u,y,r,h,-.037,0,Math.PI*2);
        c.fill();
        c.fillStyle = '#ffdb9644';
        c.beginPath();
        c.ellipse(u,y+h,r*.76,h*.09,-.037,0,Math.PI*2);
        c.fill();
      }
    }
    for (const [layer,color] of ['#bf7b6f','#735b6a','#4d4b5c'].entries()) {
      for (let i = 0; i < 128; i++) {
        const x = i * 32, y = height - (18 + random()*51) * (1 - .3*layer);
        c.fillStyle = color;
        c.fillRect(x,y,33,height-y);
        if (random() > .66) {
          const h = random()*55;
          c.fillRect(x+7,y-h,5,h+1);
          c.fillStyle = '#ff652e';
          c.fillRect(x+7,y-h-2,4,2);
        }
        c.fillStyle = '#ffca76';
        for (let k = 0; k < 5; k++) if (random() > .47) c.fillRect(x+3+5*k,y+4,3,1.3);
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  function buildBridgeSign(track) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 168;
    const c = canvas.getContext('2d');
    c.fillStyle = '#202932';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 900 126px Arial, sans-serif';
    c.fillStyle = '#fff3d4';
    c.fillText(track.name.toUpperCase(), 512, 88, 902);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.PlaneGeometry(11.9, 1.94);
    const sign = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture }));
    const [x, , z] = track.path[0];
    if (track.id === 'hochofen') sign.position.set(x-21.4,13.53,z-57.9);
    else sign.position.set(x, 6.98, z - 35.22);
    return sign;
  }

  // Starting boxes are paint, so driving over a stripe never affects the suspension.
  function gridLines(track) {
    const positions = [];
    function box(x0, z0, x1, z1) {
      positions.push(x0,0,z0, x1,0,z0, x1,0,z1, x0,0,z0, x1,0,z1, x0,0,z1);
    }
    for (const side of [-1,1]) {
      for (const d of [8, 21, 34]) {
        const x = side * 3.47, z = -d;
        box(x - 1.65, z, x + 1.65, z + .18);
        for (const edge of [-1.65, 1.48]) box(x + edge, z, x + edge + .17, z + 1.6);
      }
      if (track.id === 'flugfeld') {
        for (let k = 0; k < 5; k++) box(side * (1.2 + k * 1.04), -71, side * (1.8 + k * 1.04), -58);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const marks = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: 0xfff0ce, side: THREE.DoubleSide, transparent: true, opacity: .8,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false
    }));
    const [x, , z] = track.path[0];
    marks.position.set(x, .033, z);
    return marks;
  }
  // All mill stacks share one transparent mesh. The billboards expand and
  // drift downwind in world space, including when the camera rolls over.
  function millSteam(vents) {
    const positions = [], uv = [], phases = [], indices = [];
    for (const [i, vent] of vents.entries()) {
      for (let k = 0; k < 13; ++k) {
        const n = positions.length / 3;
        for (const [u, v] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
          positions.push(vent.x, vent.y, vent.z);
          uv.push(u,v);
          phases.push(i * .753 + k / 13);
        }
        indices.push(n,n+1,n+2, n,n+2,n+3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 90;
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { seconds: { value: 0 } },
      vertexShader: `
        uniform float seconds;
        attribute float phase;
        varying vec2 offset;
        varying float opacity;
        void main() {
          float age = fract(phase + seconds / 10.);
          vec3 center = position + vec3(49. * age * age, 36. * age, 9. * age);
          center.z += age * 3. * sin(phase * 27. + age * 9.);
          vec4 eye = modelViewMatrix * vec4(center, 1.);
          eye.xy += uv * (3.4 + age * 14.);
          gl_Position = projectionMatrix * eye;
          offset = uv;
          opacity = .32 * smoothstep(0., .08, age) * (1. - age)
                  * (1. - smoothstep(250., 870., -eye.z));
        }`,
      fragmentShader: `
        varying vec2 offset;
        varying float opacity;
        void main() {
          float density = 1. - smoothstep(.04, 1., dot(offset, offset));
          gl_FragColor = vec4(.93, .78, .68, opacity * density);
        }`
    });
    return new THREE.Mesh(geometry, material);
  }

  window.StuntExWorld = class StuntExWorld extends StuntsWorld {
    constructor(assets, renderer) {
      super(assets, renderer);
      this.setClassic(false);
      this.hemi.color.setHex(0xffefd9);
      this.hemi.groundColor.setHex(0xb7a58d);
      this.hemi.intensity = .84;
      this.sun.color.setHex(0xffe6c6);
      this.sun.intensity = .61;
      this.sun.position.set(-54, 74, 38);
      this.sun.shadow.mapSize.set(1024, 1024);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.foundry = !!(assets.track.stunts?.length || assets.track.layout.jumps?.length);
      const asphalt = surfaceTexture(false, !!assets.shapes['asphalt-0']?.roadUV, false, this.foundry);
      this.gravel = assets.track.id === 'nordkap' ? waterTexture() : surfaceTexture(true,false,this.foundry);
      const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      asphalt.anisotropy = this.gravel.anisotropy = anisotropy;
      this.asphalt = new THREE.MeshLambertMaterial({ map: asphalt, vertexColors: true, side: THREE.DoubleSide });
    }

    buildHorizon() {
      const material = new THREE.MeshBasicMaterial({ color: 0xfffcf8, side: THREE.BackSide, depthWrite: false, fog: false });
      const alpine = this.A.track.id === 'sonnenpass';
      const coast = this.A.track.id === 'nordkap';
      const foundry = this.foundry;
      const openSky = foundry || alpine || coast || this.A.track.id === 'flugfeld';
      const panorama = foundry ? foundrySky() : openSky ? mountainSky(alpine, coast) : new THREE.TextureLoader().load('portal/canyon.webp', texture => {
        texture.wrapS = THREE.MirroredRepeatWrapping;
        texture.repeat.x = 2;
        material.map = texture;
        material.needsUpdate = true;
        this.horizonMesh.visible = true;
      });
      if (openSky) material.map = panorama;
      panorama.anisotropy = 4;
      const sky = foundry
        ? new THREE.SphereGeometry(3400,96,24,0,2*Math.PI,0,Math.PI/2+.011)
        : new THREE.CylinderGeometry(3400,3400,2650,96,1,true);
      this.horizonOffset = foundry ? 0 : 1280;
      this.horizonMesh = new THREE.Mesh(sky,material);
      this.horizonMesh.visible = openSky;
      this.horizonMesh.frustumCulled = false;
      this.horizonMesh.renderOrder = -3;
      this.scene.add(this.horizonMesh);
      this.scene.background = new THREE.Color(0x244d7c);
    }

    buildTrack(track) {
      const layout = super.buildTrack(track);
      const mountain = track.id === 'sonnenpass', runway = track.id === 'flugfeld', coast = track.id === 'nordkap';
      const foundry = this.foundry;
      this.scene.fog = coast ? new THREE.Fog(0xa4d4e5, 158, 615) :
        new THREE.Fog(mountain ? 0xb9c8ce : 0xe4b18a, mountain ? 208 : 425, mountain ? 820 : 1750);
      if (mountain || runway || coast) {
        this.hemi.color.setHex(0xf6faff);
        this.sun.color.setHex(0xffefd2);
        this.hemi.groundColor.setHex(0xb9bbad);
      }
      if (foundry) {
        this.scene.fog = new THREE.Fog(0x575160,235,930);
        this.hemi.color.setHex(0xf0f0ff);
        // The underside also becomes the driving surface at the top of the loop.
        this.hemi.groundColor.setHex(0xd4bac4);
        this.sun.color.setHex(0xffc28f);
        this.sun.intensity = .85;
      }
      if (layout.place.some(p => p.shape === 'race-control' || p.shape === 'timing-bridge')) {
        this.scene.add(buildBridgeSign(track), gridLines(track));
      }
      this.gallery = null;
      this.sea = coast ? this.gravel : null;
      this.animated = [];
      this.elapsed = 0;
      this.lastFrame = performance.now();
      const vents = [];
      let n = 0;
      for (const p of layout.place) {
        if (!this.A.shapes[p.shape]) continue;
        const group = this.track.children[n++];
        if (this.A.shapes[p.shape].vents) {
          group.updateWorldMatrix(true, false);
          for (const point of this.A.shapes[p.shape].vents)
            vents.push(new THREE.Vector3(...point).applyMatrix4(group.matrixWorld));
        }
        if (p.shape === 'rock-gallery') this.gallery = group;
        if (p.shape === 'wind-rotor') {
          const phase = n * 1.45;
          this.animated.push(t => { group.children[0].rotation.z = phase + t * 1.27; });
        }
        if (p.shape === 'festival-wheel') {
          this.animated.push(t => { group.children[0].rotation.z = t * .087; });
        }
        if (p.shape === 'balloon') {
          const phase = n * 2.8;
          this.animated.push(t => {
            group.position.x = p.x + 23 * Math.sin(phase + t * .037) / this.scale;
            group.position.y = p.y + 3 * Math.sin(phase + t * .17) / this.scale;
          });
        }
        if (p.shape === 'cabin') {
          const direction = n % 2 ? 1 : -1;
          this.animated.push(t => { group.position.x = p.x + direction * 83 * Math.sin(.47 + t * .11) / this.scale; });
        }
        if (p.kind !== 'track') continue;
        const mesh = group.children[0], geometry = mesh.geometry;
        const roadUV = this.A.shapes[p.shape].roadUV;
        if (roadUV) {
          geometry.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
        } else if (!geometry.getAttribute('uv')) {
          const positions = geometry.getAttribute('position');
          const uv = new Float32Array(positions.count * 2);
          for (let v = 0; v < positions.count; v++) {
            uv[2 * v] = (positions.getX(v) + p.x) * this.scale / 3;
            uv[2 * v + 1] = (positions.getZ(v) - p.z) * this.scale / 3;
          }
          geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        }
        mesh.material = this.asphalt;
        mesh.castShadow = false;
      }
      if (vents.length) {
        const steam = millSteam(vents);
        this.scene.add(steam);
        this.animated.push(t => { steam.material.uniforms.seconds.value = t; });
      }
      const ground = this.track.children.find(child => child.userData.ground);
      this.gravel.repeat.setScalar(400000 * this.scale / (coast ? 42 : foundry ? 9 : 4));
      if (coast) ground.position.y = -.163 / this.scale;
      ground.material.dispose();
      const terrain = foundry ? 0x8a8180 : coast ? 0xffffff : mountain ? 0x859964 : runway ? 0xb8a578 : 0xdfaf79;
      ground.material = new THREE.MeshLambertMaterial({ color: terrain, map: this.gravel, depthWrite: false });
      ground.receiveShadow = true;
      return layout;
    }

    followCamera(camera) {
      const p = camera.position;
      const now = performance.now();
      this.elapsed += Math.min(.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      for (const move of this.animated) move(this.elapsed);
      if (this.sea) {
        this.sea.offset.x = this.elapsed * .011 % 1;
        const [x, , z] = this.A.track.path[0];
        const inside = Math.abs(p.x - x) < 8.7 && p.y < 20.25;
        const outside = Math.abs(p.x - x) > 31 || z - p.z < 192 || z - p.z > 324;
        this.gallery.visible = inside || outside;
      }
      this.horizonMesh.position.set(p.x, p.y + this.horizonOffset, p.z);
      this.sun.target.position.copy(p);
      this.sun.position.set(p.x - 54, p.y + 74, p.z + 38);
    }
  };
})();
