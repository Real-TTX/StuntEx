// Car specifications and the desert backdrop, in metres and pixels.
'use strict';
(function (root) {
  const scale = root.StuntsPhysics.SCALE;

  function makeCar() {
    const shape = { verts: [], prims: [] };
    function primitive(type, color, points) {
      const idx = points.map(p => shape.verts.push(p.map(n => n / scale)) - 1);
      shape.prims.push({ type, idx, materials: [color] });
    }
    const face = (color, ...p) => primitive(p.length, color, p);
    const paint = '#e24e30', light = '#f46740', shade = '#a73329', trim = '#242a31';
    const wheelZ = [-1.25, 1.27], wheelX = 0.83, wheelY = 0.265, wheelR = 0.298;

    // Each transverse section has two lower corners, two shoulders and a bevelled deck.
    // The sill follows the upper half of the tire in the wheel openings.
    const profile = [
      [-2.09, .76, .52], [-1.86, .91, .61], [-1.65, .94, .64],
      [-1.55, .94, .65], [-1.43, .95, .65], [-1.25, .95, .65],
      [-1.07, .94, .65], [-.95, .93, .64], [-.85, .92, .63],
      [.87, .91, .62], [.97, .92, .62], [1.09, .93, .62],
      [1.27, .93, .62], [1.45, .92, .61], [1.57, .90, .60],
      [1.67, .88, .57], [1.93, .86, .47], [2.13, .78, .38],
    ].map(([z, width, deck]) => {
      const dz = Math.min(...wheelZ.map(hub => Math.abs(z - hub)));
      const sill = dz < .37 ? wheelY + Math.sqrt(.37 ** 2 - dz ** 2) : .15;
      const shoulder = Math.max(sill + .012, deck - .065);
      return { bottom: [width, sill, z], shoulder: [width, shoulder, z], top: [width - .09, deck, z] };
    });
    const mirror = ([x, y, z]) => [-x, y, z];
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1], b = profile[i];
      face(paint, a.shoulder, b.shoulder, b.bottom, a.bottom);
      face(shade, mirror(a.bottom), mirror(b.bottom), mirror(b.shoulder), mirror(a.shoulder));
      face(light, a.top, b.top, b.shoulder, a.shoulder);
      face(paint, mirror(a.shoulder), mirror(b.shoulder), mirror(b.top), mirror(a.top));
      face(light, mirror(a.top), mirror(b.top), b.top, a.top);
    }
    for (const [i, color] of [[0, shade], [profile.length - 1, paint]]) {
      const s = profile[i];
      face(color, mirror(s.bottom), s.bottom, s.shoulder, s.top, mirror(s.top), mirror(s.shoulder));
    }
    face(trim, [-.78,.14,-1.98], [.78,.14,-1.98], [.78,.14,2.04], [-.78,.14,2.04]);

    // Pillars, roof, tinted glass and a black quarter-window frame.
    const baseRear = [.72,.635,-1.30], roofRear = [.56,1.135,-.54];
    const roofFront = [.55,1.15,.22], baseFront = [.76,.63,.94];
    face('#466472', mirror(baseRear), baseRear, roofRear, mirror(roofRear));
    face(paint, mirror(roofRear), roofRear, roofFront, mirror(roofFront));
    face('#829da3', mirror(roofFront), roofFront, baseFront, mirror(baseFront));
    for (const s of [-1, 1]) {
      const side = p => [s*p[0], p[1], p[2]];
      face(trim, ...[baseRear, roofRear, roofFront, baseFront].map(side));
      face('#405965', ...[[.73,.672,-1.18],[.585,1.08,-.515],[.585,1.08,-.30],[.736,.672,-.42]].map(side));
      face('#597784', ...[[.738,.672,-.35],[.582,1.085,-.235],[.578,1.085,.197],[.752,.672,.835]].map(side));
      face('#f48052', ...[[.74,.64,-1.22],[.564,1.137,-.54],[.592,1.13,-.535],[.756,.64,-1.16]].map(side));
      // Lower sill and rear brake intake on the door, both forward of the rear tire.
      face(trim, ...[[.927,.18,-.82],[.922,.18,.84],[.922,.225,.84],[.927,.245,-.82]].map(side));
      face('#343437', ...[[.922,.47,-.81],[.923,.48,-.48],[.924,.51,-.39],[.924,.51,-.79]].map(side));
    }

    // Lamps sit inside the rear fascia and flank the recessed rectangular number plate.
    face(trim, [-.70,.29,-2.096],[.70,.29,-2.096],[.70,.465,-2.096],[-.70,.465,-2.096]);
    face('#d8d1b3', [-.18,.307,-2.103],[.18,.307,-2.103],[.18,.409,-2.103],[-.18,.409,-2.103]);
    for (const s of [-1,1]) {
      face('#fa453f', [s*.27,.345,-2.104],[s*.55,.345,-2.104],[s*.55,.445,-2.104],[s*.27,.445,-2.104]);
      face('#ffa348', [s*.57,.345,-2.104],[s*.68,.345,-2.104],[s*.68,.445,-2.104],[s*.57,.445,-2.104]);
      face('#fff0bc', [s*.42,.323,2.134],[s*.70,.323,2.134],[s*.70,.363,2.134],[s*.42,.363,2.134]);
    }
    face(trim, [-.41,.18,2.136],[.41,.18,2.136],[.37,.263,2.136],[-.37,.263,2.136]);
    // A black louvred engine cover between the rear window and the upright spoiler.
    for (let i = 0; i < 4; i++) {
      const z = -1.73 + i * .092;
      face('#38383a', [-.46,.651,z],[.46,.651,z],[.44,.654,z+.046],[-.44,.654,z+.046]);
    }
    for (const x of [-.54,.54]) {
      face(trim, [x,.59,-1.90],[x,.79,-1.94],[x,.79,-1.80],[x,.62,-1.73]);
    }
    face(shade, [-.87,.765,-1.98],[.87,.765,-1.98],[.87,.81,-1.98],[-.87,.81,-1.98]);
    face(light, [-.87,.81,-1.98],[.87,.81,-1.98],[.83,.77,-1.78],[-.83,.77,-1.78]);

    const wheels = [];
    for (const z of wheelZ) for (const s of [-1,1]) {
      const inside = s * (wheelX - .112), outside = s * (wheelX + .112);
      primitive(12, '#20232a', [
        [inside,wheelY,z],[inside,wheelY+wheelR,z],[inside,wheelY,z+wheelR],
        [outside,wheelY,z],[outside,wheelY+wheelR,z],[outside,wheelY,z-wheelR],
      ]);
      wheels.push([s * wheelX, wheelY, z].map(n => n / scale * 64));
    }
    // The simulation samples torque every 128 rpm and expresses gear ratios in ten-thousandths.
    const torque = Array.from({ length: 64 }, (_, i) => {
      const t = i * 128 / 7250;
      return Math.max(12, 31 + 23 * Math.sin(Math.PI * Math.min(1, t) * .91));
    });
    const spec = {
      wheels, mass: 29, grip: 274, braking: 250, aeroResistance: 27,
      idleRpm: 900, maxRpm: 7250, upshiftRpm: 6700, downshiftRpm: 3500,
      numGears: 5, gearRatio: [0, 32500, 20200, 14700, 11200, 8600],
      torque, surfaceGrip: [0, 270, 192, 106, 157],
    };
    return { id: 'apex', name: 'Apex GT', shape, spec };
  }

  function desertHorizon() {
    const w = 1024, h = 64, img = new ImageData(w, h);
    const sky = [144, 183, 197], haze = [247, 211, 165];
    // Every waveform is periodic over the full panorama so the mountain ranges meet at the seam.
    for (let x = 0; x < w; x++) {
      const a = x * 2 * Math.PI / w, wave = (n, phase = 0) => Math.cos(n * a + phase);
      const distant = 41 - 6 * wave(4) - 4 * wave(9, 1) - 3 * wave(15);
      const mesa = 51 - 10 * Math.min(1, Math.max(0, 3 * wave(3, 1) + wave(8))) - 2 * wave(18);
      const ridge = 56 - 3 * wave(5, 2) - 2 * wave(12) - wave(27);
      for (let y = 0; y < h; y++) {
        const t = Math.min(1, y / 48);
        let rgb = sky.map((c, i) => Math.round(c + (haze[i] - c) * t));
        if ((x - 748) ** 2 + (y - 31) ** 2 < 7 ** 2) rgb = [255, 239, 191];
        if (y >= distant) rgb = [180, 151, 148];
        if (y >= mesa) rgb = [170, 123, 108];
        if (y >= ridge) rgb = [148, 112, 93];
        img.data.set([...rgb, 255], 4 * (y * w + x));
      }
    }
    const unit = rgb => rgb.map(c => c / 255);
    return { img, w, h, sky: unit(sky), ground: unit([190, 160, 115]), water: unit([93, 154, 165]) };
  }

  function makeSprint() {
    const shape = { verts: [], prims: [] };
    const paint = '#23958e', highlight = '#64cdc2', trim = '#28333a', glass = '#506c7a';
    const wheels = [];
    function primitive(type, color, points) {
      const idx = points.map(p => shape.verts.push(p.map(n => n / scale)) - 1);
      shape.prims.push({ type, idx, materials: [color] });
    }
    const face = (color, ...p) => primitive(p.length, color, p);
    // Transverse profiles describe the blunt nose, high cabin and near-vertical tail.
    const profiles = [
      [-1.57, .81, .78, .68, 1.08], [-1.31, .87, .81, .65, 1.39],
      [-.93, .88, .82, .65, 1.43], [.34, .86, .81, .62, 1.40],
      [.92, .85, .79, .76, .83], [1.50, .81, .69, .74, .73], [1.66, .76, .58, .69, .62]
    ];
    function side(p, sign, height) {
      const [z, w, belt, roofW, roofH] = p;
      if (height === 'roof') return [sign * roofW, roofH, z];
      return [sign * w, height === 'belt' ? belt : .25, z];
    }
    for (let i = 1; i < profiles.length; i++) {
      const back = profiles[i - 1], front = profiles[i];
      for (const s of [-1, 1]) {
        face(paint, side(back,s,'sill'), side(front,s,'sill'), side(front,s,'belt'), side(back,s,'belt'));
        const color = i === 1 || i === 3 || i === 4 ? glass : highlight;
        face(color, side(back,s,'belt'), side(front,s,'belt'), side(front,s,'roof'), side(back,s,'roof'));
      }
      face(i === 4 ? '#7496a0' : highlight, side(back,-1,'roof'), side(front,-1,'roof'), side(front,1,'roof'), side(back,1,'roof'));
    }
    for (const [p, color] of [[profiles[0], trim], [profiles.at(-1), paint]]) {
      face(color, side(p,-1,'sill'), side(p,1,'sill'), side(p,1,'belt'), side(p,1,'roof'), side(p,-1,'roof'), side(p,-1,'belt'));
    }
    // Rally stripes, a contrasting belt line, rear lights and a pair of tall headlamps.
    for (const s of [-1, 1]) {
      face('#f4dfa5', [s*.21,.842,.926], [s*.35,.842,.926], [s*.35,.635,1.655], [s*.21,.635,1.655]);
      face(trim, [s*.882,.53,-1.30],[s*.872,.52,.33],[s*.872,.57,.33],[s*.882,.58,-1.30]);
      face('#fbe7b1', [s*.46,.40,1.665],[s*.70,.40,1.665],[s*.70,.56,1.665],[s*.46,.56,1.665]);
      face('#f26758', [s*.52,.55,-1.575],[s*.76,.55,-1.575],[s*.76,.735,-1.575],[s*.52,.735,-1.575]);
    }
    for (const z of [-1.04, 1.02]) for (const s of [-1, 1]) {
      const inner = s * .79, outer = s * .965, y = .275, radius = .32;
      primitive(12, trim, [[inner,y,z],[inner,y+radius,z],[inner,y,z+radius],
        [outer,y,z],[outer,y+radius,z],[outer,y,z-radius]]);
      wheels.push([s * .87, y, z].map(n => n / scale * 64));
    }
    const torque = Array.from({length: 64}, (_, i) => 21 + 17 * Math.sin(Math.PI * Math.min(1, i * 128 / 6400) * .9));
    return { id: 'sprint', name: 'Sprint RS', shape, spec: {
      wheels, mass: 23, grip: 258, braking: 225, aeroResistance: 34,
      idleRpm: 850, maxRpm: 6400, upshiftRpm: 5900, downshiftRpm: 2750,
      numGears: 4, gearRatio: [0, 36000, 22000, 14500, 10100],
      torque, surfaceGrip: [0, 255, 220, 110, 178]
    } };
  }

  function makeFormula() {
    // The F6's separate open-wheel model uses the same hubs, with Z mirrored.
    const wheels = [];
    for (const z of [-1.44, 1.60]) for (const side of [-1, 1]) {
      wheels.push([side * .85, .265, z].map(n => n / scale * 64));
    }
    // The high-revving engine reaches peak torque around 7600 rpm and holds
    // most of it through the last shift. Table spacing matches the road cars.
    const torque = Array.from({ length: 86 }, (_, i) => {
      const revs = i * 128 / 10800;
      return 26 + 30 * Math.sin(Math.PI * Math.min(1, revs) * .71);
    });
    return { id: 'formula', name: 'Vektor F6', spec: {
      wheels, mass: 18.4, grip: 368, braking: 316, aeroResistance: 32,
      idleRpm: 1800, maxRpm: 10800, upshiftRpm: 10050, downshiftRpm: 8400,
      numGears: 6, gearRatio: [0, 38500, 26700, 19800, 15200, 12000, 10000],
      finalDrive: 4.55, sequential: true, shiftTime: .075, tractionControl: true, loadTransfer: true,
      radius: .33, springRate: 68000, damping: 5400, cogHeight: .26, downforce: 2.15,
      torque, surfaceGrip: [0, 298, 176, 90, 124]
    } };
  }

  // Axle Z coordinates, half-track, hub height and tyre radius match the
  // rendered models. Body extents are [front Z, rear Z, half-width, roof].
  // Each torque curve is in Nm at evenly spaced points from zero to redline.
  const vehicles = {
    rally: {
      name: 'Nord Rallye', kg: 1125, hubs: [-1.18, 1.19, .845, .285, .33],
      body: [-1.87, 1.8, .965, 1.435],
      grip: 285, braking: 247, aeroResistance: 35, downforce: .68,
      tractionControl: true, surfaceGrip: [0, 278, 256, 124, 211],
      springRate: 50500, damping: 4600, cogHeight: .41,
      idleRpm: 1050, maxRpm: 7200, upshiftRpm: 6800, downshiftRpm: 3700,
      finalDrive: 4.35, ratios: [3.34, 2.25, 1.64, 1.29, .98],
      torqueNm: [130, 176, 247, 301, 335, 353, 349, 340, 317, 278],
    },
    muscle: {
      name: 'Vektor V8', kg: 1620, hubs: [-1.49, 1.35, .855, .302, .347],
      body: [-2.46, 2.26, 1, 1.265],
      grip: 276, braking: 306, aeroResistance: 36, downforce: .5,
      surfaceGrip: [0, 268, 187, 94, 147],
      springRate: 72000, damping: 6500, cogHeight: .39,
      idleRpm: 780, maxRpm: 6200, upshiftRpm: 5700, downshiftRpm: 3100,
      finalDrive: 3.65, ratios: [2.95, 1.9, 1.28, .94],
      torqueNm: [302, 405, 482, 531, 566, 580, 565, 545, 519, 454],
    },
    turbo: {
      name: 'Vela Turbo', kg: 1310, hubs: [-1.31, 1.34, .878, .279, .324],
      body: [-2.26, 2.14, 1.035, 1.045],
      grip: 315, braking: 310, aeroResistance: 28, downforce: 1.12,
      tractionControl: true, surfaceGrip: [0, 288, 180, 90, 139],
      springRate: 58500, damping: 5400, cogHeight: .32,
      idleRpm: 950, maxRpm: 7800, upshiftRpm: 7350, downshiftRpm: 4200,
      finalDrive: 3.74, ratios: [3.12, 2.11, 1.55, 1.18, .90],
      torqueNm: [185, 218, 257, 314, 431, 517, 548, 532, 493, 424],
    },
    roadster: {
      name: 'Lido S', kg: 925, hubs: [-1.21, 1.13, .762, .259, .304],
      body: [-1.905, 1.865, .887, 1.13],
      grip: 269, braking: 210, aeroResistance: 30, downforce: .48,
      tractionControl: true, surfaceGrip: [0, 274, 200, 105, 163],
      springRate: 41500, damping: 3800, cogHeight: .34,
      idleRpm: 900, maxRpm: 7400, upshiftRpm: 7000, downshiftRpm: 3900,
      finalDrive: 4.3, ratios: [3.61, 2.32, 1.66, 1.29, .97],
      torqueNm: [98, 127, 141, 156, 169, 186, 197, 201, 192, 172],
    },
    prototype: {
      name: 'Orion P1', kg: 925, hubs: [-1.46, 1.37, .851, .294, .339],
      body: [-2.34, 2.39, 1.02, 1.015],
      grip: 356, braking: 330, aeroResistance: 31, downforce: 2.45,
      tractionControl: true, loadTransfer: true, surfaceGrip: [0, 298, 173, 86, 124],
      springRate: 54000, damping: 4700, cogHeight: .25,
      idleRpm: 1500, maxRpm: 9400, upshiftRpm: 8900, downshiftRpm: 7300,
      finalDrive: 4.05, ratios: [3.64, 2.52, 1.88, 1.46, 1.18, .99],
      sequential: true, shiftTime: .065,
      torqueNm: [220, 297, 379, 455, 521, 577, 619, 634, 609, 535],
    },
  };

  function makeVehicle(id) {
    const { name, kg, hubs, ratios, torqueNm, ...spec } = vehicles[id];
    const [front, rear, halfTrack, hub, radius] = hubs;
    const wheels = [];
    for (const z of [-rear, -front]) for (const side of [-1, 1]) {
      wheels.push([side * halfTrack, hub, z].map(n => n / scale * 64));
    }
    // Convert physical values to the shared simulator's units and sample
    // torque at 128 rpm intervals, with a final sample past the rev limiter.
    const torque = Array.from({ length: Math.ceil(spec.maxRpm / 128) + 2 }, (_, i) => {
      const sample = Math.min(1, i * 128 / spec.maxRpm) * (torqueNm.length - 1);
      const lo = Math.floor(sample), hi = Math.ceil(sample);
      return (torqueNm[lo] + (torqueNm[hi] - torqueNm[lo]) * (sample - lo)) / 7.8;
    });
    return { id, name, spec: {
      ...spec, wheels, radius, torque, mass: kg * 33 / 1450,
      body: spec.body.slice(), surfaceGrip: spec.surfaceGrip.slice(),
      numGears: ratios.length, gearRatio: [0, ...ratios.map(r => Math.round(r * 10000))],
    } };
  }

  class StuntExAssets extends root.StuntsAssets {
    load(track = root.StuntExTrack) {
      this.geoCache = new Map();
      this.track = track;
      this.shapes = track.shapes;
      this.horizon = desertHorizon();
      return this;
    }
    loadTrack() { return this.track; }
    loadCar(id) {
      if (id === 'formula') return makeFormula();
      if (Object.hasOwn(vehicles, id)) return makeVehicle(id);
      return id === 'sprint' ? makeSprint() : makeCar();
    }
    loadHorizon() { return this.horizon; }
    loadDash() { return null; }
    // Road markings share edges with the asphalt, and body trim has its own depth.
    geometry(shape, paint, options) {
      return super.geometry(shape, paint, { ...options, lift: 0 });
    }
    color(value) { return new root.THREE.Color(value).toArray(); }
  }
  root.StuntExAssets = StuntExAssets;
})(window);
