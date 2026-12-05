// Trackside models for Kupfergrat. Dimensions are metres; the shape format uses
// left-handed track units and the renderer places each model relative to its origin.
'use strict';
globalThis.StuntExScenery = function (shapes, placements, path) {
  const scale = 1 / StuntsPhysics.SCALE;

  function model(name) {
    const shape = shapes[name] = { verts: [], prims: [] };
    function face(points, color) {
      const indices = points.map(([x, y, z]) => shape.verts.push([x * scale, y * scale, z * scale]) - 1);
      shape.prims.push({ type: points.length, idx: indices, materials: [color] });
    }
    function box(x, y, z, width, height, depth, color, side = color) {
      const l = x - width / 2, r = x + width / 2;
      const f = z - depth / 2, b = z + depth / 2, t = y + height;
      face([[l,y,f],[r,y,f],[r,t,f],[l,t,f]], color);
      face([[r,y,b],[l,y,b],[l,t,b],[r,t,b]], color);
      face([[l,y,b],[l,y,f],[l,t,f],[l,t,b]], side);
      face([[r,y,f],[r,y,b],[r,t,b],[r,t,f]], side);
      face([[l,t,f],[r,t,f],[r,t,b],[l,t,b]], color);
    }
    return { face, box };
  }

  function place(name, x, z, rotation = 0) {
    placements.push({ shape: name, x: x * scale, y: 0, z: z * scale, rot: rotation, paint: 0, kind: 'fence' });
  }

  const gantry = model('starting-arch');
  for (const x of [-9.7, 9.7]) {
    gantry.box(x, 0, 0, 1.1, .6, 1.7, '#c6b491', '#937d65');
    gantry.box(x, .6, 0, .48, 5.2, .8, '#d98243', '#8e4a32');
  }
  gantry.box(0, 5.35, 0, 20.25, 1.4, .87, '#51434a', '#2e323a');
  for (let column = 0; column < 26; column++) {
    for (let row = 0; row < 2; row++) {
      const x = (column - 13) * .70, y = 5.67 + row * .41;
      gantry.face([[x,y,-.46],[x+.70,y,-.46],[x+.70,y+.41,-.46],[x,y+.41,-.46]],
        (column + row) % 2 ? '#37353b' : '#fcf2d5');
    }
  }
  const stand = model('terrace');
  const seats = ['#d5a976', '#cb7147', '#d2a470', '#c77249'];
  for (let tier = 0; tier < seats.length; tier++) {
    stand.box(tier * 1.25, 0, 0, 1.25, .6 + .65 * tier, 19, '#977c6b', '#645761');
    stand.box(tier * 1.25, .6 + .65 * tier, 0, 1.25, .16, 19.2, seats[tier]);
  }
  for (const z of [-8.8, 0, 8.8]) stand.box(4.2, 0, z, .22, 5.6, .22, '#565361');
  stand.box(2.0, 5.55, 0, 5.1, .28, 20, '#ead2a2', '#a76443');

  function tint(rgb, factor) {
    return '#' + rgb.map(c => Math.round(Math.min(255, c * factor)).toString(16).padStart(2, '0')).join('');
  }

  // Bedding planes stay continuous around the bluff. Narrow overhangs cast warmer,
  // darker bands, while vertical fractures break individual faces at different depths.
  function mesa(name, radius, height, phase) {
    const rock = model(name);
    const sandstone = [184, 119, 87], shale = [150, 88, 68], silt = [213, 160, 113], top = [227, 181, 133];
    const beds = [
      [0, 1.10, sandstone], [.11, .87, sandstone], [.23, .79, shale], [.255, .84, silt],
      [.295, .80, sandstone], [.43, .76, sandstone], [.49, .69, shale], [.515, .72, silt],
      [.55, .70, sandstone], [.72, .62, shale], [.74, .66, silt], [.775, .63, sandstone],
      [.90, .60, sandstone], [.965, .56, silt], [1, .50, top],
    ];
    const sides = 23;
    const angles = Array.from({length: sides}, (_, i) => phase + (i + .17 * Math.sin(4.31 * i + phase)) * 2 * Math.PI / sides);
    const rings = beds.map(([y, factor], tier) => angles.map(a => {
      const ridge = 1 + .20 * Math.sin(3 * a + phase) + .11 * Math.cos(5 * a - phase);
      const notch = .17 * Math.max(0, Math.cos(6 * a + phase * 3 + .9 * y)) ** 4;
      const ledge = [3, 7, 10].includes(tier) ? .035 * Math.sin(3 * a + 8 * y + phase) : 0;
      const r = radius * (factor + ledge) * (ridge - notch + .047 * Math.sin(7 * a + y * 4));
      const slope = .057 * Math.sin(a + phase) + .024 * Math.cos(3 * a + y);
      const crownNotch = Math.max(0, y - .78) * Math.max(0, Math.cos(3 * a + phase)) * .34;
      return [r * Math.cos(a) + radius * y * .16, height * (y - crownNotch + Math.min(y * 6, 1) * slope), r * Math.sin(a) * .77];
    }));
    for (let tier = 0; tier < beds.length - 1; tier++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides, a = angles[i];
        const exposure = .93 + .14 * Math.cos(a + phase + .6) + .04 * Math.sin(3 * a + .17 * tier);
        const palette = beds[tier][2];
        const low = rings[tier], high = rings[tier + 1];
        rock.face([low[i], low[j], high[j]], tint(palette, exposure));
        rock.face([low[i], high[j], high[i]], tint(palette, exposure + .025 * Math.sin(i + tier)));
      }
    }
    const rim = rings.at(-1), crown = [radius * .13, height * 1.012, radius * .06];
    rim.forEach((v, i) => rock.face([v, rim[(i + 1) % sides], crown], tint(top, .98 + .035 * Math.cos(angles[i]))));
    // Two attached buttresses taper at different heights and interrupt the bedding.
    for (const [angle, tall] of [[phase + .3, .64], [phase + 2.8, .38]]) {
      const cx = radius * .68 * Math.cos(angle), cz = radius * .54 * Math.sin(angle);
      const profiles = [[0, .48], [.20, .33], [.56, .26], [.83, .21], [1, .14]];
      const ribs = profiles.map(([y, w]) => Array.from({length: 9}, (_, i) => {
        const a = angle + i * Math.PI * 2 / 9;
        const r = radius * w * (1 + .21 * Math.sin(4 * a + phase));
        return [cx + r * Math.cos(a), height * tall * y * (1 + .065 * Math.cos(2 * a)), cz + .77 * r * Math.sin(a)];
      }));
      for (let k = 0; k < ribs.length - 1; k++) for (let i = 0; i < 9; i++) {
        const j = (i + 1) % 9;
        rock.face([ribs[k][i], ribs[k][j], ribs[k+1][j], ribs[k+1][i]],
          tint(k === 3 ? silt : sandstone, .91 + .14 * Math.cos(angle + i * Math.PI * 2 / 9)));
      }
      rock.face(ribs.at(-1), tint(silt, .99));
    }
  }
  mesa('sandstone-stack', 13, 24, .12);
  mesa('sandstone-bluff', 28, 17, .49);

  const [x, , worldZ] = path[0], z = -worldZ;
  place('starting-arch', x, z);
  place('terrace', x + 17, z + 29);
  place('terrace', x + 17, z + 52);
  for (const [dx, dz, shape, rotation] of [
    [-39, 68, 'sandstone-stack', 12], [-66, 94, 'sandstone-bluff', 53],
    [61, 190, 'sandstone-bluff', 0], [83, 203, 'sandstone-stack', 0],
    [144, 328, 'sandstone-bluff', 193], [176, 339, 'sandstone-stack', 115],
    [288, 80, 'sandstone-stack', 23], [275, -34, 'sandstone-bluff', 201],
    [109, -97, 'sandstone-stack', 152], [85, -98, 'sandstone-bluff', 92],
  ]) place(shape, x + dx, z + dz, rotation);

  // Gravel and saltbush share one mesh for the whole course. All dimensions below
  // are metres relative to the starting arch; the foliage never enters the road.
  const shoulder = model('shoulder-details');
  let seed = 71945;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function stone(cx, cz, size) {
    const phase = random() * Math.PI * 2, base = [], rim = [];
    for (let i = 0; i < 6; i++) {
      const a = phase + i * Math.PI / 3, radius = size * (.75 + random() * .28);
      const dx = radius * Math.cos(a), dz = radius * Math.sin(a) * .72;
      base.push([cx + dx, -.04, cz + dz]);
      rim.push([cx + dx * .68, size * (.35 + random() * .28), cz + dz * .68]);
    }
    const color = random() < .5 ? [159, 121, 93] : [182, 146, 104];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      shoulder.face([base[i], base[j], rim[j], rim[i]], tint(color, .90 + .12 * Math.cos(phase + i)));
      shoulder.face([rim[i], rim[j], [cx + size * .12, size * .56, cz]], tint(color, 1.03 + .03 * Math.cos(phase + i)));
    }
  }
  function shrub(cx, cz, size) {
    const phase = random() * 2 * Math.PI;
    for (let i = 0; i < 7; i++) {
      const a = phase + i * 2.4, dx = Math.cos(a), dz = Math.sin(a);
      const reach = size * (.35 + random() * .55), h = size * (.35 + random() * .5);
      const knee = [cx + dx * reach * .28, h * .53, cz + dz * reach * .28];
      const tip = [cx + dx * reach, h, cz + dz * reach];
      const tw = size * .035, leaf = size * .13;
      shoulder.face([[cx - dz * tw, 0, cz + dx * tw], [cx + dz * tw, 0, cz - dx * tw], knee], '#705f46');
      shoulder.face([[knee[0] - dz * tw, knee[1], knee[2] + dx * tw], [knee[0] + dz * tw, knee[1], knee[2] - dx * tw], tip], '#786d4d');
      const mid = [(knee[0] + tip[0]) / 2, h * .75, (knee[2] + tip[2]) / 2];
      const color = i % 2 ? '#88875b' : '#9d9366';
      for (const side of [-1, 1]) {
        shoulder.face([mid, [tip[0] - dx * leaf, h - leaf * .3, tip[2] - dz * leaf],
          [mid[0] + side * dz * leaf, h + leaf * .7, mid[2] - side * dx * leaf]], color);
      }
    }
  }
  for (let i = 4; i < path.length; i += 6 + Math.floor(random() * 6)) {
    const p = path[i], q = path[(i + 1) % path.length];
    const dx = q[0] - p[0], dz = -(q[2] - p[2]), len = Math.hypot(dx, dz) || 1;
    const side = i < 24 ? -1 : random() < .5 ? -1 : 1;
    const offset = side * (13 + random() * 5);
    const cx = p[0] - x + offset * dz / len, cz = -p[2] - z - offset * dx / len;
    stone(cx, cz, .32 + random() * .55);
    stone(cx + dx / len * 1.2, cz + dz / len * 1.2, .15 + random() * .25);
    if (random() < .65) shrub(cx + dx / len * 2.6, cz + dz / len * 2.6, .65 + random() * .55);
  }
  place('shoulder-details', x, z);
};
