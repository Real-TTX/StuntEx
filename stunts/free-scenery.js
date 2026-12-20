// Trackside models for the circuits. Dimensions are metres; the shape format uses
// left-handed track units and the renderer places each model relative to its origin.
'use strict';
globalThis.StuntExScenery = function (shapes, placements, path, id, points) {
  const scale = 1 / StuntsPhysics.SCALE;
  const pass = id === 'sonnenpass', runway = id === 'flugfeld', coast = id === 'nordkap';
  const foundry = id === 'hochofen';
  const accent = foundry ? '#ffc02d' : pass ? '#16827b' : runway ? '#eb8228' : coast ? '#2184bd' : '#dc4833';
  const dark = '#26323d', ivory = '#fff5db';
  let seed = 71945;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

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
    // Octagonal poles, lamp housings and spectators share the enclosing model's draw call.
    function column(x, y, z, bottom, top, height, color, sides = 8) {
      const ring = (radius, h) => Array.from({ length: sides }, (_, i) => {
        const a = i * 2 * Math.PI / sides;
        return [x + radius * Math.cos(a), h, z + radius * Math.sin(a)];
      });
      const base = ring(bottom, y), cap = ring(top, y + height);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (top) face([base[i], base[j], cap[j], cap[i]], color);
        else face([base[i], base[j], cap[i]], color);
      }
      if (top) face(cap, color);
    }
    return { face, box, column };
  }

  function place(name, x, z, rotation = 0, height = 0) {
    placements.push({ shape: name, x: x * scale, y: height * scale, z: z * scale, rot: rotation, paint: 0, kind: 'fence' });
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
  const shirts = ['#546688', '#f4c769', '#ce4d42', '#298d82', '#f0d7b4', '#453846', '#6a819b'];
  for (let tier = 0; tier < 4; tier++) {
    const x = tier * 1.15, y = .56 + .7 * tier;
    stand.box(x, 0, 0, 1.15, y, 19, '#8e8482', '#4c4a4b');
    stand.box(x, y, 0, 1.15, .12, 19.2, '#c6c1ab');
    for (let seat = 0; seat < 22; seat++) {
      const z = (seat - 10.5) * .83;
      stand.box(x + .24, y + .14, z, .45, .4, .58, accent);
      if (random() < .18) continue;
      const shoulders = y + .86 + random() * .18;
      const shirt = shirts[Math.floor(random() * shirts.length)];
      const skin = random() > .5 ? '#d79768' : '#9d624b';
      stand.box(x - .19, y + .34, z, .43, .22, .37, '#333f56');
      stand.box(x, y + .52, z, .33, shoulders - y - .38, .47, shirt);
      stand.column(x - .03, shoulders + .14, z, .12, .16, .26, skin, 5);
      stand.column(x - .03, shoulders + .33, z, .17, .11, .13, random() > .4 ? '#3d332f' : ivory, 5);
      if (random() < .16) stand.box(x - .06, shoulders - .03, z + .22, .09, .55, .1, skin);
    }
  }
  for (const z of [-8.8, 0, 8.8]) {
    stand.box(4.2, 0, z, .24, 5.85, .24, dark);
    stand.box(1.7, 5.55, z, 5.1, .23, .26, dark);
  }
  stand.box(1.7, 5.76, 0, 5.8, .26, 20, '#ead2a2', '#a76443');
  stand.box(-1.18, 5.39, 0, .14, .61, 20, accent);
  const pits = model('pit-wall');
  pits.box(0, 0, 0, 10, 4.65, 27, '#b1aca4', '#817f79');
  pits.box(0, 4.65, 0, 10.6, .35, 27.5, dark);
  pits.box(-1, 5, 0, 8, 2.95, 24.7, '#c2b9a2');
  pits.box(-1, 5.7, 0, 8.08, 1.75, 24.78, '#395364', '#45616d');
  pits.box(-1, 7.95, 0, 9.4, .3, 26, accent);
  for (let j = -4; j <= 4; j++) pits.box(3.08, 5.62, j * 2.92, .17, 1.88, .14, '#d7cdb5');
  for (let bay = -2; bay <= 2; bay++) {
    const z = bay * 5.25;
    pits.box(5.04, .03, z, .07, 3.86, 4.95, '#23262e');
    pits.box(5.13, 3.84, z, .27, .61, 5.06, accent);
    for (let k = 0; k < 5; k++) pits.box(5.12, 2.4 + k * .27, z, .12, .24, 4.83, '#8f999b');
    pits.box(5.58, 0, z + 1.8, 1.17, .93, .71, accent);
    for (let j = 0; j < 3; j++) pits.column(5.8, .22 * j, z - 1.8, .43, .43, .205, '#292932');
  }
  pits.box(-3, 8, -8, .13, 5.3, .13, dark);
  pits.box(-3, 13.27, -8, .25, .28, .25, accent);

  // The illuminated timing bridge stands beyond the grid, leaving the forward sight line clear.
  const gate = model('timing-bridge');
  gate.box(0, 5.9, 0, 20.6, 2.16, 1.45, dark);
  gate.box(0, 5.82, 0, 21, .14, 1.7, ivory);
  gate.box(0, 8, 0, 21, .25, 1.7, accent);
  for (const side of [-1, 1]) {
    const x = side * 9.65;
    gate.box(x, 0, 0, 1.42, 1.05, 2, '#ccc4a8');
    for (const z of [-.54, .54]) {
      for (const offset of [-.44, .44]) gate.box(x + offset, 1.02, z, .17, 4.92, .18, dark);
      for (let i = 0; i < 6; i++) {
        const y = 1.04 + .8 * i, width = i % 2 ? .4 : -.4;
        gate.face([[x-width,y,z],[x-width,y+.19,z],[x+width,y+.83,z],[x+width,y+.64,z]], '#bcc2bf');
      }
    }
    for (let i = 0; i < 3; i++) gate.box(x, 1.2 + i * .42, 0, 1.08, .39, 1.35, i === 1 ? ivory : accent);
    for (let i = 0; i < 6; i++) {
      const bx = side * (6.32 + .63 * i);
      for (let j = 0; j < 3; j++) gate.box(bx, 6.03 + j * .63, -.765, .64, .635, .095, (i+j)%2 ? ivory : dark);
    }
  }
  const flag = model('flag');
  flag.column(0, 0, 0, .092, .053, 6.8, '#bfc3ad', 5);
  for (let i = 0; i < 4; i++) {
    const a = i * .37, b = a + .37, z = t => Math.sin(4 * t) * .21 + t * .25;
    flag.face([[a,3.8,z(a)],[b,3.8+b*.3,z(b)],[b,6.65-b*.23,z(b)],[a,6.65-a*.23,z(a)]],
      i === 2 ? ivory : accent);
  }
  const floodlight = model('floodlight');
  floodlight.column(0, 0, 0, .22, .12, 11.6, '#545457');
  floodlight.box(0, 10.72, 0, 3.7, 1.9, .35, dark);
  for (let i = -2; i <= 2; i++) {
    for (const y of [10.87, 11.71]) floodlight.box(i * .7, y, -.21, .62, .7, .14, '#ffefc0');
  }
  function tint(rgb, factor) {
    return '#' + rgb.map(c => Math.round(Math.min(255, c * factor)).toString(16).padStart(2, '0')).join('');
  }

  // Bedding planes stay continuous around the bluff. Narrow overhangs cast warmer,
  // darker bands, while vertical fractures break individual faces at different depths.
  function mesa(name, radius, height, phase) {
    const rock = model(name);
    const sandstone = pass || coast ? [129, 125, 117] : [184, 119, 87];
    const shale = pass || coast ? [102, 99, 99] : [150, 88, 68];
    const silt = pass || coast ? [163, 165, 159] : [213, 160, 113];
    const top = pass || coast ? [101, 135, 85] : [227, 181, 133];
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
  const [x, , worldZ] = path[0], z = -worldZ;
  place('starting-arch', x, z);
  if (!foundry) place('timing-bridge', x, z + 36);
  place('terrace', x + 16, z + 22);
  place('terrace', x + 16, z + 44);
  place('pit-wall', x - 20, z + 29);
  place('floodlight', x - 12, z + 51, 52);
  place('floodlight', x + 22, z + 56, -88);
  for (const offset of [14, 24, 45, 59, 71]) {
    place('flag', x + 11.6, z + offset, -38);
    place('flag', x - 11.6, z + offset, 460);
  }

  if (foundry) {
    steelworks();
  } else if (coast) {
    const stone = '#738489', red = '#df4938', lamp = '#ffe299';
    const shore = model('islands');
    // The main headland carries the grid and the return leg. Small skerries break up the horizon.
    function island(cx, cz, rx, rz, height, cap, rugged = false) {
      const count = 24;
      const outline = Array.from({ length: count }, (_, i) => {
        const a = i * Math.PI * 2 / count, radius = .94 + .14 * random();
        return [rx * radius * Math.cos(a), rz * radius * Math.sin(a)];
      });
      const ring = (w, h) => outline.map(([u, v]) => [cx + w * u, h, cz + w * v]);
      const rings = [ring(1.16,-.6), ring(1.11,-.086), ring(1.06,-.061), ring(1,height)];
      if (rugged) {
        rings[3] = ring(.91, height * .74);
        rings.push(ring(.87,height * .81),ring(.81,height));
        for (let k = 0; k < count; k++) {
          const dy = height * (.15 * Math.cos(k * Math.PI / 4) + .09 * Math.sin(k * 1.57));
          for (const tier of [3,4,5]) rings[tier][k][1] += dy;
        }
      }
      const rim = rings.at(-1);
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        const side = i % 3 ? '#7c8784' : '#646f72';
        const colors = [ivory,'#d7c79f',height > 0 ? side : '#afa985','#b6ad93','#7b896f'];
        for (let k = 0; k < rings.length - 1; k++) {
          const a = rings[k], b = rings[k+1];
          shore.face([a[i],a[j],b[j],b[i]], colors[k]);
        }
        shore.face([[cx,height,cz],rim[i],rim[j]], cap);
      }
      if (rugged) {
        for (const [dx,dz] of [[-12,-6],[2,1],[14,-7]]) {
          const u = cx + dx, v = cz + dz, eave = height + 5.3;
          shore.box(u,height - 2,v,9,7.3,7,ivory,'#cec6b6');
          for (const sign of [-1,1]) {
            const edge = v + 3.9 * sign;
            shore.face([[u-5,eave,edge],[u+5,eave,edge],[u+5,eave+3,v],[u-5,eave+3,v]], '#aa4b35');
            const gable = u + 4.5 * sign;
            shore.face([[gable,eave,v-3.5],[gable,eave,v+3.5],[gable,eave+3,v]], ivory);
          }
          for (const offset of [-2.4,2.4]) shore.box(u+offset,height+1.6,v,1.35,2.21,7.12,dark);
          shore.box(u+2.7,eave,v,.89,4.35,.9,stone);
        }
      }
    }
    island(136, 21, 223, 149, -.046, '#93a772');
    island(61, 260, 74, 82, 2, '#749465');
    island(-32, 164, 17, 16, 2.4, '#a0af76');
    island(300, 437, 22, 24, 2.4, '#a0af76');
    for (const [u,v] of [[-156,348],[64,593],[292,660],[463,394],[390,162],[71,332],[-148,115]]) {
      island(u,v,38 + random()*30,29 + random()*37,5 + random()*10,'#719164',true);
    }
    place('islands', x, z);

    const lighthouse = model('lighthouse');
    lighthouse.column(0,2.4,0,9,7,3,stone);
    for (let tier = 0; tier < 5; tier++) {
      const radius = 5.85 - tier * .51;
      lighthouse.column(0,5.4+tier*6,0,radius,radius-.51,6,tier % 2 ? red : ivory,10);
      for (const side of [-1,1]) {
        lighthouse.box(0,7+tier*6,side*(radius-.24),1.04,2,.56,dark);
        lighthouse.box(side*(radius-.24),7+tier*6,0,.56,2,1.04,dark);
      }
    }
    lighthouse.column(0,35.4,0,3.55,5,1.45,dark,10);
    lighthouse.column(0,36.85,0,5,5,.62,red,10);
    lighthouse.column(0,37.47,0,3,3,5,lamp,10);
    lighthouse.column(0,42.47,0,4,.63,2.9,red,10);
    lighthouse.column(0,45.37,0,.22,.11,3.48,dark);
    for (let k = 0; k < 10; k++) {
      const a = Math.PI * k / 5;
      lighthouse.column(3*Math.sin(a),37.47,3*Math.cos(a),.16,.16,5,dark,5);
    }
    place('lighthouse', x - 32, z + 164);
    place('lighthouse', x + 300, z + 437);
    const boat = model('sailboat');
    for (const side of [-1,1]) {
      boat.face([[-8,-.25,side],[8,-.25,side],[10,2,side*1.35],[-9,2,side*1.35]], ivory);
      boat.face([[-8.75,1,1.36*side],[9,1,1.36*side],[9.4,1.46,1.36*side],[-8.9,1.46,1.36*side]], accent);
    }
    boat.box(-1.7,1.7,0,6.12,1.62,2.75,ivory);
    boat.column(0,1.3,0,.18,.1,19,dark);
    boat.face([[-8,4,0],[-.4,4,0],[-.4,20,0]], ivory);
    boat.face([[9.5,2.5,0],[.5,4,0],[.5,17.4,0]], '#e55c3b');
    boat.face([[-6,8,.015],[-.4,8,.015],[-.4,9,.015],[-5.5,9,.015]], accent);
    for (const [u,v,a] of [[-57,288,94],[-17,479,306],[190,548,38],[343,290,-99],[233,214,178],[61,178,45]]) {
      place('sailboat', x + u, z + v, a);
    }

    // Fishing cutters shelter in the inlet behind the line of channel buoys.
    const cutter = model('fishing-cutter');
    const blue = '#1e506b', wood = '#c0915a';
    const hull = [[-10,2.22,2.33],[-6,3.38,2.14],[4,3.3,2.34],[9,1.96,2.8],[11,0,3.58]];
    for (let k=1; k<hull.length; k++) {
      const [a,b,h] = hull[k-1], [c,d,r] = hull[k];
      for (const s of [-1,1]) {
        cutter.face([[a,-.25,s*b*.61],[c,-.25,s*d*.61],[c,r,s*d],[a,h,s*b]],blue);
        cutter.face([[a,h,s*b],[c,r,s*d],[c,r+.35,s*d],[a,h+.35,s*b]],ivory);
      }
      const deck = [[a,h,-b],[a,h,b],[c,r,d]];
      if (d) deck.push([c,r,-d]);
      cutter.face(deck,wood);
    }
    cutter.box(-10,0,0,.15,2.54,4.52,blue);
    cutter.box(2,2,0,6.35,1.78,4.51,ivory);
    cutter.box(2,3.78,0,6.2,1.56,4.33,'#364a5c');
    cutter.box(2,5.34,0,7,.37,4.78,red);
    cutter.column(-4.52,2,0,.19,.09,10.64,ivory);
    cutter.box(-4.52,10,0,.25,.25,8,red);
    for (const s of [-1,1]) {
      for (const dx of [0,2,4]) cutter.box(dx,3.78,2.2*s,.16,1.56,.19,ivory);
      cutter.face([[-8,2.4,s*2.52],[-7.88,2.4,s*2.52],[-4.45,10,s*4],[-4.57,10,s*4]],dark);
    }
    cutter.box(2,5.71,0,.1,2.16,.11,blue);
    cutter.box(2,7.87,0,2.41,.4,.7,ivory);
    place('fishing-cutter', x-36,z+377,168);
    place('fishing-cutter', x+167,z+440,-65);
    const channel = model('channel-marks');
    for (const [u,v,s] of [[-22,198,1],[-19,336,1],[-18,410,1],[23,420,-1],
      [98,505,1],[98,458,-1],[177,505,1],[177,458,-1],[139,311,1],[198,285,-1]]) {
      const paint = s>0 ? red : '#1c977c';
      channel.column(u,-.28,v,1.92,1.52,1.22,paint);
      channel.column(u,.94,v,1.52,.62,.47,ivory);
      channel.column(u,1.41,v,.62,.34,2.4,paint);
      channel.column(u,3.81,v,.55,.55,.57,lamp,6);
      channel.column(u,4.38,v,.82,0,.87,paint,6);
    }
    place('channel-marks',x,z);

    // Open-sided gallery on the first viaduct. Make the roof and ocean-facing columns
    // a separate mesh so spectator cameras outside can see through the structure.
    const gallery = model('rock-gallery');
    gallery.box(10.8,1.75,258,3.4,20.2,90,'#696e72','#56616b');
    gallery.box(.8,21,258,23.2,2.85,91,'#b3b8b2',stone);
    gallery.face([[-10.8,21,212.5],[-10.8,21,303.5],[12.4,21,303.5],[12.4,21,212.5]], '#454f5e');
    for (let bay = 0; bay <= 10; bay++) {
      const u = 213 + 9 * bay;
      for (const side of [-1,1]) {
        const px = side*9.38;
        gallery.box(px,1,u,1.37,19.99,1.44,'#adb4b5','#828e96');
        gallery.box(px,11.75,u,1.53,1.68,1.55,accent);
        gallery.box(px,13.43,u,1.53,.39,1.55,ivory);
        gallery.box(side*6.93,19.94,u,.44,.49,2.95,lamp);
        gallery.face([[px,17.1,u],[px,20.46,u],[side*5.91,20.46,u]], '#8b969c');
      }
      gallery.box(0,20.39,u,20,.61,1.44,stone);
      gallery.face([[-10,20.39,u-.72],[10,20.39,u-.72],[10,20.39,u+.72],[-10,20.39,u+.72]], '#78858b');
    }
    gallery.box(0,21.82,212.28,23.27,.87,.61,accent);
    mesa('chalk-cliff', 26, 34, .57);
    for (let bay = 0; bay < 5; bay++) {
      const u = 221 + bay * 18;
      gallery.column(34,2,u,23,12,22 + random()*16,stone,8);
      gallery.column(10.2,23.85,u,14,7,1.5 + random()*4,'#71876b',8);
      if (bay % 2 === 0) place('chalk-cliff', x + 47, z + u, bay * 108, 2);
    }
    place('rock-gallery', x, z);
  } else if (runway) {
    const hangar = model('hangar');
    hangar.box(0, 0, 0, 28, 12, 39, '#bcc2c4', '#dad9c5');
    for (const side of [-1, 1]) {
      const fx = side * 14.1;
      hangar.face([[fx,12,-19.5],[fx,12,19.5],[fx,16,0]], '#c7cac9');
      hangar.box(fx, 0, 0, .3, 10.1, 32, '#434c51');
      for (let i = -4; i <= 4; i++) {
        hangar.box(fx * 1.014, 0, i * 3.67, .21, 10, .22, '#868a8b');
        hangar.box(fx * 1.014, 6.7, i * 3.67, .24, 1.65, 3.25, '#6d8690');
      }
      hangar.face([[-15,11.9,20 * side],[15,11.9,20 * side],[15,16.3,0],[-15,16.3,0]], '#879497');
    }
    hangar.box(0, 10.65, 0, 28.9, .88, 39.5, accent);
    for (const distance of [111, 176, 245]) place('hangar', x - 40, z + distance);

    // Parked low-wing sport planes on the apron, with a glazed canopy and striped wingtips.
    const plane = model('sport-plane');
    const red = '#d94531', glass = '#477283';
    const fuselage = [[-4,.14],[-1.3,.52],[1.2,.6],[2.65,.45],[2.94,.1]];
    const section = ([u, r]) => Array.from({ length: 10 }, (_, i) =>
      [u,1.34 + Math.sin(i * Math.PI / 5) * r,Math.cos(i * Math.PI / 5) * r]);
    for (let k = 1; k < fuselage.length; k++) {
      const a = section(fuselage[k-1]), b = section(fuselage[k]);
      for (let i = 0; i < 10; i++) {
        const j = (i+1) % 10;
        plane.face([a[i],a[j],b[j],b[i]], k === 4 || i === 0 || i === 4 ? red : ivory);
      }
    }
    plane.face([[-4,1.4,0],[-4.25,2.95,0],[-3.67,2.95,0],[-2.64,1.4,0]], red);
    plane.box(-3.52,1.38,0,1.02,.08,3.8,ivory);
    plane.box(2.71,0,0,.065,2.72,.1,dark);
    plane.face([[.77,2.43,-.43],[.77,2.43,.43],[1.64,1.46,.43],[1.64,1.46,-.43]], glass);
    plane.face([[-.65,2.43,.43],[-.65,2.43,-.43],[-1.8,1.46,-.43],[-1.8,1.46,.43]], glass);
    for (const side of [-1,1]) {
      const outer = 5.85 * side, v = side * .43;
      plane.face([[-1.8,1.46,v],[-.65,2.43,v],[.77,2.43,v],[1.64,1.46,v]], glass);
      plane.face([[-.84,1,0],[1.29,1,0],[.9,1.38,outer],[-.19,1.38,outer]], ivory);
      plane.face([[1.29,1,0],[1.29,.87,0],[.9,1.29,outer],[.9,1.38,outer]], red);
      plane.box(.35,1.33,outer,1.1,.09,.65,red);
      plane.box(.52,.3,side * 1.21,.09,.69,.1,dark);
      plane.column(.52,0,side * 1.21,.25,.25,.39,dark);
      plane.box(0,1.69,v * 1.02,.08,.74,.07,ivory);
    }
    plane.box(.06,2.42,0,1.43,.07,.92,ivory);
    plane.box(-3.3,.23,0,.07,1.09,.07,dark);
    plane.column(-3.3,0,0,.18,.18,.26,dark);
    place('sport-plane', x - 19, z + 108, -64);
    place('sport-plane', x - 19, z + 187, 80);
    place('sport-plane', x + 23, z + 237, 426);

    const tower = model('tower');
    tower.box(0, 0, 0, 7.8, 24, 8, '#d6d4c3', '#a7aaa6');
    tower.box(0, 22.8, 0, 12, 1.5, 12, dark);
    tower.box(0, 24.3, 0, 10.8, 4.65, 10.8, '#486170');
    tower.box(0, 28.95, 0, 12.2, 1, 12.2, '#ddd7bc');
    for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
      tower.box(i * 2.67, 24.3, side * 5.41, .15, 4.7, .14, dark);
      tower.box(side * 5.41, 24.3, i * 2.67, .15, 4.7, .14, dark);
    }
    tower.column(0, 29.95, 0, 2.4, 1.7, 2.5, ivory);
    tower.column(0, 32, 0, .2, .06, 7, dark);
    tower.column(0, 39, 0, .29, .29, .38, accent);
    for (let i = 0; i < 3; i++) tower.box(0, 15 + i * 2.75, 0, 7.95, 1.36, 8.15, accent);
    place('tower', x + 43, z + 149);
    const wind = model('windsock');
    wind.column(0, 0, 0, .12, .078, 8, dark, 6);
    for (let i = 0; i < 6; i++) {
      const ring = k => Array.from({length: 8}, (_, j) =>
        [k * .78, 8 - k * .2 + (.75 - k * .066) * Math.sin(j * Math.PI / 4), (.75 - k * .066) * Math.cos(j * Math.PI / 4)]);
      const a = ring(i), b = ring(i + 1);
      for (let j = 0; j < 8; j++) wind.face([a[j], b[j], b[(j+1)%8], a[(j+1)%8]], i%2 ? ivory : '#f05426');
    }
    place('windsock', x + 14, z + 94);
    place('windsock', x + 15, z + 212);
    place('windsock', x + 176, z + 279);
    place('windsock', x + 97, z + 409);

    // Paired approach-light bars count down to the banked runway turn.
    const approachLights = model('approach-lights');
    for (const sign of [-1,1]) {
      for (let i=0; i<10; i++) {
        const u = sign*13.9, v = 296+i*8.6;
        approachLights.box(u,0,v,.24,1.48,.24,accent);
        approachLights.box(u,1.48,v,3.52,.46,.39,dark);
        for (let k=-2; k<=2; k++) {
          approachLights.box(u+.69*k,1.54,v,.52,.33,.52,i>=7 ? '#ff3922' : '#fff3ba');
        }
      }
      // The service apron meets the hangar doors and the taxiway centre line.
      const u = sign*17.82;
      approachLights.box(u,-.19,173,18.3,.18,188,'#999188');
      for (let i=0; i<18; i++) approachLights.box(u,-.01,85+10*i,.29,.035,5,'#ffb32f');
    }
    place('approach-lights',x,z);

    // The rotors share one geometry. Their local origin is the centre of the hub.
    const mast = model('wind-mast'), rotor = model('wind-rotor');
    mast.column(0,0,0,2.1,1.12,49,ivory);
    mast.column(0,6,0,2.08,2,2.5,'#ca4a32');
    mast.box(0,48,-.4,3.8,3.2,6.6,ivory);
    mast.box(0,49.19,-.4,3.9,.49,6.7,'#ca4a32');
    rotor.box(0,-1.34,-3.96,2.68,2.68,2.2,'#e3e7e8');
    for (let k = 0; k < 3; k++) {
      const a = k * 2 * Math.PI / 3;
      const point = (r,w) => [r * Math.sin(a) + w * Math.cos(a),r * Math.cos(a) - w * Math.sin(a),-4.1];
      rotor.face([point(0,-.52),point(0,.52),point(5,1.45),point(5,-1.15)], ivory);
      rotor.face([point(5,-1.15),point(5,1.45),point(23,.06),point(23,-1.13)], ivory);
      rotor.face([point(23,-1.13),point(23,.06),point(28,-.85),point(28,-1.44)], '#e04732');
    }
    for (const [u,v] of [[-107,337],[-43,428],[40,556],[164,573],[305,444]]) {
      place('wind-mast', x + u, z + v, 49);
      place('wind-rotor', x + u, z + v, 49, 49.6);
    }
  } else {
    mesa('sandstone-stack', 13, 24, .12);
    mesa('sandstone-bluff', 28, 17, .49);
    const formations = pass ? [
      [-43, 76], [-61, 110], [-49, 172], [-55, 238], [43, 264], [81, 265],
      [136, 408], [178, 412], [333, 349], [376, 302], [402, 104], [412, 66],
      [255, 53], [295, 64], [210, -110], [245, -106], [72, -3], [98, 21],
    ] : [
      [-39, 68], [-66, 94], [61, 190], [83, 203], [144, 328], [176, 339],
      [288, 80], [275, -34], [109, -97], [85, -98], [88, 76], [136, 85],
    ];
    formations.forEach(([dx, dz], i) => place(i%2 ? 'sandstone-bluff' : 'sandstone-stack', x + dx, z + dz, i * 137));

    if (!pass) {
      // The dry washes cut right through two sandstone fins, keeping a window
      // on the canyon backdrop at the ends of the long straights.
      const arch = model('sandstone-arch');
      const beds = [[0,14,34],[6,14.4,29],[10,14,27],[11,14,28],[19,12,25],
        [24,8,24],[27,0,23],[29,0,21],[30,0,21.6],[34,0,19]];
      for (const s of [-1,1]) {
        const rings = beds.map(([y,inside,outside],i) => {
          const v = 7 + 4*(1-y/34) + Math.cos(i*.8);
          const dx = y*.14;
          return [[dx+s*inside,y,-v*.6],[dx+s*inside,y,v*.83],
            [dx+s*(outside*.71+inside*.29),y,v],[dx+s*outside,y,v*.51],
            [dx+s*outside,y,-v*.71],[dx+s*(outside*.78+inside*.22),y,-v]];
        });
        for (let k=1; k<rings.length; ++k) {
          const rock = k===3 || k===8 ? [235,178,117] : k===2 || k===7 ? [156,79,49] : [192,106,65];
          for (let i=0; i<6; i++) {
            if (!i && k>6) continue;
            const j=(i+1)%6, a=rings[k-1], b=rings[k];
            arch.face([a[i],a[j],b[j],b[i]],tint(rock,i===0 ? .72 : .94+.12*Math.sin(i+s)));
          }
        }
        arch.face(rings.at(-1),'#edb987');
      }
      place('sandstone-arch',x+18,z+323,43);
      place('sandstone-arch',x+276,z+149,-253);

      const cactus = model('saguaro');
      cactus.column(0,0,0,.39,.31,5.84,'#5e8053',6);
      cactus.column(0,5.84,0,.31,0,.28,'#95a45b',6);
      for (const s of [-1,1]) {
        const y = s>0 ? 1.8 : 2.77;
        cactus.box(.64*s,y,0,1.31,.45,.43,'#54744c');
        cactus.column(s*1.13,y,0,.26,.23,2.4,'#75944d',6);
        cactus.column(s*1.13,y+2.4,0,.23,0,.24,'#9baf60',6);
      }
      for (const [u,v] of [[15,103],[19,108],[-16,145],[22,178],[24,195],[-17,221],[85,244],[158,285],
        [191,192],[231,147],[185,117],[236,29],[176,-18],[127,-69],[56,-29]]) {
        place('saguaro',x+u,z+v,(u+v)*13);
      }
      const balloon = model('balloon');
      balloon.box(0,0,0,2.8,2,2.8,'#87512b');
      balloon.box(0,1.75,0,3.14,.42,3.14,'#dcab63');
      for (const u of [-1.25,1.25]) for (const v of [-1.25,1.25]) {
        balloon.column(u,2,v,.093,.093,4.2,dark,5);
      }
      const sections = [[5.6,2.4],[8,3],[16,8.75],[22,10.1],[27,9.3],[30,7.1],[32,3.9],[32.5,0]];
      const ring = ([h,r],k) => [r * Math.sin(k*Math.PI/8),h,r * Math.cos(k*Math.PI/8)];
      const colors = ['#d73335','#ff8823','#ffc854',ivory,'#3774a0','#1e476a',ivory,'#ffc554'];
      for (let j = 1; j < sections.length; j++) for (let k = 0; k < 16; k++) {
        const low = sections[j-1], high = sections[j];
        const face = [ring(low,k),ring(low,k+1),ring(high,k+1)];
        if (high[1] > 0) face.push(ring(high,k));
        balloon.face(face, j === 1 ? dark : j === 4 ? ivory : colors[k%8]);
      }
      place('balloon', x + 61, z + 314, 0, 21);
      place('balloon', x + 327, z + 130, 77, 42);
      place('balloon', x - 183, z - 5, 194, 31);
    }
  }

  // This entire ribbon is a single static mesh. The bridge piers, guard rails and
  // curve signs align with the same banked road sections as the collision model.
  const barriers = model('track-furniture');
  function at(p, offset, rise, lead = 0) {
    return [p.x - x + p.dz * offset + p.dx * lead,
      p.h - p.bank * offset + rise, p.z - z - p.dx * offset + p.dz * lead];
  }
  function chevron(p, side, sign) {
    const position = (dx, height) => at(p, side + dx, height);
    for (const dx of [-.73, .73]) {
      barriers.face([position(dx-.06,0),position(dx+.06,0),position(dx+.06,1.12),position(dx-.06,1.12)], dark);
    }
    barriers.face([position(-1.36,1.04),position(1.36,1.04),position(1.36,3.01),position(-1.36,3.01)], dark);
    const rim = (dx, h) => at(p, side + dx, h, -.035);
    barriers.face([rim(-1.28,1.12),rim(1.28,1.12),rim(1.28,2.93),rim(-1.28,2.93)], '#ffc353');
    for (const dir of [-1, 1]) {
      const arrow = (dx, h) => at(p, side + sign * dx, h, -.07);
      barriers.face([arrow(-.78,2.02+dir*.74),arrow(0,2.02+dir*.74),arrow(.86,2.02),arrow(.07,2.02)], dark);
    }
  }
  // Measure backwards along each approach. The early board is omitted on
  // short straights and in the landing zone, where the ramp has its own lights.
  const boards = model('braking-boards');
  function brakingBoard(p, side, metres) {
    const corner = (dx, y, depth) => at(p, 10.1 * side + dx, y, depth);
    const panel = (left, y, w, h, depth, color) => boards.face([
      corner(left,y,depth), corner(left+w,y,depth), corner(left+w,y+h,depth), corner(left,y+h,depth)
    ], color);
    if (p.h > .15) {
      // Cantilevered bracket clamped to the edge of the elevated road.
      panel(side * -2-.1,-.54,.2,.97,.09,dark);
      panel(side < 0 ? -1.31 : -2.1,.28,3.41,.2,.08,dark);
      boards.face([corner(-side*2.1,-.54,.1),corner(-side*2.1,-.33,.1),
        corner(side*.67,.46,.1),corner(side*.67,.26,.1)],dark);
    }
    for (const foot of [-1, 1]) {
      const base = p.h > .15 ? .35 : -.36;
      const [a,b,c] = corner(foot, base, .1);
      boards.box(a,b,c,.15,1.4-base,.15,dark);
    }
    panel(-1.65,1.1,3.3,1.95,0,dark);
    panel(-1.58,1.17,3.16,1.81,-.035,ivory);
    panel(-1.58,1.17,3.16,.22,-.07,metres === 50 ? '#de3929' : accent);
    const digits = String(metres);
    for (let i=0; i<digits.length; i++) {
      const a = (i - digits.length/2) * .94 + .08;
      const bar = (u, h, width, height) => panel(a+u,1.53+h,width,height,-.07,dark);
      if (digits[i] === '1') {
        bar(.35,.99,.43,.24);
        bar(.54,0,.24,.99);
      } else {
        const five = digits[i] === '5';
        bar(0,1.01,.78,.22);
        bar(0,0,.78,.22);
        bar(0,five ? .51 : .22,.22,five ? .5 : .79);
        bar(.56,.22,.22,five ? .51 : .79);
        if (five) bar(.22,.51,.34,.22);
      }
    }
  }
  const exits = points.filter((p,i) => p.jump === 11 || (p.frame && !points[i+1]?.frame));
  function approach(i, turn) {
    let length = 0, target = 50;
    for (let j=i-1; j>=0 && target<=100; --j) {
      const p = points[j], q = points[j+1];
      if (p.curve || p.frame || p.jump) break;
      const span = Math.hypot(q.x-p.x, q.z-p.z, q.h-p.h);
      if (length + span >= target) {
        const t = (target-length)/span;
        const mark = { ...p, x:q.x+(p.x-q.x)*t, h:q.h+(p.h-q.h)*t, z:q.z+(p.z-q.z)*t };
        const clear = exits.every(s => Math.hypot(s.x-mark.x,s.z-mark.z) > (s.jump ? 65 : 15));
        if (clear) brakingBoard(mark, -turn, target);
        target += 50;
      }
      length += span;
    }
  }
  points.forEach((p, i) => {
    const q = points[(i+1) % points.length];
    // The stunts have their own frames and edge rails. The flat grid and
    // ordinary turns can still share this circuit furniture.
    if (p.frame || q.frame || p.jump || q.jump) return;
    if (p.curve && !points.at(i-1).curve) approach(i,p.curve);
    const elevation = p.h - 8 * Math.abs(p.bank);
    if ((pass || coast) && elevation > 1 && i % 6 === 0) {
      barriers.box(p.x-x, 0, p.z-z, 2.45, elevation-.6, 2.45, '#a39280', '#827261');
      barriers.box(p.x-x, elevation-1.6, p.z-z, 5, 1.11, 5, '#ab9b88');
    }
    for (const sign of [-1, 1]) {
      const shoulder = sign * 8;
      const wall = (low, high, color) => barriers.face([at(p,shoulder,low),at(q,shoulder,low),at(q,shoulder,high),at(p,shoulder,high)], color);
      if (i < 25 || ((pass || coast) && (elevation > .15 || q.h > .15))) {
        wall(0, .66, i % 8 < 4 ? ivory : accent);
        wall(.66, .75, dark);
        barriers.face([at(p,shoulder,.75),at(p,shoulder+.32*sign,.75),at(q,shoulder+.32*sign,.75),at(q,shoulder,.75)], '#f7ecdb');
      } else if (p.curve === -sign || (p.h > .4 && !p.curve)) {
        const rail = i % 4 === 0 ? '#e5c4a4' : '#9d9c97';
        wall(.4, .54, rail);
        wall(.54, .62, '#62686a');
        wall(.62, .77, rail);
        if (i % 2 === 0) {
          const [px, py, pz] = at(p, shoulder + sign * .14, 0);
          barriers.box(px, py, pz, .13, .84, .13, dark);
        }
      }
    }
    if (p.curve && i % 9 === 0) chevron(p, -p.curve * 8.22, p.curve);
  });

  place('track-furniture', x, z);
  place('braking-boards', x, z);
  if (pass) {
    // Both cable cars cross above the viaduct on separate parallel cables.
    const cable = model('cableway'), cabin = model('cabin');
    for (const u of [-91,91]) {
      cable.column(u,0,0,2.1,1.08,42,dark);
      cable.box(u,41.4,0,2.5,1.43,12.5,'#c14734');
      cable.box(u,42.82,0,2.91,.28,12.6,ivory);
    }
    for (const v of [-5,5]) cable.box(0,42,v,182,.18,.18,dark);
    cabin.box(0,-5.24,0,7.88,1.34,3.8,'#e94f32');
    cabin.box(0,-3.9,0,7.73,2.26,3.66,'#305167');
    cabin.box(0,-1.64,0,8.13,.37,4.07,ivory);
    cabin.box(0,-1.27,0,.32,1.35,.42,dark);
    for (let k = -2; k <= 2; k++) cabin.box(k * 1.88,-3.91,0,.145,2.31,3.71,'#ec6a49');
    place('cableway', x, z + 260);
    for (const v of [-5,5]) place('cabin', x, z + 260 + v, 0, 42);

    // Gabled timber lodges below the pass and along the fast valley return.
    const lodge = model('lodge'), timber = '#744537', trim = '#b14b32';
    lodge.box(0,0,0,17,4.2,12,'#b3a496','#887a70');
    lodge.box(0,4.2,0,17,5.6,12,ivory,'#eee0ca');
    for (const s of [-1,1]) {
      const gable = s*6;
      const facade = (u,y,w,h,depth,color) => {
        const v = gable+s*depth;
        lodge.face([[u-w/2,y,v],[u+w/2,y,v],[u+w/2,y+h,v],[u-w/2,y+h,v]],color);
      };
      lodge.face([[-8.5,9.8,gable],[8.5,9.8,gable],[0,14.4,gable]],timber);
      lodge.face([[0,14.4,-7.7],[s*10.4,8.85,-7.7],[s*10.4,8.85,7.7],[0,14.4,7.7]], '#47474f');
      lodge.box(0,4.2,s*6.86,17.4,.51,2.4,timber);
      lodge.box(0,6.12,s*7.9,17.32,.21,.23,trim);
      lodge.box(0,9.35,s*6.1,17.2,.46,.32,timber);
      for (let i=-5; i<=5; i++) lodge.box(i*1.67,4.71,s*7.9,.2,1.41,.2,timber);
      for (let i=-2; i<=2; i++) {
        const u = i*3.23;
        facade(u,5.87,1.47,2.27,.1,'#335366');
        facade(u,5.87,.11,2.27,.16,ivory);
        facade(u,.03,1.77,3.39,.11,timber);
        for (const dx of [-1.12,1.12]) facade(u+dx,5.87,.59,2.27,.15,trim);
      }
    }
    lodge.box(-4,11.38,.8,1.4,4.9,1.36,'#a39087');
    lodge.box(-4,16.28,.8,1.85,.32,1.84,dark);
    const lodges = [[34,122,165],[35,152,188],[91,326,31],[212,340,-133],[314,99,-212],[272,-15,-52],[88,-92,459]];
    for (const [u,v,a] of lodges) place('lodge',x+u,z+v,a);

    // Conifer thickets at different distances give the raised roadway parallax.
    const forest = model('pine-groves');
    function pine(cx, cz, size) {
      forest.column(cx, 0, cz, size * .028, size * .018, size * .43, '#594733', 5);
      const shades = random() < .5 ? ['#344f44','#466953','#608068'] : ['#304e4d','#395e5b','#497268'];
      for (let tier = 0; tier < 3; tier++) {
        const base = size * (.19 + tier * .2);
        forest.column(cx, base, cz, size * (.24 - .04 * tier), 0, size * (.47 - tier * .03), shades[tier], 7);
      }
    }
    for (let i = 0; i < path.length; i += 4) {
      const p = points[i];
      if (i < 25) continue;
      const sign = random() < .5 ? 1 : -1;
      for (let j = 0; j < 4; j++) {
        const [px, , pz] = at(p, sign * (17 + random() * 37), 0, (random() - .5) * 15);
        if (points.some(q => Math.hypot(q.x - x - px, q.z - z - pz) < 14)) continue;
        if (lodges.some(([u,v]) => Math.hypot(px-u,pz-v) < 15)) continue;
        pine(px, pz, 4.5 + random() * 12);
      }
    }
    place('pine-groves', x, z);
  }

  if (coast || foundry) return;

  // Gravel and saltbush share one mesh for the whole course. All dimensions below
  // are metres relative to the starting arch; the foliage never enters the road.
  const shoulder = model('shoulder-details');
  function stone(cx, cz, size) {
    const phase = random() * Math.PI * 2, base = [], rim = [];
    for (let i = 0; i < 6; i++) {
      const a = phase + i * Math.PI / 3, radius = size * (.75 + random() * .28);
      const dx = radius * Math.cos(a), dz = radius * Math.sin(a) * .72;
      base.push([cx + dx, -.04, cz + dz]);
      rim.push([cx + dx * .68, size * (.35 + random() * .28), cz + dz * .68]);
    }
    const color = pass ? [122, 129, 105] : random() < .5 ? [159, 121, 93] : [182, 146, 104];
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
    if (runway && i < 114) continue;
    stone(cx, cz, .32 + random() * .55);
    stone(cx + dx / len * 1.2, cz + dz / len * 1.2, .15 + random() * .25);
    if (random() < .65) shrub(cx + dx / len * 2.6, cz + dz / len * 2.6, .65 + random() * .55);
  }
  place('shoulder-details', x, z);

  function steelworks() {
    const heat = '#f35830', beam = '#563f48', steel = '#8c8a93', glass = '#385870';
    const colors = [accent, '#ed4354', ivory, '#15b2c7', '#ff762a'];
    const local = (name, u, v, rot = 0, h = 0) => place(name, x + u, z + v, rot, h);

    // Keep the loop visible through the start area. The course name is on the
    // control tower facing the grid rather than on a transverse sign.
    const control = model('race-control');
    control.box(0,0,0,11,14,10,'#774949',beam);
    control.box(0,7.2,0,12,1,11,accent);
    control.box(0,11.44,0,13.4,3.47,12,dark);
    control.box(0,14.91,0,15,.53,13,accent);
    control.box(0,15.44,0,13,2.14,11,glass);
    control.box(0,17.58,0,15,.7,13,ivory);
    control.box(0,18.28,0,15,.5,13,heat);
    for (let i = -2; i <= 2; i++) {
      control.box(i*2.7,15.4,0,.24,2.16,11.3,dark);
      control.box(0,15.4,i*2.27,13.3,2.16,.24,dark);
    }
    for (let k = 0; k < 4; k++) control.box(0,1.3*k+.8,0,11.4,.82,10.4,glass);
    control.column(1,18.78,1,.22,.11,11,dark);
    control.column(1,29.78,1,.33,.29,.51,heat);
    control.box(1,24.3,1,3.7,.19,.22,ivory);
    local('race-control', -21.4, 64);

    const festival = model('paddock');
    // Pennants on sagging lines run parallel to the straight, clear of the cars.
    for (const sign of [-1,1]) {
      const u = 13.45 * sign;
      for (let i = 0; i <= 4; i++) {
        const v = 7 + i * 18;
        festival.column(u,0,v,.14,.08,8.35,dark,5);
        festival.column(u,8.35,v,.18,.16,.28,accent,5);
        if (i === 4) continue;
        const rope = (t, drop, sway = 0) => [u+sway,8.2 - Math.sin(Math.PI * t)*1.15 - drop,v + t*18];
        for (let k = 0; k < 12; k++) {
          const a = k/12, b = (k+1)/12;
          festival.face([rope(a,0),rope(b,0),rope(b,.045),rope(a,.045)],dark);
          festival.face([rope(a,.045),rope(b-.009,.045),rope((a+b)*.5,1.3,-.24*sign)],colors[(k+i)%5]);
        }
      }
      // Two direction pylons frame the exit from the pits.
      for (const v of [32,57]) {
        const px = sign * 10.1;
        festival.box(px,0,v,1.94,.7,1.6,steel);
        festival.box(px,.7,v,1.52,6,.72,dark);
        festival.box(px,6.7,v,1.65,.3,.85,accent);
        for (let row = 0; row < 3; row++) for (const edge of [-1,1]) {
          const h = 1.16 + row * 1.64, a = px + edge * .66;
          festival.face([[px,h+.63,v-.4],[a,h,v-.4],[a,h+.6,v-.4],[px,h+1.23,v-.4]],accent);
        }
      }
      for (let k = 0; k < 7; k++) {
        const px = 9.18 * sign, v = 77 + k * 2.8;
        festival.box(px,0,v,.65,.11,.65,dark);
        festival.column(px,.11,v,.28,.189,.35,heat);
        festival.column(px,.46,v,.189,.123,.23,ivory);
        festival.column(px,.69,v,.123,.05,.27,heat);
      }
    }
    local('paddock',0,0);

    const truck = model('service-truck');
    truck.face([[-1.42,.012,-6.2],[1.42,.012,-6.2],[1.42,.012,6.2],[-1.42,.012,6.2]], '#504851');
    truck.box(0,.66,0,2.52,.62,12.3,dark);
    truck.box(0,1.28,1.8,2.85,3.27,9.14,ivory);
    truck.box(0,1.68,1.8,2.88,1.98,9.18,heat);
    truck.box(0,3.28,1.8,2.94,.54,9.23,accent);
    truck.box(0,1.23,-4.76,2.74,2.95,2.74,accent);
    truck.box(0,2.45,-4.92,2.77,1.12,2.53,glass);
    truck.box(0,1.29,-6.18,1.58,.81,.19,dark);
    for (const s of [-1,1]) {
      truck.box(s*1.08,1.37,-6.18,.44,.28,.19,ivory);
      truck.box(s*1.56,2.7,-5.7,.22,.57,.17,dark);
      for (const axle of [-4.7,-1.7,3.47,4.92]) {
        for (const r of [.64,.32]) {
          const wheel = Array.from({length:10},(_,i) => [
            s*(r > .5 ? 1.42 : 1.46), .64 + r * Math.cos(i*Math.PI/5), axle + r * Math.sin(i*Math.PI/5)
          ]);
          truck.face(wheel,r > .5 ? '#1c2028' : steel);
        }
      }
    }
    for (const data of [[-16,82,52],[18,72,194],[20,85,194],[82,392,255],[337,509,-172],[246,-97,-200],[284,-96,-210]]) {
      local('service-truck',...data);
    }

    // The furnace, its service galleries and the adjoining sawtooth-roof mill
    // form one reusable block. The repeated structures share their geometry.
    const mill = model('steel-mill');
    const rust = '#97534a', zinc = '#ad9890';
    mill.box(0,0,0,64,14,37,rust,beam);
    for (let i = -2; i < 2; i++) {
      const u = i * 16;
      for (const v of [-18.5,18.5]) {
        mill.face([[u,14,v],[u+16,14,v],[u+16,19,v]],rust);
      }
      mill.face([[u,14,-19],[u+16,19,-19],[u+16,19,19],[u,14,19]],steel);
      mill.face([[u+16,14,-18.5],[u+16,19,-18.5],[u+16,19,18.5],[u+16,14,18.5]],glass);
      mill.box(u+16,14,0,.35,.3,37.1,dark);
    }
    for (let i = -7; i <= 7; i++) {
      mill.box(i*4.13,0,0,.49,14,37.7,beam);
      mill.box(i*4.13+1.96,9.39,0,3.44,2.12,37.3,i%4 ? '#f5aa5c' : glass);
      if (i%3 === 0) mill.box(i*4.13,0,0,8.8,7.65,37.98,dark);
    }
    shapes['steel-mill'].vents = [];
    for (const u of [-21,0,21]) {
      const tall = u === 0 ? 77 : u < 0 ? 56 : 63;
      shapes['steel-mill'].vents.push([u * scale, (tall+1) * scale, -22 * scale]);
      mill.column(u,0,22,4.4,3.35,tall-24,rust,10);
      for (let k = 0; k < 5; k++) {
        mill.column(u,tall-24+k*4.8,22,3.35-k*.14,3.21-k*.14,4.8,k%2 ? '#f1dab9' : '#cb4936',10);
      }
      for (const y of [tall-25,tall-10,tall]) mill.column(u,y,22,4.1,4.1,.55,dark,10);
      mill.column(u,tall+.54,22,2.85,2.86,.52,'#ff5425',10);
    }
    local('steel-mill',-89,174,268);
    local('steel-mill',150,340,65);
    local('steel-mill',274,543,513);
    local('steel-mill',586,322,315);
    local('steel-mill',268,-177,928);
    const furnace = model('blast-furnace');
    furnace.column(0,0,0,13,13,6,beam,10);
    furnace.column(0,6,0,9,13,10,rust,10);
    furnace.column(0,16,0,13,7,23,zinc,10);
    furnace.column(0,39,0,7,4.2,6,rust,10);
    furnace.column(0,45,0,4.2,4.2,10,beam);
    for (const s of [-1,1]) {
      furnace.column(18*s,0,0,2,2,52,'#b06038');
      furnace.box(9*s,49,0,18,3.1,3.4,'#b06038');
      for (const v of [-13,13]) {
        const u = 14 * s;
        furnace.box(u,0,v,.93,55,.93,beam);
        for (let k = 0; k < 5; k++) {
          const h = k * 10.8, end = k%2 ? v : -v;
          furnace.face([[u,h,end],[u,h+.75,end],[u,h+10.8,-end],[u,h+10.05,-end]],beam);
        }
      }
    }
    for (let k = 1; k <= 5; k++) {
      const h = k * 10.8;
      furnace.box(0,h,0,31,.7,29,beam);
      for (const v of [-14.45,14.45]) {
        furnace.box(0,h+2,v,31,.18,.2,accent);
        for (let j = -5; j <= 5; j++) furnace.box(j*3,h+.7,v,.16,1.3,.16,accent);
      }
    }
    for (const data of [[89,199,66],[64,253,152],[355,197,412],[558,114,221],[104,-148,185]]) {
      local('blast-furnace',...data);
    }

    // Corrugated freight containers and rows of tanks occupy the marshalling
    // yards behind the service roads, outside the stunt structures.
    const cargo = model('freight-yard');
    for (let k = 0; k < 8; k++) {
      const u = (k % 4 - 1.5) * 13.1, v = k < 4 ? -1.65 : 1.65;
      for (let j = 0; j < [2,3,2,1,1,1,2,2][k]; j++) {
        const tint = [rust,'#316779','#d18b38','#a95537','#636779'][(k+j)%5], h = j*2.9;
        cargo.box(u,h,v,12.4,2.88,2.85,tint,beam);
        for (let r = -6; r <= 6; r++) cargo.box(u+r,h+.1,v,.062,2.66,2.94,beam);
        cargo.box(u-4.88,h+1.94,v,1.81,.59,3.01,ivory);
      }
    }
    for (const data of [[-21,310,256],[93,323,256],[314,418,0],[502,297,256],
      [391,154,256],[522,22,295],[80,-88,0],[334,-36,0],[-45,14,55]]) local('freight-yard',...data);

    // A rail-mounted portal crane straddles the container stacks. Each yard
    // uses the same geometry, including the cab, trolley and suspended spreader.
    const crane = model('portal-crane');
    for (const s of [-1,1]) {
      const v = 2.45*s;
      crane.box(0,20.7,v,64,.92,.84,heat);
      crane.box(0,25.25,v,64,.52,.78,accent);
      for (let k=0; k<16; k++) {
        const u = -32 + k*4, a = k%2 ? 25.25 : 21.58, b = 46.83 - a;
        crane.face([[u,a-.4,v],[u,a+.4,v],[u+4,b+.4,v],[u+4,b-.4,v]],heat);
      }
      const u = 27.1*s;
      crane.box(u,0,0,1.23,.3,28,dark);
      crane.box(u,.3,0,2.38,1.29,18,accent,heat);
      for (const sign of [-1,1]) {
        const foot = sign*7.7, top = sign*2.45;
        for (const offset of [-.9,.9]) {
          const a = u+offset;
          crane.face([[a,1.59,foot-1],[a,1.59,foot+1],[a,20.7,top+1],[a,20.7,top-1]],heat);
          const edge = offset < 0 ? -1 : 1;
          crane.face([[u-.9,1.59,foot+edge],[u+.9,1.59,foot+edge],
            [u+.9,20.7,top+edge],[u-.9,20.7,top+edge]],rust);
        }
      }
      crane.box(u,11,0,1.7,.74,10.3,heat);
      crane.box(u,20.3,0,3.25,1.69,7.3,accent);
      crane.box(u,21.99,0,2.3,3.3,5.61,heat);
      crane.box(u,25.77,0,.4,.79,.43,ivory);
      crane.box(u,26.56,0,.45,.48,.48,'#ff4325');
      crane.box(-18,17,v*1.6,4.95,2.7,3.2,glass);
      crane.box(-18,19.7,v*1.6,5.6,1.04,3.77,accent);
      crane.box(-18,16.3,v*1.6,5.6,.7,3.34,heat);
      for (const edge of [-1,1]) crane.column(9+4*s,12.6,edge, .11,.11,8.1,dark,4);
    }
    crane.box(0,20.95,0,62,.32,4.24,beam);
    crane.box(9,19.72,0,10.54,1.21,6.42,dark);
    crane.box(9,12.18,0,12.2,.65,2.75,accent);
    for (const data of [[-21,310,256],[314,418,0],[502,297,256],[80,-88,0]]) local('portal-crane',...data);

    // Seamed service mains along the approach provide foreground parallax
    // against the distant furnaces without a structure over the driving lane.
    const rack = model('supply-lines');
    for (const u of [-1.34,1.34]) {
      const r = u<0 ? 1.08 : .82, color = u<0 ? zinc : '#c85830';
      // Bend the two ends of each pipe down into the concrete.
      const rim = (sign, angle, y=3.45) => Array.from({length:8},(_,k)=>{
        const radius = 2+r*Math.sin(k*Math.PI/4);
        return [u+r*Math.cos(k*Math.PI/4),y+radius*Math.cos(angle),sign*(61+radius*Math.sin(angle))];
      });
      const join = (a,b) => a.forEach((v,i) => {
        const j = (i+1)%8;
        rack.face([v,a[j],b[j],b[i]],color);
      });
      join(rim(-1,0),rim(1,0));
      for (const sign of [-1,1]) {
        for (let k=0; k<3; k++) join(rim(sign,k*Math.PI/6),rim(sign,(k+1)*Math.PI/6));
        join(rim(sign,Math.PI/2),rim(sign,Math.PI/2,0));
      }
    }
    for (let v=-60; v<=60; v+=15) {
      rack.box(0,0,v,2.7,.81,2.2,steel);
      rack.box(0,.81,v,1.52,3.06,1.5,beam);
      rack.box(0,3.87,v,5.2,.81,1.51,dark);
      rack.box(0,4.68,v,4.92,1.95,.35,beam);
      rack.box(0,6.63,v,5.18,.24,.43,accent);
    }
    local('supply-lines',-25,178);
    local('supply-lines',49,168);
    local('supply-lines',423,201);

    const yard = model('tank-farm');
    for (const u of [-21,0,21]) {
      yard.column(u,0,0,9.24,9.24,1,beam,10);
      yard.column(u,1,0,8.65,8.65,19,zinc,10);
      yard.column(u,20,0,8.73,2,2.2,steel,10);
      yard.column(u,22.2,0,1.7,1.7,1.65,beam);
      for (const h of [3,15]) yard.column(u,h,0,8.77,8.77,1.75,heat,10);
      for (const h of [8,19.5]) yard.column(u,h,0,8.84,8.84,.32,beam,10);
      yard.column(u,0,-12,.74,.74,12,steel);
      yard.box(u,11,-10.11,1.46,1.4,4.36,steel);
    }
    for (const h of [2,5]) yard.box(0,h,-12.1,65,1.1,1.03,beam);
    for (const data of [[-57,328,256],[218,67,0],[351,387,0],[532,202,256],
      [442,-133,0],[29,-139,0],[136,532,83]]) local('tank-farm',...data);

    // One rotating wheel and one fixed support for the festival midway.
    const stand = model('wheel-stand'), wheel = model('festival-wheel');
    stand.box(0,0,0,56,2,14,beam);
    stand.box(0,2,0,25,5.5,12,heat);
    stand.box(0,7.5,0,28,.76,13,ivory);
    for (const v of [-4,4]) {
      for (const u of [-22,22]) {
        stand.face([[u-1.6,2,v],[u+1.6,2,v],[1.12,45,v],[-1.12,45,v]],ivory);
      }
      stand.box(0,42,v,6.1,6.1,2.2,heat);
    }
    const polar = (a,r,v=0) => [Math.cos(a)*r,Math.sin(a)*r,v];
    for (let i=0; i<48; i++) {
      const a=i*Math.PI/24, b=(i+1)*Math.PI/24;
      for (const v of [-1.4,1.4]) {
        wheel.face([polar(a,35,v),polar(b,35,v),polar(b,36,v),polar(a,36,v)],i%2 ? accent : heat);
        wheel.face([polar(a,30,v),polar(b,30,v),polar(b,30.55,v),polar(a,30.55,v)],ivory);
        wheel.face([polar(a,30,v),polar(a+.012,30,v),polar(b+.012,35,v),polar(b,35,v)],heat);
      }
      if (i%2 === 0) wheel.face([polar(a-.012,1),polar(a+.012,1),polar(a+.009,30),polar(a-.009,30)],ivory);
      if (i%3 === 0) {
        const [u,h]=polar(a,35);
        // Spherical cabins rotate around their centres, so no individual draw calls are needed.
        for (const [radius,depth,color] of [[2.77,1.84,colors[i%5]],[1.86,1.96,glass]]) {
          for (const v of [-depth,depth]) {
            wheel.face(Array.from({length:10},(_,k)=>[u+radius*Math.cos(k*Math.PI/5),h+radius*Math.sin(k*Math.PI/5),v]),color);
          }
        }
      }
    }
    local('wheel-stand',-36,462,55);
    local('festival-wheel',-36,462,55,45);
  }
};
