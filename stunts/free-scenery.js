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

  // Eroded sandstone columns share irregular ledges but vary in width and profile.
  function mesa(name, radius, height, phase) {
    const rock = model(name);
    const shades = ['#9a584b', '#bb7458', '#d29065', '#ae6751', '#dc9f70', '#e3b58a'];
    const radii = [1, .83, .87, .70, .69, .54, .51];
    const heights = [0, .22, .29, .51, .57, .87, 1];
    const rings = radii.map((factor, level) => Array.from({length: 8}, (_, i) => {
      const a = i * Math.PI / 4 + phase;
      const r = radius * factor * (1 + .13 * Math.sin(3 * a) + .11 * Math.cos(5 * a));
      return [r * Math.cos(a) + level * .25, heights[level] * height, r * Math.sin(a) * .72];
    }));
    for (let tier = 0; tier < rings.length - 1; tier++) {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        rock.face([rings[tier][i], rings[tier][j], rings[tier+1][j], rings[tier+1][i]], shades[tier]);
      }
    }
    rock.face(rings[rings.length - 1], '#edcba2');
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
};
